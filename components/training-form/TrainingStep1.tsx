'use client'

interface TrainingStep1Props {
  register: any
  errors: any
  watch: any
  setValue: any
  /** ממולא אוטומטית ואינו ניתן לשינוי — למשתמש רגיל */
  locked?: boolean
}

export function TrainingStep1({ register, errors, watch, setValue, locked = false }: TrainingStep1Props) {
  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-slate-900 mb-6">פרטי הכוח המתאמן</h2>

      {/* פרטי איש קשר - FIRST */}
      <div className="pb-4 border-b border-slate-100">
        <h3 className="font-bold text-slate-900 mb-1">פרטי איש קשר</h3>
        <p className="text-xs text-slate-600 mb-4">
          הבקשה נרשמת על שמך, והאימון נפתח עבור האדם שתמלא כאן — גם אם אין לו
          גישה לאפליקציה. השם והטלפון הם הדרך ליצור איתו קשר.
        </p>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              שם
            </label>
            <input
              type="text"
              {...register('contactPerson.name', { required: 'יש להזין שם קשר' })}
              className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors text-base md:text-sm"
              placeholder="הזן שם איש קשר"
            />
            {errors.contactPerson?.name && (
              <p className="text-red-600 text-sm mt-1">{errors.contactPerson.name.message}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              מספר טלפון
            </label>
            <input
              type="tel"
              {...register('contactPerson.phone', { 
                required: 'יש להזין מספר טלפון',
                minLength: { value: 7, message: 'מספר טלפון לא תקין' }
              })}
              className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              placeholder="הזן מספר טלפון איש קשר"
              dir="ltr"
            />
            {errors.contactPerson?.phone && (
              <p className="text-red-600 text-sm mt-1">{errors.contactPerson.phone.message}</p>
            )}
          </div>
        </div>
      </div>

      {/* פרטי מפקד הכוח - SECOND */}
      <div className="pb-4 border-b border-slate-100">
        <h3 className="font-bold text-slate-900 mb-1">פרטי מפקד הכוח</h3>
        <p className="text-xs text-slate-600 mb-3">
          {locked
            ? 'הפרטים ממולאים אוטומטית מהפרופיל שלך ואינם ניתנים לשינוי.'
            : 'אפשר לעדכן את הפרטים לפי האדם שעבורו נפתח האימון.'}
        </p>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              סימול היחידה
            </label>
            <input
              type="text"
              disabled={locked}
              className={`w-full px-4 py-3 border rounded-lg transition-colors ${locked ? 'bg-slate-100 text-slate-600 border-slate-200' : 'border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500'}`}
              {...register('unitCode', { required: 'יש להזין סימול יחידה' })}
              placeholder="הזן סימול יחידה"
            />
            {errors.unitCode && (
              <p className="text-red-600 text-sm mt-1">{errors.unitCode.message}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              שם המפקד
            </label>
            <input
              type="text"
              disabled={locked}
              className={`w-full px-4 py-3 border rounded-lg transition-colors ${locked ? 'bg-slate-100 text-slate-600 border-slate-200' : 'border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500'}`}
              {...register('commanderName', { required: 'יש להזין שם מפקד' })}
              placeholder="הזן שם מפקד"
            />
            {errors.commanderName && (
              <p className="text-red-600 text-sm mt-1">{errors.commanderName.message}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              תפקיד המפקד
            </label>
            <input
              type="text"
              disabled={locked}
              className={`w-full px-4 py-3 border rounded-lg transition-colors ${locked ? 'bg-slate-100 text-slate-600 border-slate-200' : 'border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500'}`}
              {...register('commanderRole', { required: 'יש להזין תפקיד מפקד' })}
              placeholder="הזן תפקיד מפקד"
            />
            {errors.commanderRole && (
              <p className="text-red-600 text-sm mt-1">{errors.commanderRole.message}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              מספר טלפון
            </label>
            <input
              type="tel"
              disabled={locked}
              className={`w-full px-4 py-3 border rounded-lg transition-colors ${locked ? 'bg-slate-100 text-slate-600 border-slate-200' : 'border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500'}`}
              {...register('phone', {
                required: 'יש להזין מספר טלפון',
                minLength: { value: 7, message: 'מספר טלפון לא תקין' }
              })}
              placeholder="הזן מספר טלפון"
              dir="ltr"
            />
            {errors.phone && (
              <p className="text-red-600 text-sm mt-1">{errors.phone.message}</p>
            )}
          </div>
        </div>
      </div>

    </div>
  )
}
