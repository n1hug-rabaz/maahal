'use client'

import { useEffect, useState } from 'react'
import { Download, Share, X } from 'lucide-react'
import { createPortal } from 'react-dom'

/**
 * כפתור התקנת האפליקציה בסרגל העליון.
 *
 * הכוונה: לדרבן התקנה — אבל לא להפריע. לכן:
 *  · הכפתור נעלם לגמרי כשהאפליקציה כבר מותקנת (standalone).
 *  · אנדרואיד/דסקטופ בכרום: לפנייה יש BeforeInstallPrompt — קוראים לו
 *    ישירות, וזה מה שמציג את דיאלוג ההתקנה של הדפדפן.
 *  · iPhone: אין API. מציגים הוראות מדויקות (שיתוף → הוסף למסך הבית),
 *    ואם הדפדפן אינו ספארי — מסבירים לפתוח בספארי קודם.
 *  · כשאין BeforeInstallPrompt (פיירפוקס/ספארי בדסקטופ): הוראות התקנה
 *    בהתאם לדפדפן.
 */

interface BIPEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    // iOS
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  )
}

function deviceKind(): 'ios' | 'android' | 'desktop' {
  const ua = navigator.userAgent
  if (/iPad|iPhone|iPod/.test(ua)) return 'ios'
  if (/Android/.test(ua)) return 'android'
  return 'desktop'
}

export default function InstallAppButton({
  variant = 'header',
}: {
  /** header — סרגל עליון כהה; landing — דף הנחיתה, לצד "אודות המגמה" */
  variant?: 'header' | 'landing'
} = {}) {
  const [ready, setReady] = useState(false)
  const [installed, setInstalled] = useState(false)
  const [prompt, setPrompt] = useState<BIPEvent | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    setInstalled(isStandalone())
    try { setDismissed(localStorage.getItem('maal.install.dismissed') === '1') } catch { /* מצב פרטי */ }
    setReady(true)

    const onBIP = (e: Event) => {
      e.preventDefault()
      setPrompt(e as BIPEvent)
    }
    const onInstalled = () => setInstalled(true)
    window.addEventListener('beforeinstallprompt', onBIP)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBIP)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  async function onClick() {
    if (prompt) {
      await prompt.prompt()
      const choice = await prompt.userChoice
      if (choice.outcome === 'accepted') setInstalled(true)
      setPrompt(null)
      return
    }
    setHelpOpen(true)
  }

  function hideForever() {
    try { localStorage.setItem('maal.install.dismissed', '1') } catch { /* מצב פרטי */ }
    setDismissed(true)
    setHelpOpen(false)
  }

  // הכפתור נעלם רק כשהותקן או כשהמשתמש ביקש במפורש 'אל תציג שוב'.
  // סגירה ב-X סוגרת את הפופ-אפ בלבד.
  if (!ready || installed || dismissed) return null

  const kind = deviceKind()
  const isIOS = kind === 'ios'

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        aria-label="הורדת האפליקציה"
        className={
          variant === 'landing'
            ? 'inline-flex items-center justify-center gap-2 px-8 py-3 min-h-[44px] border-2 border-yellow-600 text-yellow-500 hover:bg-yellow-600 hover:text-white font-bold text-sm tracking-wider rounded transition-all transform hover:scale-105 hover:shadow-xl'
            : 'inline-flex items-center justify-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-3 min-h-[44px] min-w-[44px] text-[12px] font-bold text-white transition-colors'
        }
      >
        <Download className="h-4 w-4" />
        {variant === 'landing'
          ? <span>הורדת האפליקציה</span>
          : <span className="hidden sm:inline">התקנת האפליקציה</span>}
      </button>

      {helpOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" onClick={() => setHelpOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="התקנת האפליקציה"
            className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl p-5 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between mb-3">
              <h2 className="text-base font-bold text-slate-900">התקנת האפליקציה</h2>
              <button type="button" onClick={() => setHelpOpen(false)} aria-label="סגירה" className="p-1 -m-1 text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 text-sm text-slate-700">
                <li>1. פתחו את האתר ב<b>ספארי</b> (באייפון אין התקנה מדפדפן אחר).</li>
                <li className="flex items-start gap-2">
                  <Share className="h-4 w-4 mt-0.5 text-slate-600 shrink-0" />
                  <span>2. הקישו על כפתור <b>שיתוף</b> בתחתית המסך.</span>
                </li>
                <li>3. גללו ובחרו <b>הוסף למסך הבית</b>.</li>
                <li>4. אשרו ב<b>הוסף</b> — והאפליקציה תופיע במסך הבית.</li>
              </ol>
            ) : kind === 'android' ? (
              <ol className="space-y-3 text-sm text-slate-700">
                <li>1. פתחו את התפריט (⋮) בדפדפן כרום.</li>
                <li>2. בחרו <b>התקנת אפליקציה</b> או <b>הוסף למסך הבית</b>.</li>
                <li>3. אשרו — והאפליקציה תופיע ברשימת האפליקציות.</li>
              </ol>
            ) : (
              <ol className="space-y-3 text-sm text-slate-700">
                <li>1. בכרום או אדג׳ — סמל ההתקנה בסרגל הכתובת, או תפריט ← <b>התקן אפליקציה</b>.</li>
                <li>2. אם הדפדפן אינו תומך — פתחו בכרום או באדג׳.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="mt-5 w-full rounded-xl bg-slate-900 text-white py-3 text-sm font-semibold min-h-[48px]"
            >
              הבנתי
            </button>
            <button
              type="button"
              onClick={hideForever}
              className="mt-2 w-full rounded-xl border border-slate-300 text-slate-700 py-3 text-sm font-semibold min-h-[48px]"
            >
              אל תציג שוב
            </button>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
