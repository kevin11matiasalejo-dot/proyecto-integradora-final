document.addEventListener('DOMContentLoaded', () => {
    const formulario = document.getElementById('form-post');

    // 0. Registrar Service Worker para soporte Offline y Background Sync
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js')
            .then(reg => console.log('¡Éxito! Service Worker registrado correctamente.', reg))
            .catch(err => console.error('Error al registrar el Service Worker:', err));
    }

    // 1. Cargar y renderizar posts guardados en IndexedDB al abrir la app
    cargarYRenderizarPosts();

    // 2. Escuchar la creación de nuevos elementos y registrar Background Sync
    if (formulario) {
        formulario.addEventListener('submit', async (e) => {
            e.preventDefault();

            const contenido = document.getElementById('input-contenido').value;
            if (!contenido.trim()) return;

            const nuevoPost = {
                id: Date.now().toString(),
                autor: 'Estudiante PWA',
                contenido: contenido,
                fecha: new Date().toLocaleTimeString()
            };

            // Guardamos localmente en el feed para actualización visual inmediata
            await guardarPost(nuevoPost);
            await cargarYRenderizarPosts();
            formulario.reset();

            // Verificamos soporte de Background Sync y Service Worker
            if ('serviceWorker' in navigator && 'SyncManager' in window) {
                try {
                    const registration = await navigator.serviceWorker.ready;
                    await guardarPostSincronizacion(nuevoPost);
                    await registration.sync.register('sync-nuevos-posts');
                    console.log('[App] Tarea de Background Sync registrada con éxito.');
                } catch (error) {
                    console.warn('[App] Error al registrar Sync, intentando envío normal:', error);
                    enviarAlServidor(nuevoPost);
                }
            } else {
                enviarAlServidor(nuevoPost);
            }
        });
    }
});

async function enviarAlServidor(post) {
    // Simulación de envío a un endpoint backend o API REST externa
    console.log('[API] Enviando post al servidor en tiempo real:', post);
}

// Función para leer desde IndexedDB y pintar en la pantalla
async function cargarYRenderizarPosts() {
    const feedContainer = document.getElementById('feed');
    if (!feedContainer) return;

    const posts = await obtenerPosts();
    feedContainer.innerHTML = '';

    if (posts.length === 0) {
        feedContainer.innerHTML = '<p class="text-center text-gray-500 py-4">No hay publicaciones locales.</p>';
        return;
    }

    posts.forEach(post => {
        feedContainer.innerHTML += `
            <article class="bg-white p-4 rounded-lg shadow mb-4 flex justify-between items-start">
                <div>
                    <div class="flex items-center mb-1">
                        <span class="font-bold text-gray-800 text-sm mr-2">${post.autor}</span>
                        <span class="text-xs text-gray-400">${post.tiempo || post.fecha || ''}</span>
                    </div>
                    <p class="text-gray-700">${post.contenido}</p>
                </div>
                <button onclick="borrarPostHandler('${post.id}')" class="text-red-500 hover:text-red-700 text-xs p-1">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </article>
        `;
    });
}

// Handler global para eliminar un registro
async function borrarPostHandler(id) {
    await eliminarPost(id);
    await cargarYRenderizarPosts();
}