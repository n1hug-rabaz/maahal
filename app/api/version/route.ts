import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * הגרסה שרצה כרגע.
 *
 * המזהה נקרא מ-`NEXT_PUBLIC_BUILD_ID`, שנצרב בזמן הבנייה — **אותו ביטוי
 * בדיוק** שנצרב בדפדפן. זו הסיבה שאין כאן נפילה למשתני מערכת של זמן ריצה:
 * כשהצד הזה הסתמך על `VERCEL_GIT_COMMIT_SHA` והדפדפן על מזהה הבנייה, השניים
 * נפרדו ברגע שהבנייה עברה ל-GitHub Actions (הדפדפן קיבל 'dev', השרת דיווח SHA),
 * והאפליקציה הציגה "גרסה חדשה" בכל פתיחה — ומצב "העדכון לא הושלם" ללא מוצא.
 *
 * מזהה מוחזר **רק** כשהבקשה מגיעה מהפריסה בפרודקשן. בפריסה מקדימה (preview)
 * אין מזהה, ולכן האפליקציה לא תציע לעדכן — כי הכתובת שהמשתמשים רואים
 * ממשיכה להגיש את הגרסה הקודמת עד שמקדמים.
 */
const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID

export async function GET() {
  const env = process.env.VERCEL_ENV
  const inProduction = env === undefined || env === 'production'

  // בנייה מקומית מקבלת 'dev' — אז אין מזהה, ואין מה להציע לעדכן.
  const id = BUILD_ID && BUILD_ID !== 'dev' ? BUILD_ID : null

  return NextResponse.json(
    {
      id: inProduction ? id : null,
      env: env || 'local',
    },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } },
  )
}
