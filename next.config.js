/** @type {import('next').NextConfig} */
// מזהה הגרסה — מקור אמת אחד לשני הצדדים.
//
// הערך הזה נצרב גם בדפדפן (דרך NEXT_PUBLIC_BUILD_ID) וגם בנתיב /api/version,
// ולכן הם לא יכולים להיפרד. הסדר קובע: קודם הזרקה מפורשת מתהליך הבנייה,
// אחריה GITHUB_SHA (תהליך הבנייה ב-GitHub Actions), ורק אז SHA של וורסל.
//
// הסיבה לסדר הזה: מאז שהבנייה עברה ל-GitHub Actions, משתני המערכת של וורסל
// אינם קיימים בזמן הבנייה. הסתמכות עליהם החזירה 'dev' לחבילה בזמן שהשרת
// דיווח SHA אמיתי — ואז האפליקציה הציגה "גרסה חדשה" לנצח.
const buildId =
  process.env.NEXT_PUBLIC_BUILD_ID ||       // הזרקה מפורשת מתהליך הבנייה
  process.env.GITHUB_SHA ||                 // GitHub Actions
  process.env.VERCEL_GIT_COMMIT_SHA ||      // בנייה בוורסל עצמו
  'dev'

// כותרות אבטחה. מערכת שמחזיקה פרטים אישיים חייבת להגן על החיבור עצמו:
// HTTPS בלבד (HSTS), בלי הטמעה באתר זר, בלי ניחוש תוכן, ובלי דליפת
// כתובת בהפניה. אלה דרישות אבטחה בסיסיות, לא קישוט.
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
]

const nextConfig = {
  env: {
    // מזהה הגרסה שנבנתה. כל פריסה מקבלת אחר, וכך האפליקציה מזהה שהיא ישנה.
    NEXT_PUBLIC_BUILD_ID: buildId,
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
    ]
  },
  experimental: {
    // כמה זמן הדפדפן שומר מה שכבר נטען, לפני שהוא מבקש מהשרת שוב.
    // ברירת המחדל לנתונים דינמיים קצרה מאוד — ולכן כל חזרה למסך שנראה
    // "כבר ביקרנו בו" שולחת בקשה מחדש ומציגה שלד. חמש דקות נותנות מעבר
    // מיידי; נתונים חיים ממילא מתעדכנים במנוי realtime.
    staleTimes: {
      dynamic: 300,
      static: 300,
    },
  },
}

module.exports = nextConfig
