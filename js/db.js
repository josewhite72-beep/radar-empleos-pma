// Acceso a IndexedDB. Todos los datos viven en el teléfono.

const NOMBRE = 'radar-empleo';
const VERSION = 1;
export const STORES = ['vacantes', 'empresas', 'envios', 'ronda', 'catalogos'];

let dbPromesa;

function abrir() {
  if (dbPromesa) return dbPromesa;
  dbPromesa = new Promise((resolver, rechazar) => {
    const req = indexedDB.open(NOMBRE, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('vacantes')) db.createObjectStore('vacantes', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('empresas')) db.createObjectStore('empresas', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('envios')) {
        const s = db.createObjectStore('envios', { keyPath: 'id' });
        s.createIndex('vacanteId', 'vacanteId');
      }
      if (!db.objectStoreNames.contains('ronda')) db.createObjectStore('ronda', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('catalogos')) db.createObjectStore('catalogos', { keyPath: 'nombre' });
    };
    req.onsuccess = () => resolver(req.result);
    req.onerror = () => rechazar(req.error);
  });
  return dbPromesa;
}

function tx(store, modo, fn) {
  return abrir().then((db) => new Promise((resolver, rechazar) => {
    const t = db.transaction(store, modo);
    const s = t.objectStore(store);
    let resultado;
    const r = fn(s);
    if (r) r.onsuccess = () => { resultado = r.result; };
    t.oncomplete = () => resolver(resultado);
    t.onerror = () => rechazar(t.error);
    t.onabort = () => rechazar(t.error);
  }));
}

export const getAll = (store) => tx(store, 'readonly', (s) => s.getAll());
export const get = (store, key) => tx(store, 'readonly', (s) => s.get(key));
export const put = (store, obj) => tx(store, 'readwrite', (s) => s.put(obj));
export const del = (store, key) => tx(store, 'readwrite', (s) => s.delete(key));
export const clear = (store) => tx(store, 'readwrite', (s) => s.clear());

export function bulkPut(store, lista) {
  return tx(store, 'readwrite', (s) => {
    for (const obj of lista) s.put(obj);
  });
}
