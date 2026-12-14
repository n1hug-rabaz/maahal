/* Service Worker: התראות דחיפה וטיפול בבקשות (נדרש כדי שהאפליקציה תתקין). */

const OFFLINE_HTML = `<!doctype html><html lang="he" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>אין חיבור</title></head>
<body style="margin:0;background:#F8FAFC;font-family:system-ui,sans-serif;display:flex;
align-items:center;justify-content:center;min-height:100vh;text-align:center;color:#1E293B">
<div><img src="/icons/icon-192.png" alt="" style="width:96px;height:96px;margin-bottom:16px">
<h1 style="font-size:20px;margin:0 0 8px">אין חיבור לאינטרנט</h1>
<p style="color:#64748B;font-size:14px;margin:0">נסה שוב כשהחיבור יחזור</p></div></body></html>`

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

// טיפול בבקשות — נדרש כדי שהדפדפן יציע להתקין את האפליקציה.
// לא שומרים תוכן במטמון, כדי שלעולם לא יוצגו נתונים ישנים.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  event.respondWith(
    fetch(event.request).catch(() =>
      event.request.mode === 'navigate'
        ? new Response(OFFLINE_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
        : Response.error(),
    ),
  )
})

self.addEventListener('push', (event) => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { title: 'התראה חדשה', body: event.data ? event.data.text() : '' }
  }

  const title = payload.title || 'התראה חדשה'
  const options = {
    body: payload.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: payload.id || undefined,
    data: { url: '/notifications' },
    dir: 'rtl',
    lang: 'he',
  }

  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/notifications'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) {
          client.navigate(url)
          return client.focus()
        }
      }
      return self.clients.openWindow(url)
    }),
  )
})
