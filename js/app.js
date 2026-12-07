// js/app.js - Integración de App Shell + IndexedDB + Cloud Firestore + Background Sync
const coleccionPosts = dbFirestore.collection('posts');

document.addEventListener('DOMContentLoaded', () => {
    const modal = document.getElementById('modal-post');
    const btnAbrirModal = document.getElementById('btn-nuevo-post');
    const btnCerrarModal = document.getElementById('btn-cerrar-modal');
    const formulario = document.getElementById('form-firestore-test');
    const btnSync = document.getElementById('btn-sync');

    // 0. Registrar Service Worker
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js')
            .then(reg => console.log('[SW] Service Worker registrado:', reg.scope))
            .catch(err => console.error('[SW] Error al registrar:', err));
    }

    // Control del modal flotante (FAB)
    btnAbrirModal?.addEventListener('click', () => {
        modal?.classList.remove('hidden');
        document.getElementById('input-autor')?.focus();
    });

    btnCerrarModal?.addEventListener('click', () => {
        modal?.classList.add('hidden');
    });

    // 1. Arranque instantáneo desde IndexedDB
    cargarDesdeIndexedDB();

    // 2. Escucha en tiempo real con Cloud Firestore (onSnapshot)
    activarEscuchaEnTiempoReal();

    // 3. Guardar publicación (Local en IndexedDB + Remoto en Firestore / Cola Sync)
    formulario?.addEventListener('submit', async (e) => {
        e.preventDefault();

        const autor = document.getElementById('input-autor').value.trim();
        const mensaje = document.getElementById('input-mensaje').value.trim();
        if (!autor || !mensaje) return;

        const postId = Date.now().toString();
        const nuevoPost = {
            id: postId,
            autor: autor,
            contenido: mensaje,
            mensaje: mensaje,
            fecha: new Date().toLocaleTimeString(),
            timestamp: Date.now()
        };

        // Guardado local inmediato para respuesta instantánea
        await guardarPost(nuevoPost);
        await cargarDesdeIndexedDB();

        formulario.reset();
        modal?.classList.add('hidden');

        // Intentar enviar directamente a Cloud Firestore si hay conexión
        if (navigator.onLine) {
            try {
                await coleccionPosts.doc(postId).set(nuevoPost);
                console.log('[Firestore] Documento guardado en colección "posts":', postId);
                return;
            } catch (error) {
                console.warn('[Firestore] No se pudo enviar directo, pasando a cola offline:', error);
            }
        }

        // Si está offline o falló el envío, guardar en 'sync-posts' y registrar Background Sync
        await guardarEnColaSync(nuevoPost);
        if ('serviceWorker' in navigator && 'SyncManager' in window) {
            try {
                const registration = await navigator.serviceWorker.ready;
                await registration.sync.register('sync-nuevos-posts');
                console.log('[Sync] Tarea "sync-nuevos-posts" registrada.');
            } catch (syncError) {
                console.warn('[Sync] Error al registrar sincronización en segundo plano:', syncError);
            }
        }
    });

    // 4. Botón manual de sincronización en el Header
    btnSync?.addEventListener('click', async () => {
        await sincronizarColaPendiente();
        await cargarDesdeIndexedDB();
    });
});

// Lee inmediatamente desde IndexedDB para evitar pantalla en blanco
async function cargarDesdeIndexedDB() {
    const posts = await obtenerPosts();
    posts.sort((a, b) => (b.timestamp || Number(b.id) || 0) - (a.timestamp || Number(a.id) || 0));
    renderizarFeed(posts);
}

// Escucha cambios en tiempo real desde Cloud Firestore y actualiza IndexedDB + UI
function activarEscuchaEnTiempoReal() {
    coleccionPosts.onSnapshot(async (snapshot) => {
        const postsNube = [];

        for (const doc of snapshot.docs) {
            const data = doc.data();
            const postNormalizado = {
                id: data.id || doc.id,
                autor: data.autor || 'Anónimo',
                contenido: data.contenido || data.mensaje || '',
                fecha: data.fecha || '',
                timestamp: data.timestamp || Number(data.id) || Date.now()
            };
            postsNube.push(postNormalizado);
            await guardarPost(postNormalizado);
        }

        if (postsNube.length > 0) {
            postsNube.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
            renderizarFeed(postsNube);
        }
    }, (error) => {
        console.warn('[Firestore] Listener en pausa o sin red:', error.message);
    });
}

// Sube los registros acumulados en 'sync-posts' hacia Firestore cuando haya red
async function sincronizarColaPendiente() {
    if (!navigator.onLine) {
        console.log('[Sync] Sin conexión activa para sincronizar cola.');
        return;
    }

    const pendientes = await obtenerColaSync();
    for (const post of pendientes) {
        try {
            await coleccionPosts.doc(post.id).set(post);
            await eliminarDeColaSync(post.id);
            console.log('[Firestore] Post sincronizado desde cola:', post.id);
        } catch (error) {
            console.error('[Firestore] Error al subir post pendiente:', post.id, error);
        }
    }
}

// Pinta las publicaciones en el contenedor #feed
function renderizarFeed(posts) {
    const feedContainer = document.getElementById('feed');
    if (!feedContainer) return;

    if (!posts || posts.length === 0) {
        feedContainer.innerHTML = '<p class="text-center text-gray-500 py-8">No hay publicaciones aún. ¡Crea la primera!</p>';
        return;
    }

    feedContainer.innerHTML = posts.map(post => `
        <article class="bg-white p-4 rounded-xl shadow mb-4 border border-gray-100 flex justify-between items-start">
            <div>
                <div class="flex items-center mb-1">
                    <span class="font-bold text-gray-800 text-sm mr-2">${post.autor}</span>
                    <span class="text-xs text-gray-400">${post.fecha || ''}</span>
                </div>
                <p class="text-gray-700 text-sm">${post.contenido || post.mensaje || ''}</p>
            </div>
            <button onclick="borrarPostHandler('${post.id}')" class="text-red-500 hover:text-red-700 text-xs p-1" title="Eliminar local">
                <i class="fa-solid fa-trash"></i>
            </button>
        </article>
    `).join('');
}

// Handler global para eliminar un registro local
async function borrarPostHandler(id) {
    await eliminarPost(id);
    await cargarDesdeIndexedDB();
}