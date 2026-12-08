// Ajustes: plantillas de mensaje, familias, fuentes, ubicaciones y restauración de catálogos.
import {
  S, PLANTILLAS_ORIGINALES, guardarCatalogo, cargarCatalogosOriginales, recargar, notificar
} from './estado.js';
import { h, $, slugify, esURLValida, toast } from './util.js';

const ESTADOS_PLANTILLA = ['CONFIRMADA', 'CONFIRMADA CON LIMITACIONES', 'POR VALIDAR'];
const PLANTILLAS_FUENTE = [
  ['palabraLugar', 'Palabra y lugar'],
  ['lugarDistrito', 'Solo lugar (distrito)'],
  ['lugarProvincia', 'Solo lugar (provincia)'],
  ['palabra', 'Solo palabra']
];

export function iniciarAjustes() {
  $('#btn-guardar-plantillas').addEventListener('click', async () => {
    await guardarCatalogo('plantillas', {
      individual: $('#tpl-individual').value,
      resumenCabecera: $('#tpl-resumen-cabecera').value,
      resumenItem: $('#tpl-resumen-item').value,
      resumenPie: $('#tpl-resumen-pie').value
    });
    toast('Plantillas guardadas');
  });
  $('#btn-restaurar-plantillas').addEventListener('click', async () => {
    if (!confirm('¿Volver a las plantillas originales?')) return;
    await guardarCatalogo('plantillas', { ...PLANTILLAS_ORIGINALES });
    renderAjustes();
    toast('Plantillas restauradas');
  });
  $('#btn-guardar-familias').addEventListener('click', guardarFamilias);
  $('#btn-guardar-ubicaciones').addEventListener('click', guardarUbicaciones);
  $('#btn-restaurar-catalogos').addEventListener('click', async () => {
    if (!confirm('¿Restaurar familias, ubicaciones y fuentes originales? Se pierden los cambios hechos en Ajustes.')) return;
    try {
      await cargarCatalogosOriginales();
      await recargar();
      toast('Catálogos restaurados');
      notificar();
    } catch {
      toast('Se necesita conexión para restaurar los catálogos');
    }
  });
}

export function renderAjustes() {
  $('#tpl-individual').value = S.plantillas.individual;
  $('#tpl-resumen-cabecera').value = S.plantillas.resumenCabecera;
  $('#tpl-resumen-item').value = S.plantillas.resumenItem;
  $('#tpl-resumen-pie').value = S.plantillas.resumenPie;

  $('#aj-familias').replaceChildren(...S.familias.map((f) => h('div', { class: 'aj-bloque' },
    h('label', { for: `aj-fam-${f.id}`, text: f.nombre }),
    h('textarea', { id: `aj-fam-${f.id}`, rows: 3 }, f.palabras.join(', '))
  )));

  $('#aj-ubicaciones').replaceChildren(...S.ubicaciones.map((u) => h('div', { class: 'aj-bloque' },
    h('label', { for: `aj-ubi-${u.id}`, text: u.nombre }),
    h('input', { id: `aj-ubi-${u.id}`, value: (u.distritos || []).map((d) => d.nombre).join(', '), placeholder: 'Distritos separados por comas' })
  )));

  renderFuentes();
}

function renderFuentes() {
  const cont = $('#aj-fuentes');
  cont.replaceChildren(
    ...S.fuentes.map((f) => formularioFuente(f)),
    h('button', { type: 'button', class: 'btn full', text: 'Agregar fuente', onclick: agregarFuente })
  );
}

function formularioFuente(f) {
  const id = (k) => `aj-f-${f.id}-${k}`;
  const p = f.plantillas || {};
  return h('details', { class: 'aj-bloque' },
    h('summary', { text: `${f.nombre}${f.activa ? '' : ' (inactiva)'} · ${f.estado}` }),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', id: id('activa'), checked: !!f.activa }), 'Activa en la Ronda'),
    h('label', { for: id('nombre'), text: 'Nombre' }), h('input', { id: id('nombre'), value: f.nombre }),
    h('div', { class: 'grid2' },
      h('label', {}, 'Nivel', h('select', { id: id('nivel') }, ...[1, 2, 3, 4].map((n) => h('option', { value: n, selected: f.nivel === n, text: n })))),
      h('label', {}, 'Estado', h('select', { id: id('estado') }, ...ESTADOS_PLANTILLA.map((e) => h('option', { value: e, selected: f.estado === e, text: e }))))
    ),
    h('label', { for: id('url'), text: 'Dirección principal' }), h('input', { id: id('url'), type: 'url', value: f.url || '' }),
    ...PLANTILLAS_FUENTE.flatMap(([k, t]) => [
      h('label', { for: id(k), text: `Plantilla: ${t}` }),
      h('input', { id: id(k), value: p[k] || '', placeholder: 'Vacío si no aplica' })
    ]),
    h('div', { class: 'grid2' },
      h('label', {}, 'Formato de palabra', h('select', { id: id('fp') },
        h('option', { value: 'encode', selected: f.formatoPalabra !== 'slug', text: 'Texto normal' }),
        h('option', { value: 'slug', selected: f.formatoPalabra === 'slug', text: 'Con guiones (slug)' }))),
      h('label', {}, 'Formato de lugar', h('select', { id: id('fl') },
        h('option', { value: 'texto', selected: f.formatoLugar !== 'linkedin', text: 'Nombre del lugar' }),
        h('option', { value: 'linkedin', selected: f.formatoLugar === 'linkedin', text: 'Distrito, Provincia, Panamá' })))
    ),
    h('label', { for: id('nota'), text: 'Nota' }), h('input', { id: id('nota'), value: f.nota || '' }),
    h('div', { class: 'btn-row' },
      h('button', { type: 'button', class: 'btn primary', text: 'Guardar fuente', onclick: () => guardarFuente(f.id) }),
      h('button', { type: 'button', class: 'btn danger', text: 'Eliminar', onclick: () => eliminarFuente(f.id) })
    )
  );
}

async function guardarFuente(fid) {
  const g = (k) => document.getElementById(`aj-f-${fid}-${k}`);
  const url = g('url').value.trim();
  if (!esURLValida(url)) { toast('La dirección principal debe empezar con http:// o https://'); return; }
  const plantillas = {};
  for (const [k] of PLANTILLAS_FUENTE) {
    const v = g(k).value.trim();
    if (!v) continue;
    if (!esURLValida(v.replace(/\{\w+\}/g, 'x'))) { toast('Revisa las plantillas: deben empezar con https://'); return; }
    plantillas[k] = v;
  }
  const fuentes = S.fuentes.map((f) => f.id !== fid ? f : {
    ...f,
    nombre: g('nombre').value.trim() || f.nombre,
    activa: g('activa').checked,
    nivel: Number(g('nivel').value),
    estado: g('estado').value,
    url,
    plantillas,
    formatoPalabra: g('fp').value,
    formatoLugar: g('fl').value,
    nota: g('nota').value.trim()
  });
  await guardarCatalogo('fuentes', fuentes);
  renderFuentes();
  toast('Fuente guardada');
  notificar();
}

async function eliminarFuente(fid) {
  if (!confirm('¿Eliminar esta fuente?')) return;
  await guardarCatalogo('fuentes', S.fuentes.filter((f) => f.id !== fid));
  renderFuentes();
  notificar();
}

async function agregarFuente() {
  const nombre = prompt('Nombre de la nueva fuente:');
  if (!nombre?.trim()) return;
  const url = prompt('Dirección principal (https://…):', 'https://');
  if (!esURLValida(url)) { toast('Dirección no válida'); return; }
  let id = slugify(nombre) || 'fuente';
  while (S.fuentes.some((f) => f.id === id)) id += '-2';
  await guardarCatalogo('fuentes', [...S.fuentes, {
    id, nombre: nombre.trim(), nivel: 3, estado: 'POR VALIDAR', activa: true, url: url.trim(), plantillas: {}, nota: ''
  }]);
  renderFuentes();
  toast('Fuente agregada: completa sus plantillas');
  notificar();
}

async function guardarFamilias() {
  const familias = S.familias.map((f) => ({
    ...f,
    palabras: document.getElementById(`aj-fam-${f.id}`).value
      .split(',').map((p) => p.trim()).filter(Boolean)
  }));
  if (familias.some((f) => !f.palabras.length)) { toast('Cada familia necesita al menos una palabra'); return; }
  await guardarCatalogo('familias', familias);
  toast('Familias guardadas');
  notificar();
}

async function guardarUbicaciones() {
  const ubicaciones = S.ubicaciones.map((u) => {
    const nombres = document.getElementById(`aj-ubi-${u.id}`).value.split(',').map((n) => n.trim()).filter(Boolean);
    const distritos = nombres.map((n) => {
      const previo = (u.distritos || []).find((d) => d.nombre === n);
      return previo || { id: slugify(n), nombre: n };
    });
    return { ...u, distritos };
  });
  await guardarCatalogo('ubicaciones', ubicaciones);
  toast('Ubicaciones guardadas');
  notificar();
}
