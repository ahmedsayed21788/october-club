/* eslint-disable no-restricted-globals, no-undef */

// نادي 6 أكتوبر — Service Worker
const CACHE_NAME = "oct6-karate-v2";
const STATIC_ASSETS = [
  "/",
  "/index.html",
  "/static/js/main.chunk.js",
  "/static/js/bundle.js",
  "/logo192.png",
  "/logo512.png",
  "/manifest.json"
];

// تثبيت: حفظ الملفات في الكاش
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch(() => {});
    })
  );
  self.skipWaiting();
});

// تنشيط: حذف الكاش القديم
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Fetch: Network First
self.addEventListener("fetch", (event) => {
  if (event.request.url.includes("firestore.googleapis.com") ||
      event.request.url.includes("firebase")) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok && event.request.method === "GET") {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => {
        return caches.match(event.request).then((cached) => {
          if (cached) return cached;
          return caches.match("/index.html");
        });
      })
  );
});

// ── Push Notifications ──
// لما يجي إشعار من السيرفر (مستقبلاً)
self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  const title = data.title || "نادي 6 أكتوبر";
  const options = {
    body: data.body || "",
    icon: "/logo192.png",
    badge: "/logo192.png",
    dir: "rtl",
    lang: "ar",
    data: { url: data.url || "/" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

// لما المستخدم يضغط على الإشعار
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      // لو التطبيق مفتوح خليه يتفوكس
      for (const client of clientList) {
        if (client.url === url && "focus" in client) return client.focus();
      }
      // لو مش مفتوح افتحه
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});