// Network first, so updates arrive; the saved copy is only used when offline.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open('belt').then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request)));
});
