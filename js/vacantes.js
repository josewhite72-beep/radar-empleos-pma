// Lista de vacantes con buscador (incluye sinónimos de cada familia), filtros y modo resumen.
import {
  S, familia, familiaNombre, lugarTexto, enUbicacionActiva, esCompartible, posiblementeVencida,
  enviosDe, MAX_RESUMEN
} from './estado.js';
import { h, $, fmtFecha, normalizar, llenarSelect, enlace, toast } from './util.js';
import { abrirVacante, verificarHoy } from './captura.js';
import { abrirCompartir } from './compartir.js';

let modoResumen = false;
const seleccion = new Set();

const ORDEN_ESTADO = { VERIFICADA: 0, PUBLICADA: 1, PENDIENTE: 2, VENCIDA: 3, DESCARTADA: 4 };

export function iniciarVacantes() {
  let t;
  $('#vac-buscar').addEventListener('input', () => { clearTimeout(t); t = setTimeout(renderVacantes, 200); });
  for (const id of ['#f-familia', '#f-empresa', '#f-modalidad', '#f-estado', '#f-compartida']) {
    $(id).addEventListener('change', renderVacantes);
  }
  $('#f-limpiar').addEventListener('click', () => {
    $('#f-familia').value = '';
    $('#f-empresa').value = '';
    $('#f-modalidad').value = '';
    $('#f-estado').value = 'activas';
    $('#f-compartida').value = '';
    $('#vac-buscar').value = '';
    renderVacantes();
  });
  $('#btn-modo-resumen').addEventListener('click', () => {
    modoResumen = true;
    seleccion.clear();
    renderVacantes();
  });
  $('#btn-cancelar-resumen').addEventListener('click', () => {
    modoResumen = false;
    seleccion.clear();
    renderVacantes();
  });
  $('#btn-generar-resumen').addEventListener('click', () => {
    const lista = S.vacantes.filter((v) => seleccion.has(v.id));
    if (!lista.length) { toast('Elige al menos una vacante'); return; }
    if (abrirCompartir(lista, 'resumen')) {
      modoResumen = false;
      seleccion.clear();
      renderVacantes();
    }
  });
}

/** ¿El texto buscado coincide con la vacante, directamente o por las palabras de su familia? */
export function coincide(v, consulta) {
  const q = normalizar(consulta);
  if (!q) return true;
  const texto = normalizar([v.puesto, v.empresa, v.requisitos, v.localidad, lugarTexto(v)].join(' '));
  if (texto.includes(q)) return true;
  const fam = familia(v.familia);
  if (!fam) return false;
  if (normalizar(fam.nombre).includes(q)) return true;
  return fam.palabras.some((p) => {
    const np = normalizar(p);
    return np.includes(q) || q.includes(np);
  });
}

function filtradas() {
  const q = $('#vac-buscar').value;
  const fFam = $('#f-familia').value;
  const fEmp = $('#f-empresa').value;
  const fMod = $('#f-modalidad').value;
  const fEst = $('#f-estado').value;
  const fComp = $('#f-compartida').value;
  return S.vacantes
    .filter(enUbicacionActiva)
    .filter((v) => !fFam || v.familia === fFam)
    .filter((v) => !fEmp || normalizar(v.empresa) === fEmp)
    .filter((v) => !fMod || v.modalidad === fMod)
    .filter((v) => fEst === '' ? true : fEst === 'activas' ? esCompartible(v) : v.estado === fEst)
    .filter((v) => {
      if (!fComp) return true;
      const n = enviosDe(v.id).length;
      return fComp === 'si' ? n > 0 : n === 0;
    })
    .filter((v) => coincide(v, q))
    .sort((a, b) => (ORDEN_ESTADO[a.estado] ?? 9) - (ORDEN_ESTADO[b.estado] ?? 9) ||
      String(b.creada).localeCompare(String(a.creada)));
}

function actualizarFiltros() {
  const famAct = $('#f-familia').value;
  llenarSelect($('#f-familia'), [{ value: '', text: 'Todas' }, ...S.familias.map((f) => ({ value: f.id, text: f.nombre }))], famAct);
  const empAct = $('#f-empresa').value;
  const empresas = [...new Map(S.vacantes.filter((v) => v.empresa).map((v) => [normalizar(v.empresa), v.empresa])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1]));
  llenarSelect($('#f-empresa'), [{ value: '', text: 'Todas' }, ...empresas.map(([k, n]) => ({ value: k, text: n }))], empAct);
}

export function renderVacantes() {
  actualizarFiltros();
  const lista = filtradas();
  $('#vac-contador').textContent = `${lista.length} ${lista.length === 1 ? 'vacante' : 'vacantes'}`;
  $('#resumen-barra').hidden = !modoResumen;
  $('#btn-modo-resumen').hidden = modoResumen;
  $('#resumen-contador').textContent = `${seleccion.size} seleccionadas (máx. ${MAX_RESUMEN})`;
  const cont = $('#vac-lista');
  if (!lista.length) {
    cont.replaceChildren(h('p', {
      class: 'empty',
      text: S.vacantes.length
        ? 'Ninguna vacante coincide con la búsqueda, los filtros o la ubicación activa.'
        : 'Todavía no hay vacantes. Usa el botón + o comparte un anuncio desde otra app.'
    }));
    return;
  }
  cont.replaceChildren(...lista.map((v) => tarjetaVacante(v, { seleccionable: modoResumen })));
}

/** Tarjeta de vacante, usada también en Inicio. */
export function tarjetaVacante(v, { seleccionable = false } = {}) {
  const compartible = esCompartible(v);
  const vieja = posiblementeVencida(v);
  const envios = enviosDe(v.id);
  const sel = seleccion.has(v.id);

  const casilla = seleccionable && compartible ? h('label', { class: 'check' },
    h('input', {
      type: 'checkbox',
      checked: sel,
      'aria-label': 'Incluir en el resumen',
      onchange: (e) => {
        if (e.target.checked) {
          if (seleccion.size >= MAX_RESUMEN) {
            e.target.checked = false;
            toast(`Máximo ${MAX_RESUMEN} vacantes por resumen`);
            return;
          }
          seleccion.add(v.id);
        } else {
          seleccion.delete(v.id);
        }
        renderVacantes();
      }
    })) : null;

  const detalles = [
    v.empresa || 'Empresa no indicada',
    lugarTexto(v) || 'Ubicación no indicada'
  ].join(' · ');

  return h('article', { class: `card${sel ? ' sel' : ''}` },
    h('div', { class: 'card-top' }, h('h3', { text: v.puesto || '(sin puesto)' }), casilla),
    h('p', { class: 'meta', text: detalles }),
    h('p', { class: 'meta', text: [
      familiaNombre(v.familia),
      v.salario ? `Salario: ${v.salario}` : '',
      v.fechaCierre ? `Cierra: ${fmtFecha(v.fechaCierre)}` : ''
    ].filter(Boolean).join(' · ') }),
    v.requisitos ? h('p', { class: 'req', text: v.requisitos.split('\n').slice(0, 3).join('\n') }) : null,
    h('div', { class: 'badges' },
      h('span', { class: `badge ${v.estado}`, text: v.estado }),
      vieja ? h('span', { class: 'badge alerta', text: 'Posiblemente vencida' }) : null,
      v.modalidad === 'remoto' ? h('span', { class: 'badge neutro', text: 'Remoto' }) : null,
      envios.length ? h('span', { class: 'badge ok', text: `Compartida ×${envios.length}` }) : null
    ),
    h('p', { class: 'meta', text: `Fuente: ${v.fuente || 'sin indicar'} · Verificada: ${fmtFecha(v.ultimaVerificacion) || '—'}` }),
    seleccionable ? null : h('div', { class: 'acciones' },
      enlace(v.enlace, 'Ver convocatoria'),
      h('button', {
        type: 'button', class: 'btn small primary', text: 'Compartir', disabled: !compartible,
        title: compartible ? '' : 'Solo se comparten vacantes verificadas o publicadas',
        onclick: () => abrirCompartir([v], 'individual')
      }),
      ['VERIFICADA', 'PUBLICADA', 'PENDIENTE'].includes(v.estado)
        ? h('button', { type: 'button', class: 'btn small', text: 'Sigue abierta', onclick: () => verificarHoy(v) })
        : null,
      h('button', { type: 'button', class: 'btn small', text: 'Editar', onclick: () => abrirVacante(v) })
    )
  );
}

export function salirModoResumen() {
  modoResumen = false;
  seleccion.clear();
}

export const hayModoResumen = () => modoResumen;
