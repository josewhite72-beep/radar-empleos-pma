// Inicio: «Oportunidades que no debes dejar pasar» y contadores de la ubicación activa.
import { S, enUbicacionActiva, empresaEnUbicacionActiva, esCompartible } from './estado.js';
import { h, $, hoyISO, sumarDias, diasDesde } from './util.js';
import { tarjetaVacante } from './vacantes.js';
import { tarjetaEmpresa } from './empresas.js';
import { pendientesHoy } from './ronda.js';

const vacio = (texto) => h('p', { class: 'empty', text: texto });

export function renderInicio() {
  const hoy = hoyISO();
  const activas = S.vacantes.filter(enUbicacionActiva).filter(esCompartible);
  const nuevas = activas
    .filter((v) => diasDesde((v.creada || '').slice(0, 10)) <= 7 || diasDesde(v.fechaPublicacion) <= 7)
    .sort((a, b) => String(b.creada).localeCompare(String(a.creada)));
  const limite = sumarDias(hoy, 5);
  const cierran = activas
    .filter((v) => v.fechaCierre && v.fechaCierre >= hoy && v.fechaCierre <= limite)
    .sort((a, b) => a.fechaCierre.localeCompare(b.fechaCierre));
  const aperturas = S.empresas.filter(empresaEnUbicacionActiva).filter((e) => e.apertura);
  const empresas = S.empresas.filter(empresaEnUbicacionActiva);

  const stat = (n, t) => h('div', { class: 'stat' }, h('b', { text: String(n) }), h('span', { text: t }));
  $('#stats').replaceChildren(
    stat(activas.length, 'Vacantes activas'),
    stat(nuevas.length, 'Nuevas (7 días)'),
    stat(pendientesHoy(), 'Fuentes por revisar hoy'),
    stat(empresas.length, 'Empresas en el radar')
  );

  $('#inicio-nuevas').replaceChildren(...(nuevas.length
    ? nuevas.slice(0, 10).map((v) => tarjetaVacante(v))
    : [vacio('No hay vacantes nuevas en esta ubicación. Empieza por la Ronda.')]));
  $('#inicio-cierran').replaceChildren(...(cierran.length
    ? cierran.map((v) => tarjetaVacante(v))
    : [vacio('Ninguna convocatoria cierra en los próximos 5 días.')]));
  $('#inicio-aperturas').replaceChildren(...(aperturas.length
    ? aperturas.map(tarjetaEmpresa)
    : [vacio('No hay aperturas anunciadas registradas.')]));
}
