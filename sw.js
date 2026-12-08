// sw.js - Service Worker con Cache API resiliente y Background Sync hacia Firestore REST API

importScripts('https://cdn.jsdelivr.net/npm/idb@7/build/umd.js');

const CACHE_NAME = 'devconnect-shell-v5';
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

const FIREBASE_PROJECT_ID = 'devconnect-pwa-4597e';
const FIRESTORE_COLLECTION = 'posts';
const FIRESTORE_ENDPOINT = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${FIRESTORE_COLLECTION}`;

self.addEventListener('install', event => {
    console.log('[SW] Guardando recursos estáticos en la caché...');
    event.waitUntil(
        caches.open(CACHE_NAME).then(async cache => {
            for (const url of STATIC_ASSETS) {
                try {
                    const response = await fetch(url, { cache: 'no-cache' });
                    if (response.ok) {
                        await cache.put(url, response);
                    } else {
                        console.warn('[SW] No se pudo cachear (status ' + response.status + '):', url);
                    }
                } catch (err) {
                    console.warn('[SW] Omitido en precaché:', url, err.message);
                }
            }
            return self.skipWaiting();
        })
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

    if (event.request.mode === 'navigate') {
        event.respondWith(
            caches.match(event.request)
                .then(cached => cached || caches.match('/index.html'))
                .then(async cachedPage => {
                    if (cachedPage) return cachedPage;
                    try {
                        return await fetch(event.request);
                    } catch (e) {
                        return new Response('Sin conexión y sin caché disponible.', {
                            status: 503,
                            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
                        });
                    }
                })
        );
        return;
    }

    event.respondWith(
        caches.match(event.request).then(async cachedResponse => {
            if (cachedResponse) {
                return cachedResponse;
            }
            try {
                return await fetch(event.request);
            } catch (error) {
                return new Response('', {
                    status: 503,
                    statusText: 'Service Unavailable (Offline)'
                });
            }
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
                contenido: { stringValue: post.contenido || post.mensaje || '' },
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

        if (!respuesta.ok) {
            const errorDetalle = await respuesta.text();
            console.error('[SW-Sync] Error devuelto por Firestore REST API:', errorDetalle);
            throw new Error(`Fallo HTTP ${respuesta.status} al sincronizar con Firestore`);
        }

        const data = await respuesta.json();
        console.log('[SW-Sync] ¡Éxito! Documento creado en Firestore:', data.name);

        const txSync = db.transaction('sync-posts', 'readwrite');
        await txSync.objectStore('sync-posts').delete(post.id);
        await txSync.done;

        const txPosts = db.transaction('posts', 'readwrite');
        await txPosts.objectStore('posts').delete(post.id);
        await txPosts.done;

        console.log(`[SW-Sync] Publicación ${post.id} retirada de IndexedDB.`);
    }

    console.log('[SW-Sync] Cola offline vaciada y sincronizada con éxito.');
}