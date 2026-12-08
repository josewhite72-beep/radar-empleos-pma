// Empresas en el radar: fichas con canales oficiales, aperturas anunciadas y vacantes vinculadas.
import * as db from './db.js';
import {
  S, opcionesProvincia, opcionesDistrito, provinciaNombre, distritoNombre, empresaEnUbicacionActiva,
  esCompartible, notificar, ubicacionActiva
} from './estado.js';
import { h, $, fmtFecha, hoyISO, normalizar, slugify, uid, esURLValida, enlace, toast, llenarSelect, diasDesde } from './util.js';

export function iniciarEmpresas() {
  const dlg = $('#dlg-empresa');
  dlg.querySelector('[data-close]').addEventListener('click', () => dlg.close());
  $('#btn-nueva-empresa').addEventListener('click', () => abrirEmpresa());
  $('#emp-solo-aperturas').addEventListener('change', renderEmpresas);
  $('#emp-provincia').addEventListener('change', () => {
    llenarSelect($('#emp-distrito'), opcionesDistrito($('#emp-provincia').value, 'No indicado'), '');
  });
  $('#form-empresa').addEventListener('submit', (e) => { e.preventDefault(); guardar(); });
  $('#btn-borrar-empresa').addEventListener('click', borrar);
}

export const vacantesDeEmpresa = (e) =>
  S.vacantes.filter((v) => v.empresaId === e.id || (v.empresa && normalizar(v.empresa) === normalizar(e.nombre)));

export function renderEmpresas() {
  const solo = $('#emp-solo-aperturas').checked;
  const lista = S.empresas
    .filter(empresaEnUbicacionActiva)
    .filter((e) => !solo || e.apertura)
    .sort((a, b) => Number(!!b.apertura) - Number(!!a.apertura) || a.nombre.localeCompare(b.nombre));
  const cont = $('#emp-lista');
  if (!lista.length) {
    cont.replaceChildren(h('p', { class: 'empty', text: 'No hay empresas para esta ubicación.' }));
    return;
  }
  cont.replaceChildren(...lista.map(tarjetaEmpresa));
}

export function tarjetaEmpresa(e) {
  const vacs = vacantesDeEmpresa(e);
  const activas = vacs.filter(esCompartible).length;
  const lugar = [e.direccion, distritoNombre(e.provincia, e.distrito), provinciaNombre(e.provincia)].filter(Boolean).join(', ');
  return h('article', { class: `card${e.apertura ? ' apertura' : ''}` },
    h('h3', { text: e.nombre }),
    h('p', { class: 'meta', text: [e.actividad, lugar].filter(Boolean).join(' · ') }),
    h('div', { class: 'badges' },
      e.apertura ? h('span', { class: 'badge alerta', text: `Apertura anunciada${e.aperturaFecha ? ' · ' + fmtFecha(e.aperturaFecha) : ''}` }) : null,
      h('span', { class: `badge ${activas ? 'ok' : 'neutro'}`, text: `${activas} vacantes activas` }),
      e.ultimaRevision && diasDesde(e.ultimaRevision) <= 7 ? h('span', { class: 'badge ok', text: 'Revisada esta semana' }) : null
    ),
    e.correoRRHH ? h('p', { class: 'meta', text: `RR. HH.: ${e.correoRRHH}` }) : null,
    e.notas ? h('p', { class: 'req', text: e.notas }) : null,
    h('p', { class: 'meta', text: `Última revisión: ${fmtFecha(e.ultimaRevision) || 'nunca'}` }),
    h('div', { class: 'acciones' },
      enlace(e.trabajaConNosotros, 'Trabaja con nosotros', 'btn small primary'),
      enlace(e.web, 'Sitio web'),
      enlace(e.aperturaFuente, 'Anuncio de apertura'),
      h('button', { type: 'button', class: 'btn small', text: 'Revisada hoy', onclick: () => revisadaHoy(e) }),
      h('button', { type: 'button', class: 'btn small', text: 'Editar', onclick: () => abrirEmpresa(e) })
    )
  );
}

async function revisadaHoy(e) {
  e.ultimaRevision = hoyISO();
  await db.put('empresas', e);
  toast('Revisión anotada');
  notificar();
}

const campos = {
  id: '#emp-id', nombre: '#emp-nombre', razonSocial: '#emp-razon', actividad: '#emp-actividad',
  provincia: '#emp-provincia', direccion: '#emp-direccion', web: '#emp-web',
  trabajaConNosotros: '#emp-trabaja', correoRRHH: '#emp-correo', redes: '#emp-redes',
  aperturaFecha: '#emp-apertura-fecha', aperturaFuente: '#emp-apertura-fuente',
  notas: '#emp-notas', ultimaRevision: '#emp-revision'
};

export function abrirEmpresa(e = null) {
  llenarSelect($('#emp-provincia'), opcionesProvincia({ vacia: true }));
  const activa = ubicacionActiva();
  const prov = e ? e.provincia : (activa.provincia === 'todas' ? '' : activa.provincia);
  for (const [k, sel] of Object.entries(campos)) $(sel).value = e?.[k] ?? '';
  $('#emp-provincia').value = prov || '';
  llenarSelect($('#emp-distrito'), opcionesDistrito($('#emp-provincia').value, 'No indicado'),
    e ? (e.distrito || '') : (activa.provincia === 'todas' ? '' : activa.distrito));
  $('#emp-apertura').checked = !!e?.apertura;
  $('#dlg-empresa-titulo').textContent = e ? 'Editar empresa' : 'Agregar empresa';
  $('#btn-borrar-empresa').hidden = !e;

  const cont = $('#emp-vacantes');
  cont.replaceChildren();
  if (e) {
    const vacs = vacantesDeEmpresa(e);
    cont.append(h('p', { class: 'hint', text: vacs.length ? 'Vacantes vinculadas:' : 'Sin vacantes vinculadas.' }));
    if (vacs.length) {
      cont.append(h('ul', {}, ...vacs.map((v) => h('li', { text: `${v.puesto} · ${v.estado}` }))));
    }
  }
  $('#dlg-empresa').showModal();
}

async function guardar() {
  const v = (k) => $(campos[k]).value.trim();
  const errores = [];
  if (!v('nombre')) errores.push('Escribe el nombre comercial.');
  for (const k of ['web', 'trabajaConNosotros', 'aperturaFuente']) {
    if (v(k) && !esURLValida(v(k))) errores.push('Revisa los enlaces: deben empezar con http:// o https://');
  }
  if (errores.length) { toast([...new Set(errores)].join(' ')); return; }

  const id = v('id') || slugify(v('nombre')) || uid();
  const previa = S.empresas.find((x) => x.id === id);
  if (!v('id') && previa) { toast('Ya existe una empresa con ese nombre'); return; }
  const e = { ...(previa || {}), id };
  for (const k of Object.keys(campos)) if (k !== 'id') e[k] = v(k);
  e.distrito = $('#emp-distrito').value;
  e.apertura = $('#emp-apertura').checked;
  await db.put('empresas', e);
  const i = S.empresas.findIndex((x) => x.id === id);
  if (i >= 0) S.empresas[i] = e; else S.empresas.push(e);
  $('#dlg-empresa').close();
  toast('Empresa guardada');
  notificar();
}

async function borrar() {
  const id = $('#emp-id').value;
  if (!id || !confirm('¿Borrar esta empresa? Las vacantes no se borran.')) return;
  await db.del('empresas', id);
  S.empresas = S.empresas.filter((e) => e.id !== id);
  $('#dlg-empresa').close();
  toast('Empresa borrada');
  notificar();
}
