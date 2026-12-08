// Utilidades generales. Todo el contenido externo se inserta como texto, nunca como HTML.

/** Crea un elemento. attrs: class, text, on<Evento>, dataset, y cualquier atributo. */
export function h(tag, attrs = {}, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const hijo of hijos.flat()) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    el.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
  }
  return el;
}

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

/** Fecha local de hoy en formato AAAA-MM-DD. */
export function hoyISO(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function sumarDias(iso, dias) {
  const [a, m, d] = iso.split('-').map(Number);
  const f = new Date(a, m - 1, d);
  f.setDate(f.getDate() + dias);
  return hoyISO(f);
}

/** Días transcurridos desde una fecha AAAA-MM-DD hasta hoy (negativo si es futura). */
export function diasDesde(iso) {
  if (!iso) return Infinity;
  const [a, m, d] = iso.split('-').map(Number);
  const f = new Date(a, m - 1, d);
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  return Math.round((hoy - f) / 86400000);
}

export function fmtFecha(iso) {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

/** Texto relativo para una fecha-hora ISO completa. */
export function haceCuanto(isoDT) {
  if (!isoDT) return 'nunca';
  const min = Math.floor((Date.now() - new Date(isoDT).getTime()) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const horas = Math.floor(min / 60);
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  return dias === 1 ? 'hace 1 día' : `hace ${dias} días`;
}

/** Minúsculas y sin acentos, para comparar y buscar. */
export function normalizar(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().trim();
}

/** Minúsculas, sin acentos, con guiones: «Recursos Humanos» → «recursos-humanos». */
export function slugify(s) {
  return normalizar(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** Solo acepta direcciones http y https. */
export function esURLValida(s) {
  if (!s) return false;
  try {
    const u = new URL(String(s).trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Primera URL dentro de un texto (Android suele poner el enlace en «text»). */
export function extraerURL(texto) {
  const m = String(texto || '').match(/https?:\/\/[^\s<>"']+/i);
  if (!m) return '';
  const url = m[0].replace(/[).,;:!?»”]+$/, '');
  return esURLValida(url) ? url : '';
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

let toastTimer;
export function toast(msg, ms = 2600) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

export function descargar(nombre, contenido, mime) {
  const blob = new Blob([contenido], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: nombre });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Enlace seguro: si la URL no es válida devuelve un texto sin enlace. */
export function enlace(url, texto, clase = 'btn small') {
  if (!esURLValida(url)) return null;
  return h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: clase, text: texto });
}

export function llenarSelect(sel, opciones, valor) {
  sel.replaceChildren();
  for (const o of opciones) {
    if (o.grupo) {
      const g = h('optgroup', { label: o.grupo });
      for (const x of o.opciones) g.append(h('option', { value: x.value, text: x.text }));
      sel.append(g);
    } else {
      sel.append(h('option', { value: o.value, text: o.text }));
    }
  }
  if (valor !== undefined) sel.value = valor;
}
