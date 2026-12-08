// js/app.js - Integración de App Shell + IndexedDB + Cloud Firestore + Background Sync + Entregable 13
const coleccionPosts = typeof dbFirestore !== 'undefined' ? dbFirestore.collection('posts') : null;
let postsCache = [];

document.addEventListener('DOMContentLoaded', () => {
    const modal = document.getElementById('modal-post');
    const btnAbrirModal = document.getElementById('btn-nuevo-post');
    const btnCerrarModal = document.getElementById('btn-cerrar-modal');
    const formulario = document.getElementById('form-firestore-test');

    // 1. Registrar Service Worker
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js')
            .then(reg => console.log('[SW] Service Worker registrado:', reg.scope))
            .catch(err => console.error('[SW] Error al registrar:', err));
    }

    // 2. Control del modal flotante (FAB)
    btnAbrirModal?.addEventListener('click', () => {
        modal?.classList.remove('hidden');
        document.getElementById('input-autor')?.focus();
    });

    btnCerrarModal?.addEventListener('click', () => {
        modal?.classList.add('hidden');
    });

    modal?.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.add('hidden');
    });

    // 3. Arranque instantáneo desde IndexedDB
    cargarDesdeIndexedDB();

    // 4. Escucha en tiempo real con Cloud Firestore (onSnapshot)
    activarEscuchaEnTiempoReal();

    // 5. Envío Offline-First con Promise.race (3s) y Background Sync
    formulario?.addEventListener('submit', async (e) => {
        e.preventDefault();

        const autorInput = document.getElementById('input-autor');
        const mensajeInput = document.getElementById('input-mensaje');
        const btnGuardar = document.getElementById('btn-guardar-firestore');

        const autor = autorInput?.value.trim() || '';
        const mensaje = mensajeInput?.value.trim() || '';
        if (!autor || !mensaje) return;

        if (btnGuardar) {
            btnGuardar.disabled = true;
            btnGuardar.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i> Publicando...';
        }

        const ahora = new Date();
        const postId = 'local-' + Date.now();

        const postLocal = {
            id: postId,
            autor: autor,
            contenido: mensaje,
            mensaje: mensaje,
            tiempo: ahora.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            fecha: ahora.toLocaleTimeString(),
            timestamp: ahora.getTime(),
            pendienteSync: true
        };

        const postParaCola = {
            id: postId,
            autor: autor,
            contenido: mensaje,
            fecha: ahora.toISOString()
        };

        try {
            await guardarPost(postLocal);
            await guardarEnColaSync(postParaCola);
            await cargarDesdeIndexedDB();

            if (mensajeInput) mensajeInput.value = '';
            modal?.classList.add('hidden');

            if (navigator.onLine && coleccionPosts) {
                const envioFirestore = coleccionPosts.add({
                    autor: autor,
                    contenido: mensaje,
                    fecha: firebase.firestore.FieldValue.serverTimestamp()
                });

                const timeoutRed = new Promise((_, reject) =>
                    setTimeout(() => reject(new Error('Timeout de red: sin acceso real a internet')), 3000)
                );

                await Promise.race([envioFirestore, timeoutRed]);

                await eliminarPost(postId);
                await eliminarDeColaSync(postId);
                console.log('[App] Publicado online con éxito.');
            } else {
                throw new Error('Navegador en modo offline');
            }
        } catch (error) {
            console.warn('[App] Sin conexión real o timeout. Queda en cola sync-posts:', error.message);

            if ('serviceWorker' in navigator && 'SyncManager' in window) {
                try {
                    const swReg = await navigator.serviceWorker.ready;
                    await swReg.sync.register('sync-firebase-posts');
                    console.log('[App] Background Sync registrado: sync-firebase-posts');
                } catch (syncError) {
                    console.warn('[App] Error al registrar Background Sync:', syncError.message);
                }
            }
        } finally {
            if (btnGuardar) {
                btnGuardar.disabled = false;
                btnGuardar.innerHTML = '<i class="fa-solid fa-paper-plane mr-2"></i> Publicar Mensaje';
            }
        }
    });

    // 6. Inicialización de módulos interactivos del Entregable 13
    inicializarBotonRecargar();
    inicializarBuscador();
    inicializarPerfil();
});

// =========================================================================
// MÓDULO 1: LÓGICA DEL BOTÓN RECARGAR / SINCRONIZAR
// =========================================================================
function inicializarBotonRecargar() {
    const btnRecargar = document.getElementById('btn-recargar');
    const iconoRecargar = document.getElementById('icono-recargar');

    if (!btnRecargar) return;

    btnRecargar.addEventListener('click', async () => {
        iconoRecargar?.classList.add('fa-spin');
        btnRecargar.disabled = true;

        try {
            if ('serviceWorker' in navigator && 'SyncManager' in window) {
                try {
                    const swReg = await navigator.serviceWorker.ready;
                    await swReg.sync.register('sync-firebase-posts');
                    console.log('[Recargar] Background Sync solicitado: sync-firebase-posts');
                } catch (syncError) {
                    console.warn('[Recargar] Background Sync no disponible o rechazado:', syncError.message);
                }
            }

            if (navigator.onLine && coleccionPosts) {
                const pendientes = await obtenerColaSync();
                for (const post of pendientes) {
                    await coleccionPosts.add({
                        autor: post.autor || 'Desarrollador PWA',
                        contenido: post.contenido || post.mensaje || '',
                        fecha: post.fecha ? new Date(post.fecha) : firebase.firestore.FieldValue.serverTimestamp()
                    });
                    await eliminarDeColaSync(post.id);
                    await eliminarPost(post.id);
                    console.log('[Recargar] Post sincronizado:', post.id);
                }
            }

            await cargarDesdeIndexedDB();
        } catch (error) {
            console.error('[Recargar] Error al recargar y sincronizar:', error);
        } finally {
            setTimeout(() => {
                iconoRecargar?.classList.remove('fa-spin');
                btnRecargar.disabled = false;
            }, 500);
        }
    });
}

// =========================================================================
// MÓDULO 2: LÓGICA DE BÚSQUEDA Y FILTRADO EN EL CLIENTE
// =========================================================================
function inicializarBuscador() {
    const navBuscar = document.getElementById('nav-buscar');
    const barraBusqueda = document.getElementById('barra-busqueda');
    const inputBusqueda = document.getElementById('input-busqueda');
    const btnLimpiar = document.getElementById('btn-limpiar-busqueda');

    if (!navBuscar || !barraBusqueda || !inputBusqueda) {
        console.warn('[Buscador] No se encontraron elementos del buscador en el DOM.');
        return;
    }

    navBuscar.addEventListener('click', async () => {
        barraBusqueda.classList.toggle('hidden');

        if (!barraBusqueda.classList.contains('hidden')) {
            inputBusqueda.focus();
        } else {
            inputBusqueda.value = '';
            btnLimpiar?.classList.add('hidden');
            if (postsCache.length > 0) {
                renderizarFeed(postsCache);
            } else {
                await cargarDesdeIndexedDB();
            }
        }
    });

    inputBusqueda.addEventListener('input', (e) => {
        const termino = e.target.value.toLowerCase().trim();
        btnLimpiar?.classList.toggle('hidden', termino.length === 0);

        if (!termino) {
            renderizarFeed(postsCache);
            return;
        }

        const filtrados = postsCache.filter(post => {
            const autor = (post.autor || '').toLowerCase();
            const contenido = (post.contenido || post.mensaje || '').toLowerCase();
            return autor.includes(termino) || contenido.includes(termino);
        });

        renderizarFeed(filtrados);
    });

    btnLimpiar?.addEventListener('click', () => {
        inputBusqueda.value = '';
        btnLimpiar.classList.add('hidden');
        inputBusqueda.focus();
        renderizarFeed(postsCache);
    });
}

// =========================================================================
// MÓDULO 3: LÓGICA DEL PERFIL CON PERSISTENCIA DUAL (LOCAL + FIRESTORE)
// =========================================================================
function inicializarPerfil() {
    const navPerfil = document.getElementById('nav-perfil');
    const modalPerfil = document.getElementById('modal-perfil');
    const btnCerrarPerfil = document.getElementById('btn-cerrar-perfil');
    const formPerfil = document.getElementById('form-perfil');
    const inputNombre = document.getElementById('perfil-nombre');
    const inputRol = document.getElementById('perfil-rol');
    const inputBio = document.getElementById('perfil-bio');
    const avatar = document.getElementById('avatar-perfil');
    const inputAutorModalPost = document.getElementById('input-autor');

    if (!navPerfil || !modalPerfil || !formPerfil) return;

    function actualizarAvatarVisual(nombre) {
        if (avatar && nombre) {
            avatar.textContent = nombre.trim().charAt(0).toUpperCase();
        }
    }

    // Autocompleta el autor guardado si está disponible en IndexedDB
    if (typeof obtenerPerfilLocal === 'function') {
        obtenerPerfilLocal().then(perfilGuardado => {
            if (perfilGuardado?.nombre && inputAutorModalPost && !inputAutorModalPost.value) {
                inputAutorModalPost.value = perfilGuardado.nombre;
            }
        }).catch(() => {});
    }

    navPerfil.addEventListener('click', async () => {
        modalPerfil.classList.remove('hidden');

        if (typeof obtenerPerfilLocal === 'function') {
            const perfilGuardado = await obtenerPerfilLocal();
            if (perfilGuardado) {
                if (inputNombre) inputNombre.value = perfilGuardado.nombre || '';
                if (inputRol) inputRol.value = perfilGuardado.rol || '';
                if (inputBio) inputBio.value = perfilGuardado.bio || '';
                actualizarAvatarVisual(perfilGuardado.nombre);
            }
        }
    });

    btnCerrarPerfil?.addEventListener('click', () => modalPerfil.classList.add('hidden'));

    modalPerfil.addEventListener('click', (e) => {
        if (e.target === modalPerfil) modalPerfil.classList.add('hidden');
    });

    formPerfil.addEventListener('submit', async (e) => {
        e.preventDefault();

        const nombre = inputNombre?.value.trim() || '';
        const rol = inputRol?.value.trim() || '';
        const bio = inputBio?.value.trim() || '';
        if (!nombre) return;

        const datosPerfil = {
            id: 'usuario_activo',
            nombre,
            rol,
            bio,
            actualizado: new Date().toISOString()
        };

        if (typeof guardarPerfilLocal === 'function') {
            await guardarPerfilLocal(datosPerfil);
        }
        actualizarAvatarVisual(nombre);

        if (inputAutorModalPost) {
            inputAutorModalPost.value = nombre;
        }

        if (navigator.onLine && typeof dbFirestore !== 'undefined') {
            try {
                await dbFirestore.collection('perfiles').doc('usuario_activo').set({
                    nombre,
                    rol,
                    bio,
                    fechaActualizacion: firebase.firestore.FieldValue.serverTimestamp()
                }, { merge: true });
                console.log('[Firestore] Perfil sincronizado exitosamente en la nube.');
            } catch (err) {
                console.warn('[Firestore] Error al sincronizar perfil en la nube:', err);
            }
        } else {
            console.log('[App] Guardado solo en local (modo offline).');
        }

        modalPerfil.classList.add('hidden');
        alert('¡Perfil actualizado con éxito!');
    });
}

// Lee los posts locales y los pinta de inmediato
async function cargarDesdeIndexedDB() {
    try {
        const postsLocales = await obtenerPosts();
        postsLocales.sort((a, b) => (b.timestamp || Number(b.id) || 0) - (a.timestamp || Number(a.id) || 0));
        postsCache = postsLocales;
        renderizarFeed(postsCache);
    } catch (error) {
        console.error('[IndexedDB] Error al leer posts locales:', error);
    }
}

// Escucha cambios en tiempo real desde Cloud Firestore y conserva pendientes en cola
function activarEscuchaEnTiempoReal() {
    if (!coleccionPosts) return;

    coleccionPosts.orderBy('fecha', 'desc').onSnapshot(async (snapshot) => {
        if (snapshot.empty && !navigator.onLine) return;

        const postsNube = [];

        for (const doc of snapshot.docs) {
            const data = doc.data();
            let fechaTexto = data.fecha || 'Reciente';
            let timestampMs = data.timestamp || Date.now();

            if (data.fecha && typeof data.fecha.toDate === 'function') {
                const dateObj = data.fecha.toDate();
                fechaTexto = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                timestampMs = dateObj.getTime();
            }

            postsNube.push({
                id: doc.id,
                autor: data.autor || 'Anónimo',
                contenido: data.contenido || data.mensaje || '',
                tiempo: fechaTexto,
                fecha: fechaTexto,
                timestamp: timestampMs,
                pendienteSync: false
            });
        }

        const pendientes = await obtenerColaSync();
        const postsPendientesFormateados = pendientes.map(p => ({
            id: p.id,
            autor: p.autor,
            contenido: p.contenido,
            tiempo: new Date(p.fecha).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            fecha: new Date(p.fecha).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            timestamp: new Date(p.fecha).getTime(),
            pendienteSync: true
        }));

        const feedCompleto = [...postsPendientesFormateados, ...postsNube];
        feedCompleto.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

        if (typeof limpiarPostsLocales === 'function') {
            await limpiarPostsLocales();
        }
        for (const item of feedCompleto) {
            await guardarPost(item);
        }

        postsCache = feedCompleto;
        renderizarFeed(feedCompleto);
    }, (error) => {
        console.warn('[Firestore] Modo offline o error de lectura, usando IndexedDB:', error);
        cargarDesdeIndexedDB();
    });
}

// Pinta las publicaciones en el contenedor #feed
function renderizarFeed(posts) {
    const feedContainer = document.getElementById('feed');
    if (!feedContainer) return;

    if (!posts || posts.length === 0) {
        feedContainer.innerHTML = '<p class="text-center text-gray-500 py-8">No hay publicaciones aún. ¡Crea la primera!</p>';
        return;
    }

    feedContainer.innerHTML = posts.map(post => {
        const badgePendiente = post.pendienteSync
            ? '<span class="ml-2 text-[10px] bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-semibold">Pendiente de red</span>'
            : '';

        return `
            <article class="bg-white p-4 rounded-xl shadow mb-4 border border-gray-100 flex justify-between items-start">
                <div>
                    <div class="flex items-center mb-1">
                        <span class="font-bold text-gray-800 text-sm mr-2">${post.autor}</span>
                        <span class="text-xs text-gray-400">${post.tiempo || post.fecha || ''}</span>
                        ${badgePendiente}
                    </div>
                    <p class="text-gray-700 text-sm">${post.contenido || post.mensaje || ''}</p>
                </div>
                <button onclick="borrarPostHandler('${post.id}')" class="text-red-500 hover:text-red-700 text-xs p-1" title="Eliminar local">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </article>
        `;
    }).join('');
}

async function borrarPostHandler(id) {
    await eliminarPost(id);
    await cargarDesdeIndexedDB();
}