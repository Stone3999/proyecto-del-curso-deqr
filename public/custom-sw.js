importScripts('./ngsw-worker.js');

const DB_NAME = 'posts-store';
const DB_VERSION = 2;
const RTDB_BASE_URL = 'https://uteq-test-aefde-default-rtdb.firebaseio.com';

function openPostsDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('posts')) {
        db.createObjectStore('posts', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('sync-posts')) {
        db.createObjectStore('sync-posts', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readPendingSyncPosts() {
  const db = await openPostsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sync-posts', 'readonly');
    const store = tx.objectStore('sync-posts');
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function deletePendingSyncPost(id) {
  const db = await openPostsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sync-posts', 'readwrite');
    const store = tx.objectStore('sync-posts');
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-new-posts') {
    event.waitUntil(
      (async () => {
        const pending = await readPendingSyncPosts();
        await Promise.all(
          pending.map(async (post) => {
            const postId = post.id.replace(/[.#$\/\[\]]/g, '_');
            const res = await fetch(`${RTDB_BASE_URL}/post/${encodeURIComponent(postId)}.json`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json'
              },
              body: JSON.stringify({
                id: post.id,
                title: post.title,
                location: post.location,
                image: post.image
              })
            });

            if (!res.ok) {
              throw new Error(`Background sync failed: ${res.status}`);
            }

            await deletePendingSyncPost(post.id);
          })
        );
      })()
    );
  }
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'UTEQGram',
    body: 'Tienes una nueva notificación en UTEQGram.',
    url: '/'
  };

  if (event.data) {
    try {
      const json = event.data.json();
      payload = {
        title: json.notification?.title || json.title || payload.title,
        body: json.notification?.body || json.body || payload.body,
        url: json.data?.url || json.fcmOptions?.link || '/'
      };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/icon-192x192.png',
      badge: '/icons/icon-144x144.png',
      data: { url: payload.url }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
