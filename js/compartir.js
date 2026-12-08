// Mensajes de WhatsApp: vacante individual y resumen del día.
import * as db from './db.js';
import {
  S, lugarTexto, provinciaNombre, distritoNombre, ubicacionActiva, esCompartible,
  posiblementeVencida, enviosDe, notificar, MAX_RESUMEN
} from './estado.js';
import { h, $, fmtFecha, hoyISO, uid, toast } from './util.js';

const MODALIDAD = { presencial: 'Presencial', hibrido: 'Híbrido', remoto: 'Remoto' };

/** Sustituye marcadores; elimina las líneas cuyos marcadores están todos vacíos. */
export function rellenarPlantilla(tpl, datos) {
  const lineas = String(tpl).split('\n');
  const salida = [];
  for (const linea of lineas) {
    const marcas = [...linea.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    if (marcas.length && marcas.every((k) => !String(datos[k] ?? '').trim())) continue;
    const texto = linea.replace(/\{(\w+)\}/g, (_, k) => String(datos[k] ?? '').trim());
    salida.push(
      texto.replace(/\(\s*\)/g, '').replace(/\s+–\s*(?=\(|$)/g, ' ').replace(/(\S)[ \t]{2,}/g, '$1 ').trimEnd()
    );
  }
  return salida.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function datosVacante(v) {
  return {
    puesto: v.puesto,
    empresa: v.empresa,
    lugar: lugarTexto(v),
    modalidad: MODALIDAD[v.modalidad] || '',
    salario: v.salario,
    requisitos: v.requisitos,
    como_postular: v.comoPostular,
    fecha_cierre: fmtFecha(v.fechaCierre),
    enlace: v.enlace,
    fuente: v.fuente,
    ultima_verificacion: fmtFecha(v.ultimaVerificacion)
  };
}

export function mensajeIndividual(v) {
  return rellenarPlantilla(S.plantillas.individual, datosVacante(v));
}

export function mensajeResumen(lista) {
  const { provincia: p, distrito: d } = ubicacionActiva();
  const lugar = d ? `${distritoNombre(p, d)}, ${provinciaNombre(p)}` : provinciaNombre(p);
  const general = { provincia: lugar, fecha: fmtFecha(hoyISO()) };
  const partes = [rellenarPlantilla(S.plantillas.resumenCabecera, general)];
  lista.forEach((v, i) => {
    partes.push(rellenarPlantilla(S.plantillas.resumenItem, { ...datosVacante(v), n: i + 1 }));
  });
  partes.push(rellenarPlantilla(S.plantillas.resumenPie, general));
  return partes.filter(Boolean).join('\n\n');
}

let actuales = [];
let tipoActual = 'individual';

export function iniciarCompartir() {
  const dlg = $('#dlg-compartir');
  dlg.querySelector('[data-close]').addEventListener('click', () => dlg.close());

  $('#btn-copiar').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('#compartir-texto').value);
      toast('Mensaje copiado');
    } catch {
      $('#compartir-texto').select();
      toast('Selecciona el texto y cópialo a mano');
    }
  });

  $('#btn-compartir').addEventListener('click', async () => {
    const texto = $('#compartir-texto').value;
    if (navigator.share) {
      try {
        await navigator.share({ text: texto });
        toast('Recuerda registrar el envío');
      } catch (e) {
        if (e && e.name !== 'AbortError') abrirWhatsApp(texto);
      }
    } else {
      abrirWhatsApp(texto);
    }
  });

  $('#btn-registrar-envio').addEventListener('click', async () => {
    const destino = $('#compartir-destino').value.trim();
    if (!destino) {
      toast('Escribe a quién se lo enviaste');
      $('#compartir-destino').focus();
      return;
    }
    const fecha = new Date().toISOString();
    const nuevos = actuales.map((v) => ({ id: uid(), vacanteId: v.id, destino, fecha, tipo: tipoActual }));
    await db.bulkPut('envios', nuevos);
    S.envios.push(...nuevos);
    toast(nuevos.length === 1 ? 'Envío registrado' : `${nuevos.length} envíos registrados`);
    dlg.close();
    notificar();
  });
}

function abrirWhatsApp(texto) {
  window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank', 'noopener');
}

/** Abre el diálogo para una o varias vacantes. Devuelve false si no se puede compartir. */
export function abrirCompartir(lista, tipo = 'individual') {
  const validas = lista.filter(esCompartible).slice(0, MAX_RESUMEN);
  if (!validas.length) {
    toast('Solo se comparten vacantes verificadas o publicadas');
    return false;
  }
  actuales = validas;
  tipoActual = tipo;

  const avisos = $('#compartir-avisos');
  avisos.replaceChildren();
  const viejas = validas.filter(posiblementeVencida);
  if (viejas.length) {
    avisos.append(h('div', {
      class: 'aviso',
      text: `${viejas.length === 1 ? 'Esta vacante lleva' : `${viejas.length} vacantes llevan`} más de 14 días sin verificar. Confirma que sigue abierta antes de enviar.`
    }));
  }
  if (lista.length > validas.length) {
    avisos.append(h('div', { class: 'aviso', text: `Se omitieron ${lista.length - validas.length} vacantes (no compartibles o más de ${MAX_RESUMEN}).` }));
  }

  $('#compartir-texto').value = tipo === 'resumen' ? mensajeResumen(validas) : mensajeIndividual(validas[0]);

  const destinos = [...new Set(S.envios.map((e) => e.destino))].sort();
  $('#dl-destinos').replaceChildren(...destinos.map((d) => h('option', { value: d })));

  const previos = validas.flatMap((v) => enviosDe(v.id));
  $('#compartir-envios').textContent = previos.length
    ? 'Ya enviada a: ' + [...new Set(previos.map((e) => `${e.destino} (${fmtFecha(hoyISO(new Date(e.fecha)))})`))].join(', ')
    : 'Todavía no se ha enviado a nadie.';

  $('#dlg-compartir').showModal();
  return true;
}
