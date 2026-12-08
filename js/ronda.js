// Ronda diaria: enlaces de búsqueda armados para la provincia, el distrito y la palabra elegidos.
// La app no consulta ningún portal: solo abre enlaces y registra cuándo se revisaron.
import * as db from './db.js';
import { S, ubicacionActiva, provinciaNombre, distritoNombre, pref, setPref, familia, notificar } from './estado.js';
import { h, $, slugify, hoyISO, haceCuanto, llenarSelect, esURLValida, toast } from './util.js';

const MODOS = {
  palabraLugar: 'Palabra y lugar',
  lugarDistrito: 'Solo lugar (distrito)',
  lugarProvincia: 'Solo lugar (provincia)',
  palabra: 'Solo palabra: filtra el lugar a mano',
  portada: 'Portada: busca a mano'
};

/** Fuentes que aplican a la provincia activa, en orden de nivel. */
export function fuentesDeRonda(provId = ubicacionActiva().provincia) {
  return S.fuentes
    .filter((f) => f.activa && esURLValida(f.url))
    .filter((f) => !f.provincias?.length || (provId !== 'todas' && f.provincias.includes(provId)))
    .sort((a, b) => (a.nivel || 9) - (b.nivel || 9));
}

function textoLugar(f, ctx) {
  const pn = ctx.prov === 'todas' ? '' : provinciaNombre(ctx.prov);
  const dn = ctx.dist ? distritoNombre(ctx.prov, ctx.dist) : '';
  if (f.formatoLugar === 'linkedin') {
    if (dn) return `${dn}, ${pn}, Panamá`;
    if (pn) return `${pn}, Panamá`;
    return 'Panamá';
  }
  return dn || pn || 'Panamá';
}

function rellenar(tpl, valores) {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => valores[k] ?? '');
}

/** Elige la mejor plantilla disponible y arma la dirección. */
export function construirEnlace(f, ctx) {
  const p = f.plantillas || {};
  const q = (ctx.q || '').trim();
  const qVal = f.formatoPalabra === 'slug' ? slugify(q) : encodeURIComponent(q);
  const loc = encodeURIComponent(textoLugar(f, ctx));
  const base = { q: qVal, loc, provincia: ctx.prov, distrito: ctx.dist || '' };

  if (p.palabraLugar && q) {
    return { url: rellenar(p.palabraLugar, base), modo: 'palabraLugar' };
  }
  if (ctx.prov !== 'todas') {
    if (p.lugarDistrito && ctx.dist) {
      const necesitaLocalidad = p.lugarDistrito.includes('{localidad}');
      const localidad = f.localidades?.[ctx.dist];
      if (!necesitaLocalidad || localidad) {
        return { url: rellenar(p.lugarDistrito, { ...base, localidad: localidad || '' }), modo: 'lugarDistrito' };
      }
    }
    if (p.lugarProvincia) {
      return { url: rellenar(p.lugarProvincia, base), modo: 'lugarProvincia' };
    }
  }
  if (p.palabra && q) {
    return { url: rellenar(p.palabra, base), modo: 'palabra' };
  }
  return { url: f.url, modo: 'portada' };
}

const claveRevision = (fuenteId, ctx) => `${fuenteId}|${ctx.prov}|${ctx.dist || ''}`;

async function registrar(fuenteId, ctx, sinResultados) {
  const key = claveRevision(fuenteId, ctx);
  const previo = S.ronda.get(key) || { key, historial: [] };
  const entrada = { fecha: new Date().toISOString(), sinResultados: !!sinResultados };
  const registro = {
    key,
    fuenteId,
    provincia: ctx.prov,
    distrito: ctx.dist || '',
    fecha: entrada.fecha,
    sinResultados: entrada.sinResultados,
    historial: [entrada, ...(previo.historial || [])].slice(0, 10)
  };
  await db.put('ronda', registro);
  S.ronda.set(key, registro);
}

export function revisadaHoy(fuenteId, ctx = contexto()) {
  const r = S.ronda.get(claveRevision(fuenteId, ctx));
  return !!r && hoyISO(new Date(r.fecha)) === hoyISO();
}

function contexto() {
  const { provincia: prov, distrito: dist } = ubicacionActiva();
  return { prov, dist };
}

function palabraActual() {
  const libre = $('#ronda-palabra-libre').value.trim();
  if (libre) return libre;
  return pref('rondaPalabra', '');
}

export function iniciarRonda() {
  $('#ronda-familia').addEventListener('change', (e) => {
    setPref('rondaFamilia', e.target.value);
    const f = familia(e.target.value);
    setPref('rondaPalabra', f?.palabras?.[0] || '');
    renderRonda();
  });
  let t;
  $('#ronda-palabra-libre').addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(renderRonda, 300);
  });
}

export function renderRonda() {
  const ctx = contexto();
  const famId = pref('rondaFamilia', S.familias[0]?.id || '');
  llenarSelect($('#ronda-familia'), S.familias.map((f) => ({ value: f.id, text: f.nombre })), famId);
  const fam = familia(famId) || S.familias[0];
  let palabra = pref('rondaPalabra', '');
  if (!fam?.palabras.includes(palabra)) {
    palabra = fam?.palabras?.[0] || '';
    setPref('rondaPalabra', palabra);
  }

  const chips = $('#ronda-palabras');
  chips.replaceChildren(...(fam?.palabras || []).map((p) => h('button', {
    type: 'button',
    class: 'chip',
    role: 'radio',
    'aria-checked': String(p === palabra && !$('#ronda-palabra-libre').value.trim()),
    text: p,
    onclick: () => {
      $('#ronda-palabra-libre').value = '';
      setPref('rondaPalabra', p);
      renderRonda();
    }
  })));

  const q = palabraActual();
  const lugar = ctx.dist ? `${distritoNombre(ctx.prov, ctx.dist)}, ${provinciaNombre(ctx.prov)}` : provinciaNombre(ctx.prov);
  const fuentes = fuentesDeRonda(ctx.prov);
  const pendientes = fuentes.filter((f) => !revisadaHoy(f.id, ctx));
  $('#ronda-contexto').textContent =
    `${lugar} · «${q || 'sin palabra'}» · ${pendientes.length} de ${fuentes.length} fuentes por revisar hoy`;

  const ordenadas = [...pendientes, ...fuentes.filter((f) => revisadaHoy(f.id, ctx))];
  const lista = $('#ronda-lista');
  if (!ordenadas.length) {
    lista.replaceChildren(h('p', { class: 'empty', text: 'No hay fuentes activas para esta ubicación.' }));
    return;
  }
  lista.replaceChildren(...ordenadas.map((f) => tarjetaFuente(f, ctx, q)));
}

function tarjetaFuente(f, ctx, q) {
  const { url, modo } = construirEnlace(f, { ...ctx, q });
  const rev = S.ronda.get(claveRevision(f.id, ctx));
  const hecha = revisadaHoy(f.id, ctx);
  const sinRes = rev?.historial?.filter((x) => x.sinResultados).length || 0;
  const total = rev?.historial?.length || 0;

  const estadoClase = f.estado === 'CONFIRMADA' ? 'ok' : f.estado === 'POR VALIDAR' ? 'neutro' : 'alerta';
  const abrir = h('a', {
    href: url, target: '_blank', rel: 'noopener noreferrer', class: 'btn primary small', text: 'Abrir',
    onclick: () => { registrar(f.id, ctx, false).then(() => { renderRonda(); notificar(); }); }
  });

  return h('article', { class: `card ronda ${hecha ? 'hecha' : 'pendiente'}` },
    h('div', { class: 'card-top' },
      h('h3', { text: f.nombre }),
      h('span', { class: 'badge neutro', text: `Nivel ${f.nivel}` })
    ),
    h('p', { class: 'meta', text: MODOS[modo] }),
    h('div', { class: 'badges' },
      h('span', { class: `badge ${estadoClase}`, text: f.estado }),
      hecha ? h('span', { class: 'badge ok', text: 'Revisada hoy' }) : null,
      rev?.sinResultados ? h('span', { class: 'badge alerta', text: 'Última vez: 0 resultados' }) : null
    ),
    f.nota ? h('p', { class: 'meta', text: f.nota }) : null,
    h('p', { class: 'meta', text: `Última revisión: ${rev ? haceCuanto(rev.fecha) : 'nunca'}${total ? ` · 0 resultados en ${sinRes} de ${total}` : ''}` }),
    h('div', { class: 'acciones' },
      abrir,
      h('button', {
        type: 'button', class: 'btn small', text: 'Sin resultados',
        onclick: async () => { await registrar(f.id, ctx, true); toast('Anotado: 0 resultados'); renderRonda(); notificar(); }
      }),
      h('button', {
        type: 'button', class: 'btn small', text: 'Revisada',
        onclick: async () => { await registrar(f.id, ctx, false); renderRonda(); notificar(); }
      })
    )
  );
}

/** Cantidad de fuentes por revisar hoy en la ubicación activa (para Inicio). */
export function pendientesHoy() {
  const ctx = contexto();
  return fuentesDeRonda(ctx.prov).filter((f) => !revisadaHoy(f.id, ctx)).length;
}
