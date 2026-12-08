// Estado compartido de la app, catálogos, preferencias y reglas de las vacantes.
import * as db from './db.js';
import { hoyISO, diasDesde, normalizar } from './util.js';

export const ESTADOS_COMPARTIBLES = ['VERIFICADA', 'PUBLICADA'];
export const DIAS_SIN_VERIFICAR = 14;
export const DIAS_ANUNCIO_VIEJO = 30;
export const MAX_RESUMEN = 8;

export const PLANTILLAS_ORIGINALES = {
  individual: [
    '📌 *{puesto}*',
    '🏢 {empresa}',
    '📍 {lugar}',
    '🕒 {modalidad}',
    '💵 {salario}',
    '📋 Requisitos: {requisitos}',
    '✉️ Cómo postular: {como_postular}',
    '⏳ Cierra: {fecha_cierre}',
    '🔗 {enlace}',
    '',
    '_Fuente: {fuente} · Revisado el {ultima_verificacion}_',
    '_Postula solo por los canales oficiales. Ninguna empresa seria cobra por postular._'
  ].join('\n'),
  resumenCabecera: '📡 *Radar Empleo · {provincia} · {fecha}*',
  resumenItem: '{n}. *{puesto}* – {empresa} ({lugar})\n   {enlace}',
  resumenPie: '_Revisado el {fecha}. Postula solo por los canales oficiales._'
};

export const S = {
  familias: [],
  ubicaciones: [],
  fuentes: [],
  plantillas: { ...PLANTILLAS_ORIGINALES },
  vacantes: [],
  empresas: [],
  envios: [],
  ronda: new Map()
};

// Aviso de cambios para que la vista activa se vuelva a dibujar.
export const bus = new EventTarget();
export function notificar() {
  bus.dispatchEvent(new Event('cambio'));
}

// ---------- Preferencias (localStorage, con try/catch) ----------
const PREF = 'radar.';
export function pref(clave, defecto) {
  try {
    const v = localStorage.getItem(PREF + clave);
    return v === null ? defecto : JSON.parse(v);
  } catch {
    return defecto;
  }
}
export function setPref(clave, valor) {
  try { localStorage.setItem(PREF + clave, JSON.stringify(valor)); } catch { /* sin almacenamiento */ }
}

export const ubicacionActiva = () => ({
  provincia: pref('provincia', 'cocle'),
  distrito: pref('distrito', '')
});

// ---------- Carga ----------
async function leerJSON(ruta) {
  const r = await fetch(ruta, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`No se pudo leer ${ruta}`);
  return r.json();
}

export async function cargarCatalogosOriginales() {
  const [familias, ubicaciones, fuentes] = await Promise.all([
    leerJSON('./data/familias.json'),
    leerJSON('./data/ubicaciones.json'),
    leerJSON('./data/fuentes.json')
  ]);
  await db.bulkPut('catalogos', [
    { nombre: 'familias', datos: familias },
    { nombre: 'ubicaciones', datos: ubicaciones },
    { nombre: 'fuentes', datos: fuentes }
  ]);
}

export async function cargar() {
  let catalogos = await db.getAll('catalogos');
  const tiene = (n) => catalogos.some((c) => c.nombre === n);
  if (!tiene('familias') || !tiene('ubicaciones') || !tiene('fuentes')) {
    await cargarCatalogosOriginales();
    catalogos = await db.getAll('catalogos');
  }
  const meta = catalogos.find((c) => c.nombre === 'meta')?.datos || {};
  if (!meta.empresasIniciales) {
    const iniciales = await leerJSON('./data/empresas.json');
    const existentes = await db.getAll('empresas');
    const nuevas = iniciales.filter((e) => !existentes.some((x) => x.id === e.id));
    await db.bulkPut('empresas', nuevas);
    await db.put('catalogos', { nombre: 'meta', datos: { ...meta, empresasIniciales: true } });
  }
  await recargar();
}

export async function recargar() {
  const [catalogos, vacantes, empresas, envios, ronda] = await Promise.all([
    db.getAll('catalogos'), db.getAll('vacantes'), db.getAll('empresas'),
    db.getAll('envios'), db.getAll('ronda')
  ]);
  const cat = (n) => catalogos.find((c) => c.nombre === n)?.datos;
  S.familias = cat('familias') || [];
  S.ubicaciones = cat('ubicaciones') || [];
  S.fuentes = cat('fuentes') || [];
  S.plantillas = { ...PLANTILLAS_ORIGINALES, ...(cat('plantillas') || {}) };
  S.empresas = empresas;
  S.envios = envios;
  S.ronda = new Map(ronda.map((r) => [r.key, r]));
  S.vacantes = vacantes;
  await aplicarVencimientos();
}

/** Pasa a VENCIDA las vacantes cuya fecha de cierre ya pasó. */
async function aplicarVencimientos() {
  const hoy = hoyISO();
  const cambiadas = [];
  for (const v of S.vacantes) {
    if (v.fechaCierre && v.fechaCierre < hoy && ['VERIFICADA', 'PUBLICADA', 'PENDIENTE'].includes(v.estado)) {
      v.estado = 'VENCIDA';
      v.actualizada = new Date().toISOString();
      cambiadas.push(v);
    }
  }
  if (cambiadas.length) await db.bulkPut('vacantes', cambiadas);
}

export async function guardarCatalogo(nombre, datos) {
  await db.put('catalogos', { nombre, datos });
  if (nombre === 'familias') S.familias = datos;
  if (nombre === 'ubicaciones') S.ubicaciones = datos;
  if (nombre === 'fuentes') S.fuentes = datos;
  if (nombre === 'plantillas') S.plantillas = { ...PLANTILLAS_ORIGINALES, ...datos };
}

// ---------- Consultas sobre catálogos ----------
export const provincia = (id) => S.ubicaciones.find((p) => p.id === id);
export const provinciaNombre = (id) =>
  id === 'remoto' ? 'Remoto' : id === 'todas' ? 'Todo Panamá' : (provincia(id)?.nombre || '');
export const distritoNombre = (provId, distId) =>
  provincia(provId)?.distritos?.find((d) => d.id === distId)?.nombre || '';
export const familia = (id) => S.familias.find((f) => f.id === id);
export const familiaNombre = (id) => familia(id)?.nombre || '';

/** Texto de lugar para mostrar: localidad, distrito, provincia. */
export function lugarTexto(v) {
  if (v.provincia === 'remoto') return 'Remoto';
  return [v.localidad, distritoNombre(v.provincia, v.distrito), provinciaNombre(v.provincia)]
    .filter(Boolean).join(', ');
}

/** Opciones de provincia para un <select>. */
export function opcionesProvincia({ conTodas = false, conRemoto = false, vacia = false } = {}) {
  const ops = [];
  if (vacia) ops.push({ value: '', text: 'Elegir…' });
  if (conTodas) ops.push({ value: 'todas', text: 'Todo Panamá' });
  ops.push({
    grupo: 'Provincias',
    opciones: S.ubicaciones.filter((u) => u.tipo !== 'comarca').map((u) => ({ value: u.id, text: u.nombre }))
  });
  const comarcas = S.ubicaciones.filter((u) => u.tipo === 'comarca');
  if (comarcas.length) ops.push({ grupo: 'Comarcas', opciones: comarcas.map((u) => ({ value: u.id, text: u.nombre })) });
  if (conRemoto) ops.push({ value: 'remoto', text: 'Remoto' });
  return ops;
}

export function opcionesDistrito(provId, textoVacio = 'Todos los distritos') {
  const ds = provincia(provId)?.distritos || [];
  return [{ value: '', text: ds.length ? textoVacio : 'Sin distritos cargados' },
    ...ds.map((d) => ({ value: d.id, text: d.nombre }))];
}

// ---------- Reglas de las vacantes ----------
export const esCompartible = (v) => ESTADOS_COMPARTIBLES.includes(v.estado);
export const posiblementeVencida = (v) =>
  ESTADOS_COMPARTIBLES.includes(v.estado) && diasDesde(v.ultimaVerificacion) > DIAS_SIN_VERIFICAR;
export const enviosDe = (vacanteId) => S.envios.filter((e) => e.vacanteId === vacanteId);

/** ¿La vacante corresponde a la provincia y distrito activos? Las remotas aparecen siempre. */
export function enUbicacionActiva(v) {
  const { provincia: p, distrito: d } = ubicacionActiva();
  if (v.provincia === 'remoto' || v.modalidad === 'remoto') return true;
  if (p === 'todas') return true;
  if (v.provincia !== p) return false;
  return !d || v.distrito === d;
}

export function empresaEnUbicacionActiva(e) {
  const { provincia: p, distrito: d } = ubicacionActiva();
  if (p === 'todas') return true;
  if (e.provincia !== p) return false;
  return !d || !e.distrito || e.distrito === d;
}

/** Sugiere la familia según las palabras clave encontradas en un texto. */
export function sugerirFamilia(texto) {
  const t = normalizar(texto);
  if (!t) return '';
  let mejor = '';
  let largo = 0;
  for (const f of S.familias) {
    for (const p of f.palabras) {
      const np = normalizar(p);
      if (np && t.includes(np) && np.length > largo) {
        mejor = f.id;
        largo = np.length;
      }
    }
  }
  return mejor;
}

/** Busca la empresa registrada con ese nombre (sin distinguir acentos ni mayúsculas). */
export const empresaPorNombre = (nombre) => {
  const n = normalizar(nombre);
  return n ? S.empresas.find((e) => normalizar(e.nombre) === n) : undefined;
};
