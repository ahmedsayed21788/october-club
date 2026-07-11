/* eslint-disable no-restricted-globals, no-undef */

// نادي 6 أكتوبر — Service Worker
// مهم جداً: لازم تغيّر رقم النسخة دي (v3, v4, v5...) في كل مرة تعمل فيها ديبلوي
// عشان تجبر كل الأجهزة تاخد نسخة جديدة وتمسح الكاش القديم فوراً
const CACHE_NAME = "oct6-karate-v3";
const STATIC_ASSETS = [
  "/logo192.png",
  "/logo512.png",
  "/manifest.json"
];

// تثبيت: حفظ الملفات الثابتة بس (بدون index.html أو bundle.js)
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch(() => {});
    })
  );
  self.skipWaiting(); // يفعّل النسخة الجديدة فوراً من غير ما ينتظر إغلاق كل التابات
});

// تنشيط: حذف كل الكاش القديم من أي نسخة سابقة
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim(); // ياخد تحكم في كل الصفحات المفتوحة فوراً
});

// Fetch:
// - صفحات الـ HTML (navigation) و ملفات الجافاسكريبت: دايماً من النت مباشرة (Network Only)، بدون أي كاش خالص
// - باقي الملفات الثابتة (صور، أيقونات): Network First مع fallback للكاش لو الاتصال ضعيف
self.addEventListener("fetch", (event) => {
  const req = event.request;

  // تجاهل Firebase تماماً
  if (req.url.includes("firestore.googleapis.com") || req.url.includes("firebase")) {
    return;
  }

  // أي طلب صفحة (navigation) أو ملف جافاسكريبت: من النت مباشرة، من غير كاش خالص
  // ده اللي بيضمن إن أي تحديث تعمله يوصل فوراً لكل الأجهزة
  if (req.mode === "navigate" || req.destination === "script" || req.url.endsWith(".html")) {
    event.respondWith(
      fetch(req).catch(() => caches.match(req).then((c) => c || caches.match("/logo192.png")))
    );
    return;
  }

  // باقي الملفات (صور، أيقونات، إلخ): Network First مع كاش احتياطي
  event.respondWith(
    fetch(req)
      .then((response) => {
        if (response.ok && req.method === "GET") {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return response;
      })
      .catch(() => caches.match(req))
  );
});

// ── Push Notifications ──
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

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === url && "focus" in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});