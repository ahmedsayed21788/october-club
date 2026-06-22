/* eslint-disable no-restricted-globals, no-undef */

// نادي 6 أكتوبر — Service Worker
const CACHE_NAME = "oct6-karate-v1";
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

// Fetch: Network First — لو الانترنت موجود يجيب من السيرفر، لو لأ يجيب من الكاش
self.addEventListener("fetch", (event) => {
  // Firebase requests دايماً من الشبكة
  if (event.request.url.includes("firestore.googleapis.com") ||
      event.request.url.includes("firebase")) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // حفظ نسخة في الكاش
        if (response.ok && event.request.method === "GET") {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => {
        // لو الشبكة مش موجودة، ابحث في الكاش
        return caches.match(event.request).then((cached) => {
          if (cached) return cached;
          // Fallback للصفحة الرئيسية
          return caches.match("/index.html");
        });
      })
  );
});