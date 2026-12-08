// Arranque de la app: navegación, selector de provincia, captura desde Compartir y service worker.
import {
  S, bus, cargar, pref, setPref, opcionesProvincia, opcionesDistrito, provincia
} from './estado.js';
import { h, $, $$, llenarSelect, toast } from './util.js';
import { iniciarRonda, renderRonda } from './ronda.js';
import { iniciarVacantes, renderVacantes, salirModoResumen } from './vacantes.js';
import { iniciarCaptura, abrirVacante } from './captura.js';
import { iniciarEmpresas, renderEmpresas } from './empresas.js';
import { iniciarCompartir } from './compartir.js';
import { iniciarRespaldo, renderRespaldo, necesitaRespaldo } from './respaldo.js';
import { iniciarAjustes, renderAjustes } from './ajustes.js';
import { renderInicio } from './inicio.js';

const VISTAS = {
  inicio: renderInicio,
  ronda: renderRonda,
  vacantes: renderVacantes,
  empresas: renderEmpresas,
  mas: () => { renderRespaldo(); renderAjustes(); }
};

let vistaActual = 'inicio';

function mostrarVista(nombre, { empujar = true } = {}) {
  if (!VISTAS[nombre]) nombre = 'inicio';
  if (nombre !== 'vacantes') salirModoResumen();
  vistaActual = nombre;
  for (const s of $$('.view')) s.hidden = s.dataset.view !== nombre;
  for (const b of $$('.bottomnav button')) b.classList.toggle('active', b.dataset.go === nombre);
  if (empujar && location.hash !== '#' + nombre) history.pushState(null, '', '#' + nombre);
  VISTAS[nombre]();
  window.scrollTo(0, 0);
}

function refrescar() {
  // En «Más» no se redibuja para no borrar lo que se está editando en Ajustes.
  if (vistaActual === 'mas') renderRespaldo(); else VISTAS[vistaActual]();
  actualizarBanner();
}

function prepararSelectores() {
  const selP = $('#sel-provincia');
  const selD = $('#sel-distrito');
  let prov = pref('provincia', 'cocle');
  if (prov !== 'todas' && !provincia(prov)) prov = 'cocle';
  llenarSelect(selP, opcionesProvincia({ conTodas: true }), prov);

  const llenarDistritos = () => {
    const p = selP.value;
    const ds = provincia(p)?.distritos || [];
    selD.hidden = p === 'todas' || !ds.length;
    let d = pref('distrito', '');
    if (!ds.some((x) => x.id === d)) d = '';
    llenarSelect(selD, opcionesDistrito(p), d);
    setPref('distrito', d);
  };
  llenarDistritos();

  selP.addEventListener('change', () => {
    setPref('provincia', selP.value);
    setPref('distrito', '');
    llenarDistritos();
    refrescar();
  });
  selD.addEventListener('change', () => {
    setPref('distrito', selD.value);
    refrescar();
  });
}

function actualizarBanner() {
  const b = $('#banner');
  const avisos = [];
  if (!navigator.onLine) avisos.push(h('span', { text: 'Sin conexión: puedes consultar tus datos, pero los enlaces no abrirán.' }));
  if (necesitaRespaldo()) {
    avisos.push(h('span', { text: 'Hace más de 7 días que no haces un respaldo.' }),
      h('button', { type: 'button', class: 'btn small', text: 'Hacer respaldo', onclick: () => mostrarVista('mas') }));
  }
  b.replaceChildren(...avisos);
  b.hidden = !avisos.length;
}

/** Si la app se abrió desde el menú Compartir de Android, abre la captura con lo compartido. */
function revisarCompartido() {
  const p = new URLSearchParams(location.search);
  if (!p.has('captura') && !p.has('url') && !p.has('text') && !p.has('title')) return;
  const compartido = { title: p.get('title') || '', text: p.get('text') || '', url: p.get('url') || '' };
  history.replaceState(null, '', location.pathname + '#vacantes');
  mostrarVista('vacantes', { empujar: false });
  if (compartido.title || compartido.text || compartido.url) abrirVacante(null, compartido);
  else abrirVacante();
}

async function iniciar() {
  try {
    await cargar();
  } catch (e) {
    console.error(e);
    $('#main').replaceChildren(h('p', { class: 'empty', text: 'No se pudieron cargar los datos iniciales. Abre la app con conexión la primera vez.' }));
    return;
  }
  prepararSelectores();
  iniciarRonda();
  iniciarVacantes();
  iniciarCaptura();
  iniciarEmpresas();
  iniciarCompartir();
  iniciarRespaldo();
  iniciarAjustes();

  for (const b of $$('.bottomnav button')) b.addEventListener('click', () => mostrarVista(b.dataset.go));
  $('#fab-nueva').addEventListener('click', () => abrirVacante());
  window.addEventListener('popstate', () => mostrarVista(location.hash.slice(1), { empujar: false }));
  window.addEventListener('online', actualizarBanner);
  window.addEventListener('offline', actualizarBanner);
  bus.addEventListener('cambio', refrescar);

  // Cerrar diálogos tocando el fondo.
  for (const d of $$('dialog')) {
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  }

  mostrarVista(location.hash.slice(1) || 'inicio', { empujar: false });
  actualizarBanner();
  revisarCompartido();
  window.__radar = S; // ayuda para depurar desde la consola
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => toast('No se pudo activar el modo sin conexión'));
  });
}

iniciar();
