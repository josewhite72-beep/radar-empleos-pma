// Respaldo: exportar e importar todo en JSON, y exportar vacantes en CSV.
import * as db from './db.js';
import { S, pref, setPref, recargar, notificar, familiaNombre, lugarTexto } from './estado.js';
import { $, hoyISO, descargar, toast, haceCuanto } from './util.js';

const APP = 'radar-empleo-panama';
const DIAS_RECORDATORIO = 7;

export function iniciarRespaldo() {
  $('#btn-exportar-json').addEventListener('click', exportarJSON);
  $('#btn-exportar-csv').addEventListener('click', exportarCSV);
  $('#inp-importar').addEventListener('change', importar);
}

export function ultimoRespaldo() {
  return pref('ultimoRespaldo', null);
}

export function necesitaRespaldo() {
  if (!S.vacantes.length && !S.envios.length) return false;
  const u = ultimoRespaldo();
  return !u || (Date.now() - new Date(u).getTime()) / 86400000 > DIAS_RECORDATORIO;
}

export function renderRespaldo() {
  const u = ultimoRespaldo();
  $('#respaldo-estado').textContent =
    `${S.vacantes.length} vacantes, ${S.empresas.length} empresas y ${S.envios.length} envíos guardados en este teléfono. ` +
    `Último respaldo: ${u ? haceCuanto(u) : 'nunca'}.`;
}

async function exportarJSON() {
  const [vacantes, empresas, envios, ronda, catalogos] = await Promise.all(
    ['vacantes', 'empresas', 'envios', 'ronda', 'catalogos'].map((s) => db.getAll(s))
  );
  const datos = { app: APP, version: 1, exportado: new Date().toISOString(), vacantes, empresas, envios, ronda, catalogos };
  descargar(`radar-empleo-respaldo-${hoyISO()}.json`, JSON.stringify(datos, null, 2), 'application/json');
  setPref('ultimoRespaldo', new Date().toISOString());
  toast('Respaldo descargado');
  notificar();
}

function celda(x) {
  const s = String(x ?? '');
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function exportarCSV() {
  const cols = [
    ['Puesto', (v) => v.puesto], ['Empresa', (v) => v.empresa], ['Familia', (v) => familiaNombre(v.familia)],
    ['Lugar', (v) => lugarTexto(v)], ['Modalidad', (v) => v.modalidad], ['Salario', (v) => v.salario],
    ['Requisitos', (v) => v.requisitos], ['Cómo postular', (v) => v.comoPostular], ['Enlace', (v) => v.enlace],
    ['Fuente', (v) => v.fuente], ['Publicada', (v) => v.fechaPublicacion], ['Cierra', (v) => v.fechaCierre],
    ['Verificada', (v) => v.ultimaVerificacion], ['Estado', (v) => v.estado],
    ['Envíos', (v) => S.envios.filter((e) => e.vacanteId === v.id).length]
  ];
  const filas = [cols.map(([n]) => n).join(',')];
  for (const v of S.vacantes) filas.push(cols.map(([, f]) => celda(f(v))).join(','));
  descargar(`radar-empleo-vacantes-${hoyISO()}.csv`, '﻿' + filas.join('\r\n'), 'text/csv;charset=utf-8');
  toast('CSV descargado');
}

const esLista = (x) => Array.isArray(x) && x.every((o) => o && typeof o === 'object');

async function importar(e) {
  const archivo = e.target.files?.[0];
  e.target.value = '';
  if (!archivo) return;
  let datos;
  try {
    datos = JSON.parse(await archivo.text());
  } catch {
    toast('El archivo no es un JSON válido');
    return;
  }
  if (datos?.app !== APP || !esLista(datos.vacantes) || !esLista(datos.empresas)) {
    toast('Este archivo no es un respaldo de Radar Empleo');
    return;
  }
  const resumen = `${datos.vacantes.length} vacantes y ${datos.empresas.length} empresas`;
  if (!confirm(`Se reemplazarán todos los datos actuales por los del respaldo (${resumen}). ¿Continuar?`)) return;

  const listas = {
    vacantes: datos.vacantes.filter((o) => typeof o.id === 'string'),
    empresas: datos.empresas.filter((o) => typeof o.id === 'string'),
    envios: esLista(datos.envios) ? datos.envios.filter((o) => typeof o.id === 'string') : [],
    ronda: esLista(datos.ronda) ? datos.ronda.filter((o) => typeof o.key === 'string') : [],
    catalogos: esLista(datos.catalogos) ? datos.catalogos.filter((o) => typeof o.nombre === 'string') : []
  };
  for (const [store, lista] of Object.entries(listas)) {
    if (store === 'catalogos' && !lista.length) continue;
    await db.clear(store);
    await db.bulkPut(store, lista);
  }
  await recargar();
  toast(`Respaldo importado: ${resumen}`);
  notificar();
}
