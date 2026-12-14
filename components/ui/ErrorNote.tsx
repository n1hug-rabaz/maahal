/** הודעת שגיאה אחידה לטעינת נתונים. */
export default function ErrorNote({ message }: { message: string }) {
  return (
    <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
      <p className="text-red-600 text-sm">שגיאה בטעינת הנתונים: {message}</p>
    </div>
  )
}
