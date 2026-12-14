/**
 * קישור "דלג לתוכן הראשי" — נגישות 2.4.1.
 *
 * הוא האלמנט הראשון שניתן למיקוד בעמוד. כל עוד לא הגיעו אליו — הוא מוסתר
 * לחלוטין ואינו תופס מקום; ברגע שמגיעים אליו ב-Tab הוא נחשף בפינה העליונה.
 * המיקום היחסי (top שלילי) לא הספיק: במסכים מסוימים הוא נפל בתוך אזור גלילה
 * והופיע גם בלי מיקוד. לכן ההסתרה היא `sr-only` — היא מוציאה אותו מהזרימה
 * ומהמסך בכל מצב — והחשיפה רק ב-`:focus`.
 */
export default function SkipLink({ targetId = 'main-content' }: { targetId?: string }) {
  return (
    <a
      href={`#${targetId}`}
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:inline-flex focus:items-center focus:min-h-[44px] focus:px-4 focus:rounded-lg focus:bg-slate-900 focus:text-sm focus:font-bold focus:text-white focus:shadow-xl"
    >
      דלג לתוכן הראשי
    </a>
  )
}
