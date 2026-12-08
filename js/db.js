// js/db.js - Estructura de IndexedDB con idb (v3 con soporte para cola offline y perfiles)
const DB_NAME = 'devconnect-db';
const DB_VERSION = 3; // Versión 3 con soporte para cola offline y almacén 'perfiles'
const STORE_NAME = 'posts';
const SYNC_STORE_NAME = 'sync-posts';
const PROFILE_STORE = 'perfiles';

// Inicialización de la Base de Datos
const dbPromise = idb.openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(SYNC_STORE_NAME)) {
            db.createObjectStore(SYNC_STORE_NAME, { keyPath: 'id' });
            console.log('[IndexedDB] Almacén de sincronización "sync-posts" creado.');
        }
        if (!db.objectStoreNames.contains(PROFILE_STORE)) {
            db.createObjectStore(PROFILE_STORE, { keyPath: 'id' });
            console.log('[IndexedDB] Almacén de perfiles "perfiles" creado.');
        }
    }
});

// OPERACIONES SOBRE EL FEED LOCAL ('posts')
async function guardarPost(post) {
    const db = await dbPromise;
    const tx = db.transaction(STORE_NAME, 'readwrite');
    await tx.objectStore(STORE_NAME).put(post);
    await tx.done;
    console.log('[DB] Post guardado en IndexedDB:', post.id);
}

async function obtenerPosts() {
    const db = await dbPromise;
    return await db.getAll(STORE_NAME);
}

async function eliminarPost(id) {
    const db = await dbPromise;
    const tx = db.transaction(STORE_NAME, 'readwrite');
    await tx.objectStore(STORE_NAME).delete(id);
    await tx.done;
    console.log('[DB] Post eliminado de IndexedDB:', id);
}

async function limpiarPostsLocales() {
    const db = await dbPromise;
    const tx = db.transaction(STORE_NAME, 'readwrite');
    await tx.objectStore(STORE_NAME).clear();
    await tx.done;
    console.log('[DB] Almacén local "posts" limpiado.');
}

// OPERACIONES SOBRE LA COLA DE SINCRONIZACIÓN ('sync-posts')
async function guardarEnColaSync(post) {
    const db = await dbPromise;
    const tx = db.transaction(SYNC_STORE_NAME, 'readwrite');
    await tx.objectStore(SYNC_STORE_NAME).put(post);
    await tx.done;
    console.log('[DB] Post encolado en sync-posts:', post.id);
}

async function obtenerColaSync() {
    const db = await dbPromise;
    return await db.getAll(SYNC_STORE_NAME);
}

async function eliminarDeColaSync(id) {
    const db = await dbPromise;
    const tx = db.transaction(SYNC_STORE_NAME, 'readwrite');
    await tx.objectStore(SYNC_STORE_NAME).delete(id);
    await tx.done;
    console.log('[DB] Post retirado de sync-posts:', id);
}

// OPERACIONES SOBRE EL PERFIL LOCAL ('perfiles')
async function guardarPerfilLocal(datosPerfil) {
    const db = await dbPromise;
    const tx = db.transaction(PROFILE_STORE, 'readwrite');
    await tx.objectStore(PROFILE_STORE).put(datosPerfil);
    await tx.done;
    console.log('[DB] Perfil guardado localmente en "perfiles":', datosPerfil.id);
}

async function obtenerPerfilLocal() {
    const db = await dbPromise;
    return await db.get(PROFILE_STORE, 'usuario_activo');
}