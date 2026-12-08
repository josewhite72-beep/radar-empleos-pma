// Formulario de vacante: captura rápida (también desde el menú Compartir de Android) y edición.
import * as db from './db.js';
import {
  S, ubicacionActiva, opcionesProvincia, opcionesDistrito, sugerirFamilia, empresaPorNombre,
  DIAS_ANUNCIO_VIEJO, notificar
} from './estado.js';
import { h, $, hoyISO, diasDesde, normalizar, esURLValida, extraerURL, uid, toast, llenarSelect } from './util.js';

const FUENTES_EXTRA = ['Facebook', 'Instagram', 'WhatsApp', 'LinkedIn (publicación)', 'Página de la empresa', 'Notas de prensa', 'Volante o letrero', 'Otra'];
let familiaTocada = false;

const campos = {
  id: '#vac-id', puesto: '#vac-puesto', empresa: '#vac-empresa', familia: '#vac-familia',
  provincia: '#vac-provincia', distrito: '#vac-distrito', localidad: '#vac-localidad',
  modalidad: '#vac-modalidad', jornada: '#vac-jornada', salario: '#vac-salario',
  experiencia: '#vac-experiencia', educacion: '#vac-educacion', requisitos: '#vac-requisitos',
  comoPostular: '#vac-como', enlace: '#vac-enlace', fuente: '#vac-fuente',
  fechaPublicacion: '#vac-fpub', fechaCierre: '#vac-fcierre', ultimaVerificacion: '#vac-fverif',
  estado: '#vac-estado', notas: '#vac-notas'
};

const val = (k) => $(campos[k]).value.trim();

export function iniciarCaptura() {
  const dlg = $('#dlg-vacante');
  dlg.querySelector('[data-close]').addEventListener('click', () => dlg.close());

  $('#vac-provincia').addEventListener('change', () => {
    llenarSelect($('#vac-distrito'), opcionesDistrito($('#vac-provincia').value, 'No indicado'), '');
  });
  $('#vac-familia').addEventListener('change', () => { familiaTocada = true; });
  $('#vac-puesto').addEventListener('input', () => {
    if (familiaTocada) return;
    const sugerida = sugerirFamilia(val('puesto'));
    if (sugerida) $('#vac-familia').value = sugerida;
  });
  for (const k of ['puesto', 'empresa', 'enlace', 'fechaPublicacion', 'comoPostular', 'provincia']) {
    $(campos[k]).addEventListener('change', mostrarAvisos);
  }

  $('#form-vacante').addEventListener('submit', (e) => {
    e.preventDefault();
    guardar(false);
  });
  $('#btn-guardar-pendiente').addEventListener('click', () => guardar(true));
  $('#btn-borrar-vacante').addEventListener('click', borrar);
}

function prepararListas() {
  $('#dl-empresas').replaceChildren(...S.empresas.map((e) => h('option', { value: e.nombre })));
  const nombres = [...S.fuentes.map((f) => f.nombre), ...FUENTES_EXTRA];
  $('#dl-fuentes').replaceChildren(...nombres.map((n) => h('option', { value: n })));
  llenarSelect($('#vac-familia'), [{ value: '', text: 'Elegir…' }, ...S.familias.map((f) => ({ value: f.id, text: f.nombre }))]);
  llenarSelect($('#vac-provincia'), opcionesProvincia({ conRemoto: true, vacia: true }));
}

/** Adivina la fuente a partir del dominio del enlace. */
function fuentePorEnlace(url) {
  if (!esURLValida(url)) return '';
  const host = new URL(url).hostname.replace(/^www\./, '');
  for (const f of S.fuentes) {
    try {
      const fh = new URL(f.url).hostname.replace(/^www\./, '');
      if (host === fh || host.endsWith('.' + fh) || fh.endsWith('.' + host)) return f.nombre;
    } catch { /* fuente sin URL válida */ }
  }
  if (host.includes('linkedin.')) return 'LinkedIn (publicación)';
  if (host.includes('facebook.') || host === 'fb.com' || host.includes('fb.watch')) return 'Facebook';
  if (host.includes('instagram.')) return 'Instagram';
  if (host.includes('whatsapp.') || host === 'wa.me') return 'WhatsApp';
  return '';
}

/** Abre el formulario. v = vacante existente; compartido = {title, text, url} desde Android. */
export function abrirVacante(v = null, compartido = null) {
  prepararListas();
  familiaTocada = !!v;
  const { provincia: p, distrito: d } = ubicacionActiva();
  const base = v || {
    id: '',
    provincia: p === 'todas' ? '' : p,
    distrito: p === 'todas' ? '' : d,
    ultimaVerificacion: hoyISO(),
    estado: 'PUBLICADA'
  };

  let textoOriginal = v?.textoOriginal || '';
  if (compartido) {
    const titulo = (compartido.title || '').trim();
    const texto = (compartido.text || '').trim();
    const url = esURLValida(compartido.url) ? compartido.url : (extraerURL(texto) || extraerURL(titulo));
    textoOriginal = [titulo, texto].filter(Boolean).join('\n\n');
    base.enlace = url;
    base.fuente = fuentePorEnlace(url);
    const tituloLimpio = titulo && !esURLValida(titulo) ? titulo : '';
    base.puesto = tituloLimpio.slice(0, 120);
    base.familia = sugerirFamilia(`${titulo} ${texto}`);
  }

  for (const [k, sel] of Object.entries(campos)) {
    if (k === 'distrito') continue;
    $(sel).value = base[k] ?? '';
  }
  if (!base.familia) $('#vac-familia').value = '';
  llenarSelect($('#vac-distrito'), opcionesDistrito($('#vac-provincia').value, 'No indicado'), base.distrito || '');

  $('#vac-texto-original').value = textoOriginal;
  $('#vac-texto-original-box').hidden = !textoOriginal;
  $('#vac-texto-original-box').open = !!compartido;
  $('#dlg-vacante-titulo').textContent = v ? 'Editar vacante' : 'Registrar vacante';
  $('#btn-borrar-vacante').hidden = !v;
  $('#dlg-vacante').dataset.textoOriginal = textoOriginal;
  mostrarAvisos();
  $('#dlg-vacante').showModal();
  if (!v) setTimeout(() => $('#vac-puesto').focus(), 50);
}

function posiblesDuplicados() {
  const id = val('id');
  const emp = normalizar(val('empresa'));
  const pue = normalizar(val('puesto'));
  const prov = val('provincia');
  if (!pue) return [];
  return S.vacantes.filter((v) => v.id !== id && v.estado !== 'DESCARTADA' &&
    normalizar(v.puesto) === pue && normalizar(v.empresa) === emp && v.provincia === prov);
}

function mostrarAvisos() {
  const avisos = $('#vac-avisos');
  avisos.replaceChildren();
  const add = (texto, error = false) => avisos.append(h('div', { class: `aviso${error ? ' error' : ''}`, text: texto }));

  const dups = posiblesDuplicados();
  if (dups.length) add(`Posible duplicado: ya hay ${dups.length === 1 ? 'una vacante' : `${dups.length} vacantes`} con la misma empresa, puesto y provincia.`);
  const fpub = val('fechaPublicacion');
  if (fpub && diasDesde(fpub) > DIAS_ANUNCIO_VIEJO) add(`El anuncio tiene más de ${DIAS_ANUNCIO_VIEJO} días: puede ser viejo. Confírmalo antes de compartir.`);
  const url = val('enlace');
  if (url && !esURLValida(url)) add('El enlace no es válido: debe empezar con http:// o https://', true);
  if (!val('comoPostular')) add('Sin «Cómo postular» la vacante se guarda como PENDIENTE y no se puede compartir.');
}

async function guardar(comoPendiente) {
  const errores = [];
  const url = val('enlace');
  if (!val('puesto')) errores.push('Escribe el puesto.');
  if (url && !esURLValida(url)) errores.push('El enlace no es válido.');
  if (!comoPendiente) {
    if (!val('familia')) errores.push('Elige la familia.');
    if (!val('provincia')) errores.push('Elige la provincia (o Remoto).');
    if (!url) errores.push('Pega el enlace de la fuente.');
    if (!val('fuente')) errores.push('Indica la fuente.');
    if (!val('ultimaVerificacion')) errores.push('Indica la fecha de verificación.');
  }
  if (errores.length) {
    mostrarAvisos();
    for (const e of errores) $('#vac-avisos').prepend(h('div', { class: 'aviso error', text: e }));
    $('#dlg-vacante').scrollTop = 0;
    return;
  }

  const ahora = new Date().toISOString();
  const id = val('id') || uid();
  const previa = S.vacantes.find((v) => v.id === id);
  const v = { ...(previa || { creada: ahora }), id, actualizada: ahora };
  for (const k of Object.keys(campos)) if (k !== 'id') v[k] = val(k);
  v.textoOriginal = $('#dlg-vacante').dataset.textoOriginal || '';
  if (v.provincia === 'remoto') { v.distrito = ''; v.modalidad = 'remoto'; }
  v.empresaId = empresaPorNombre(v.empresa)?.id || '';
  if (!v.ultimaVerificacion) v.ultimaVerificacion = hoyISO();

  let forzada = false;
  if (comoPendiente) v.estado = 'PENDIENTE';
  else if (!v.comoPostular && ['VERIFICADA', 'PUBLICADA'].includes(v.estado)) {
    v.estado = 'PENDIENTE';
    forzada = true;
  }
  if (v.fechaCierre && v.fechaCierre < hoyISO() && v.estado !== 'DESCARTADA') v.estado = 'VENCIDA';

  await db.put('vacantes', v);
  const i = S.vacantes.findIndex((x) => x.id === id);
  if (i >= 0) S.vacantes[i] = v; else S.vacantes.push(v);
  $('#dlg-vacante').close();
  toast(forzada ? 'Guardada como PENDIENTE: falta «Cómo postular»' : 'Vacante guardada');
  notificar();
}

async function borrar() {
  const id = val('id');
  if (!id || !confirm('¿Borrar esta vacante? Esta acción no se puede deshacer.')) return;
  await db.del('vacantes', id);
  S.vacantes = S.vacantes.filter((v) => v.id !== id);
  $('#dlg-vacante').close();
  toast('Vacante borrada');
  notificar();
}

/** Marca una vacante como verificada hoy. */
export async function verificarHoy(v) {
  v.ultimaVerificacion = hoyISO();
  v.actualizada = new Date().toISOString();
  await db.put('vacantes', v);
  toast('Verificación anotada con fecha de hoy');
  notificar();
}
