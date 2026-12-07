// sw.js - Service Worker Completo con Precaché e Intercepción Fetch

const CACHE_NAME = 'devconnect-shell-v2';
const STATIC_ASSETS = [
    './',
    './index.html',
    './css/style.css',
    './js/db.js',
    './js/app.js',
    './manifest.json',
    './images/icon-192x192.jpg',
    'https://cdn.jsdelivr.net/npm/idb@7/build/umd.js'
];

// FASE DE INSTALACIÓN (Precaché del App Shell)
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(STATIC_ASSETS))
            .then(() => self.skipWaiting())
    );
});

// FASE DE ACTIVACIÓN (Limpieza de cachés viejas y toma de control)
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

// FASE FETCH: Estrategia Cache First (Caché primero con respaldo en Red)
self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET') return;

    event.respondWith(
        caches.match(event.request)
            .then(responseInCache => {
                if (responseInCache) {
                    console.log('SW: Sirviendo desde Caché ->', event.request.url);
                    return responseInCache;
                }

                console.log('SW: No está en caché. Buscando en Red ->', event.request.url);
                return fetch(event.request).catch(() => caches.match('./index.html'));
            })
    );
});