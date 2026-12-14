#!/usr/bin/env node
/**
 * סקפולד ללומדה חדשה — מעתיק את התבנית שעברה אישור (יהלו״ם: פרקים + מבחן)
 * ומייצר ממנה מודול עם המפתח והכותרת החדשים.
 *
 *   node scripts/new-module.mjs <key> "<כותרת>" [--dry-run]
 *
 * מה נוצר:
 *   lib/learning/<key>.ts               — מבנה הפרקים והשאלות
 *   app/(app)/lectures/<key>/page.tsx   — הנגן, זהה בעיצובו לשאר הלומדות
 * ובסוף מודפס ה-SQL לרישום המודול, והצ'ק-ליסט לסיום.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'

const [, , key, title, ...flags] = process.argv
const dry = flags.includes('--dry-run')

if (!key || !title) {
  console.error('שימוש: node scripts/new-module.mjs <key> "<כותרת>" [--dry-run]')
  process.exit(1)
}
if (!/^[a-z][a-z0-9-]{1,30}$/.test(key)) {
  console.error('מפתח חייב להיות באנגלית קטנה עם מקפים, למשל: nohal-krav')
  process.exit(1)
}

const root = process.cwd()
const SRC_DATA = join(root, 'lib/learning/yahalom.ts')
const SRC_PAGE = join(root, 'app/(app)/lectures/yahalom/page.tsx')
const dataOut = join(root, `lib/learning/${key}.ts`)
const pageOut = join(root, `app/(app)/lectures/${key}/page.tsx`)

for (const f of [dataOut, pageOut]) {
  if (existsSync(f)) {
    console.error(`קיים כבר: ${f} — לא דורסים`)
    process.exit(1)
  }
}

const data = readFileSync(SRC_DATA, 'utf8')
  .replaceAll("YAHALOM_UNITS", 'MODULE_UNITS')
  .replaceAll("EXAM_UNIT_ID", 'MODULE_EXAM_UNIT_ID')
  .replaceAll("'yahalom'", `'${key}'`)
  .replace('יהלו״ם — תגובת קרב בשטח.', `${title} — לומדה`)

const page = readFileSync(SRC_PAGE, 'utf8')
  .replaceAll("YAHALOM_UNITS", 'MODULE_UNITS')
  .replaceAll('EXAM_UNIT_ID', 'MODULE_EXAM_UNIT_ID')
  .replaceAll('lib/learning/yahalom', `lib/learning/${key}`)
  .replaceAll("'yahalom'", `'${key}'`)
  .replaceAll('<PageTitle>יהלו״ם</PageTitle>', `<PageTitle>${title}</PageTitle>`)

if (dry) {
  console.log(`[dry-run] היה נוצר: ${dataOut}`)
  console.log(`[dry-run] היה נוצר: ${pageOut}`)
  console.log(`[dry-run] רישום מודול: key=${key}, title=${title}`)
  process.exit(0)
}

mkdirSync(dirname(pageOut), { recursive: true })
writeFileSync(dataOut, data)
writeFileSync(pageOut, page)

console.log(`✓ ${dataOut}\n✓ ${pageOut}\n`)
console.log('עכשיו:')
console.log(`  1. ערוך את ${dataOut} — החלף את פרקי הדוגמה בתוכן האמיתי (3 פרקי לימוד + פרק מבחן)`)
console.log('  2. ודא שלכל פרק יש 2–5 שאלות, ושפרק המבחן כולל 10 שאלות חדשות (לא העתק)')
console.log('  3. הוסף כרטיס ב-app/(app)/lectures/page.tsx והוצא אותו מ"בבנייה"')
console.log('  4. רשום את המודול במסד:')
console.log(`     insert into public.courses (key,title,chapters,exam_questions,pass_score,is_published)
     values ('${key}','${title}',4,10,80,true)
     on conflict (key) do update set chapters=4, exam_questions=10, is_published=true;`)
console.log('  5. הרץ tests/e2e/verify_learning_progress.py ו-verify_yahalom.py כרפרנס')
