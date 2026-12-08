// sw.js - Service Worker con Cache API y Background Sync hacia Firestore REST API

importScripts('https://cdn.jsdelivr.net/npm/idb@7/build/umd.js');

const CACHE_NAME = 'devconnect-shell-v3';
const STATIC_ASSETS = [
    '/',
    '/index.html',
    '/css/style.css',
    '/js/app.js',
    '/js/db.js',
    '/js/firebase-config.js',
    '/manifest.json',
    '/images/icon-192x192.png',
    '/images/icon-512x512.png',
    'https://cdn.jsdelivr.net/npm/idb@7/build/umd.js'
];

// ID real de tu proyecto en Firebase
const FIREBASE_PROJECT_ID = 'devconnect-pwa-4597e';
const FIRESTORE_COLLECTION = 'posts';
const FIRESTORE_ENDPOINT = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${FIRESTORE_COLLECTION}`;

self.addEventListener('install', event => {
    console.log('[SW] Guardando recursos estáticos en la caché...');
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(STATIC_ASSETS))
            .then(() => self.skipWaiting())
            .catch(err => console.error('[SW] Falló precaché del App Shell:', err))
    );
});

self.addEventListener('activate', event => {
    console.log('[SW] Activado y listo.');
    event.waitUntil(
        caches.keys().then(keys => {
            return Promise.all(
                keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
            );
        }).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    if (
        event.request.method !== 'GET' ||
        event.request.url.includes('firestore.googleapis.com') ||
        event.request.url.includes('googleapis.com')
    ) {
        return;
    }

    event.respondWith(
        caches.match(event.request).then(cachedResponse => {
            return cachedResponse || fetch(event.request);
        })
    );
});

self.addEventListener('sync', event => {
    console.log('[SW-Sync] Evento de sincronización detectado:', event.tag);

    if (event.tag === 'sync-firebase-posts') {
        event.waitUntil(sincronizarPostsConFirestore());
    }
});

async function sincronizarPostsConFirestore() {
    try {
        const db = await idb.openDB('devconnect-db', 2);
        const postsPendientes = await db.getAll('sync-posts');

        if (postsPendientes.length === 0) {
            console.log('[SW-Sync] No hay publicaciones pendientes en la cola local.');
            return;
        }

        console.log(`[SW-Sync] Sincronizando ${postsPendientes.length} publicaciones pendientes...`);

        for (const post of postsPendientes) {
            const payloadFirestore = {
                fields: {
                    autor: { stringValue: post.autor || 'Desarrollador PWA' },
                    contenido: { stringValue: post.contenido },
                    fecha: { timestampValue: post.fecha || new Date().toISOString() }
                }
            };

            const respuesta = await fetch(FIRESTORE_ENDPOINT, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payloadFirestore)
            });

            if (respuesta.ok) {
                const data = await respuesta.json();
                console.log('[SW-Sync] ¡Éxito! Documento creado en Firestore:', data.name);

                const txSync = db.transaction('sync-posts', 'readwrite');
                await txSync.objectStore('sync-posts').delete(post.id);
                await txSync.done;

                const txPosts = db.transaction('posts', 'readwrite');
                await txPosts.objectStore('posts').delete(post.id);
                await txPosts.done;

                console.log(`[SW-Sync] Publicación ${post.id} retirada de la cola offline.`);
            } else {
                const errorDetalle = await respuesta.text();
                console.error('[SW-Sync] Error devuelto por Firestore REST API:', errorDetalle);
                throw new Error('Fallo al sincronizar con Firestore');
            }
        }

        console.log('[SW-Sync] Cola offline vaciada y sincronizada con éxito.');
    } catch (error) {
        console.error('[SW-Sync] Fallo en el proceso de sincronización:', error);
        throw error;
    }
}