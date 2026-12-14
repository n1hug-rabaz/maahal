'use client'

import { useEffect } from 'react'

/**
 * רושם את ה-Service Worker.
 *
 * זה מה שהופך את האתר לאפליקציה שאפשר להתקנה מהדפדפן, ומה שמאפשר לדפדפן
 * להציג עמוד "אין חיבור" מסודר. הרישום לדחיפה קורה בנפרד, רק אחרי שהמשתמש
 * אישר התראות.
 *
 * במכוון **לא** מרענן את העמוד כאן. רענון אוטומטי באמצע עבודה הוא מה שהעיף
 * משתמשים מהאפליקציה בכל פריסה. עדכון הגרסה מטופל ב-UpdateNotice: בשקט כשהאפליקציה
 * ברקע, ובהודעה שהמשתמש לוחץ עליה כשהוא מסתכל.
 */
export default function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // דפדפן שלא מאפשר — האפליקציה ממשיכה לעבוד כרגיל
    })
  }, [])

  return null
}
