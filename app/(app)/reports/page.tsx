import { redirect } from 'next/navigation'

/** תפריט הדוחות מוחלף בכרטיסיות בכל מסך — הכניסה נטענת לדוח הראשון. */
export default function ReportsIndexPage() {
  redirect('/reports/trainings')
}
