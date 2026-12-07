const feedEl = document.getElementById('feed');

function renderPosts(posts) {
  if (!posts || !posts.length) {
    feedEl.innerHTML = '<p class="text-gray-500 text-center mt-8">No hay publicaciones guardadas aún.</p>';
    return;
  }

  feedEl.innerHTML = posts
    .map((post) => {
      const autor = post.autor || post.titulo || 'Publicación';
      const inicial = post.inicial || autor.charAt(0).toUpperCase();
      const colorAvatar = post.colorAvatar || 'bg-blue-600';
      const tiempo = post.tiempo || 'Guardado local';
      const texto = post.contenido || post.mensaje || post.texto || '';

      return `
        <article class="bg-white p-4 rounded-xl shadow-sm border border-gray-100 mb-3">
          <div class="flex items-center gap-3 mb-2">
            <div class="w-9 h-9 rounded-full ${colorAvatar} text-white flex items-center justify-center font-bold text-sm">
              ${inicial}
            </div>
            <div>
              <h2 class="font-bold text-gray-800 text-sm leading-tight">${autor}</h2>
              <span class="text-xs text-gray-400">${tiempo}</span>
            </div>
          </div>
          <p class="text-gray-700 text-sm">${texto}</p>
        </article>
      `;
    })
    .join('');
}

async function cargarFeedLocal() {
  try {
    const posts = await obtenerDeIndexedDB('posts');
    renderPosts(posts);
  } catch (error) {
    console.error('Error al cargar los posts desde IndexedDB:', error);
    feedEl.innerHTML = '<p class="text-red-500 text-center mt-8">Error al leer IndexedDB.</p>';
  }
}

document.addEventListener('DOMContentLoaded', cargarFeedLocal);