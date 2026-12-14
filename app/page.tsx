'use client'

import Link from 'next/link'
import { UserRound } from 'lucide-react'
import InstallAppButton from '@/components/layout/InstallAppButton'
import SkipLink from '@/components/layout/SkipLink'

export default function HomePage() {
  const handleScrollToAbout = (e: React.MouseEvent) => {
    e.preventDefault()
    const aboutSection = document.getElementById('about')
    if (aboutSection) {
      aboutSection.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <div className="min-h-screen bg-white font-sans text-slate-900">
      <SkipLink />
      {/* Header - Transparent/Blur */}
      <header className="relative z-50 px-8 py-6">
        <nav aria-label="ניווט ראשי" className="flex justify-start">
          <Link
            href="/login"
            className="inline-flex items-center min-h-[44px] px-6 bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm tracking-wider rounded shadow-sm transition-colors"
          >
            התחבר למערכת
          </Link>
        </nav>
      </header>

      <main id="main-content">

      {/* Hero Section */}
      <section className="relative min-h-screen flex items-center bg-slate-950 text-white overflow-hidden pb-24 md:pb-0">
        {/* Background Gradients */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,_#1e3a8a_0%,_transparent_50%)] opacity-40"></div>
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_80%,_#0f172a_0%,_transparent_40%)]"></div>
        <div className="absolute inset-0 opacity-[0.03] bg-[url('/patterns/cubes.svg')]"></div>
        
        <div className="relative z-10 w-full max-w-7xl mx-auto px-8 pt-24 grid grid-cols-1 lg:grid-cols-12 gap-16 items-center">
          
          {/* Commander Profile Section */}
          <div className="lg:col-span-5 flex flex-col items-center text-center">
            
            {/* 1. Title ABOVE the image - centered and larger */}
            <div className="mb-4">
              <p className="text-yellow-500 text-sm tracking-[0.3em] uppercase font-bold">מפקד מגמת הרבנות</p>
            </div>

            {/* 2. Image */}
            <div className="relative w-64 h-80 mb-8 group">
              <div className="absolute inset-0 bg-gradient-to-b from-yellow-600 to-yellow-800 rounded-sm transform translate-x-3 translate-y-3 transition-transform group-hover:translate-x-4 group-hover:translate-y-4"></div>
              <div className="relative w-full h-full bg-slate-800 border-2 border-yellow-500/50 rounded-sm overflow-hidden shadow-2xl">
                {/* מצב ריק: אין עדיין תמונה של מפקד המגמה */}
                <div className="w-full h-full flex flex-col items-center justify-center gap-4 bg-slate-900/50 text-yellow-200/80">
                  <UserRound size={64} strokeWidth={1.2} aria-hidden="true" />
                  <span className="text-xs tracking-wider">תמונת המפקד</span>
                </div>
              </div>
            </div>

            {/* 3. Name & Rank on SAME line */}
            <div className="flex items-center justify-center gap-2">
              <p className="text-yellow-400 text-xl font-serif italic">רב-סרן</p>
              <h2 className="text-xl font-bold text-white">רועי בואזיזה</h2>
            </div>
          </div>

          {/* Vision & Text Section */}
          <div className="lg:col-span-6 lg:col-start-7 space-y-8">
            <div className="w-20 h-1 bg-yellow-500 mb-8"></div>
            
            <h1 className="text-5xl md:text-7xl font-bold text-white leading-tight">
              מגמת הרבנות <br />
              <span className="text-slate-400 text-4xl md:text-6xl font-light">{"במא''ל"}</span>
            </h1>

            {/* Commander Quote */}
            <div className="bg-white/5 border-r-2 border-yellow-500/50 pr-6 py-4">
              <p className="text-yellow-500 text-xs tracking-[0.2em] uppercase font-bold mb-3">דבר המפקד</p>
              <p className="text-lg text-slate-300 leading-relaxed font-light italic">
                אימון, תעוזה, התמדה — אלו הערכים שמובילים להצלחה. 
                אנחנו מכינים את הכוחות לא רק מבצעית, אלא גם נפשית ורוחנית, 
                כדי שיצאו לחוץ עם ביטחון, מקצועיות ומוכנות מלאה.
              </p>
            </div>

            {/* שני כפתורים: אודות המגמה, ומשמאלו הורדת האפליקציה */}
            <div className="flex flex-wrap items-center gap-3 mt-4">
              <button
                onClick={handleScrollToAbout}
                className="inline-block px-8 py-3 bg-yellow-700 hover:bg-yellow-800 text-white font-bold text-sm tracking-wider rounded transition-all transform hover:scale-105 hover:shadow-xl"
              >
                אודות המגמה
              </button>
              <InstallAppButton variant="landing" />
            </div>
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="py-24 bg-white">
        <div className="max-w-5xl mx-auto px-8">
          <div className="flex items-center gap-4 mb-12">
            <div className="h-px flex-1 bg-slate-200"></div>
            <span className="text-slate-600 text-xs tracking-[0.4em] uppercase">אודות</span>
            <div className="h-px flex-1 bg-slate-200"></div>
          </div>

          <h2 className="text-4xl font-bold text-slate-900 mb-12 text-center">
            {"מגמת הרבנות במא''ל"}
          </h2>

          <div className="space-y-8 text-slate-600 leading-relaxed text-lg text-justify">
            <p>
              {"מגמת הרבנות במא''ל עוסקת בהכשרת כוחות צה''ל ובהכנתם להתמודדות עם אירועים מורכבים בשגרה ובחירום, בדגש על טיפול בחללי מלחמה ובחללים באירועי שגרה."}
            </p>
            <p>
              אירועים מסוג זה מציבים בפני הכוחות אתגרים מבצעיים, פיקודיים, מקצועיים ורגשיים מורכבים, לצד שאלות רבות המחייבות ידע, מיומנות וקבלת החלטות בתנאי לחץ ואי־ודאות.
            </p>
            <p>
              {"לשם כך, המגמה מנגישה לכוחות את הידע המקצועי ואת תורת הלחימה (תו''ל) הרלוונטית, תוך שילוב הכשרות, אימונים ותרגילים המדמים אירועי אמת. זאת, במטרה לחזק את המוכנות המבצעית של הכוחות, להטמיע עקרונות של פיקוד ושליטה, לשפר את יכולת העבודה בקור רוח ובמקצועיות תחת לחץ, ולהבטיח התנהלות נכונה, בטוחה ומבוקרת לאורך האירוע."}
            </p>
            <p>
              לצד ההיבטים המבצעיים והמקצועיים, מושם דגש משמעותי על שמירה על חוסנם ובריאותם של המשרתים, הן בהיבט הנפשי והן בהיבט הגופני, מתוך הבנה כי כשירות הכוחות נשענת לא רק על ידע ומיומנות, אלא גם על היכולת להתמודד עם מצבים מורכבים לאורך זמן.
            </p>
          </div>
        </div>
      </section>

      </main>

      {/* Footer */}
      <footer className="bg-slate-50 border-t border-slate-200 py-8">
        <div className="max-w-5xl mx-auto px-8 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-6">
          <p className="text-slate-600 text-sm">
            {"© כל הזכויות שמורות למגמת הרבנות במא''ל"}
          </p>
          <Link
            href="/privacy"
            className="text-slate-700 text-sm underline underline-offset-2 inline-flex items-center min-h-[44px] px-2"
          >
            מדיניות פרטיות
          </Link>
          <Link
            href="/terms"
            className="text-slate-700 text-sm underline underline-offset-2 inline-flex items-center min-h-[44px] px-2"
          >
            תנאי שימוש
          </Link>
          <Link
            href="/accessibility"
            className="text-slate-700 text-sm underline underline-offset-2 inline-flex items-center min-h-[44px] px-2"
          >
            הצהרת נגישות
          </Link>
        </div>
      </footer>
    </div>
  )
}
