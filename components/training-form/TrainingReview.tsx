'use client'

import { forceCounts, requestLocation } from '@/lib/labels'

import { TrainingRequestForm } from '@/lib/types/trainingRequest'
import { formatDateDMY } from '@/lib/formatDate'
import { TRAININGS } from '@/components/trainings/data'
import { Check, Edit3 } from 'lucide-react'

interface TrainingReviewProps {
  formData: TrainingRequestForm
  onBack: () => void
  onSubmit: () => void
  isSubmitting: boolean
  onEditSection: (section: number | null) => void
  editingSection: number | null
  setValue: any
}

export function TrainingReview({ formData, onBack, onSubmit, isSubmitting, onEditSection, editingSection, setValue }: TrainingReviewProps) {
  const getTrainingName = (id: number) => {
    return TRAININGS.find(t => t.id === id)?.title || `אימון #${id}`
  }

  const getZoneName = (zone: string) => {
    return zone === 'north' ? 'צפון' : zone === 'center' ? 'מרכז' : zone === 'south' ? 'דרום' : 'העורף'
  }

  const counts = forceCounts(formData.forceSize)
  const cmd = counts.commanders
  const sol = counts.soldiers

  return (
    <div className="space-y-6">
      {/* Header - system color navy blue */}
      <div className="bg-gradient-to-r from-slate-800 to-slate-900 text-white rounded-xl p-6">
        <h2 className="text-2xl font-bold mb-2">סיכום בקשה</h2>
        <p className="text-slate-300 text-sm">
          לפני שליחה, אנא בדקו שכל הפרטים נכונים
        </p>
      </div>

      {/* פרטי הכוח */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
              <span className="text-blue-600 font-bold text-sm">1</span>
            </div>
            <h3 className="font-bold text-slate-900">פרטי הכוח</h3>
          </div>
          <button
            type="button"
            onClick={() => onEditSection(editingSection === 0 ? null : 0)}
            className="text-blue-600 text-sm hover:bg-blue-50 px-3 py-1 rounded-lg transition-colors flex items-center gap-1"
          >
            <Edit3 className="w-3 h-3" />
            {editingSection === 0 ? 'סגור' : 'ערוך'}
          </button>
        </div>
        {editingSection === 0 ? (
          <div className="space-y-4">
            <div>
              <label className="block text-xs text-slate-600 mb-1">סימול יחידה</label>
              <input
                type="text"
                value={formData.unitCode}
                onChange={(e) => setValue('unitCode', e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">שם המפקד</label>
              <input
                type="text"
                value={formData.commanderName}
                onChange={(e) => setValue('commanderName', e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">תפקיד</label>
              <input
                type="text"
                value={formData.commanderRole}
                onChange={(e) => setValue('commanderRole', e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">טלפון</label>
              <input
                type="tel"
                value={formData.phone}
                onChange={(e) => setValue('phone', e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm"
                dir="ltr"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">שם איש קשר</label>
              <input
                type="text"
                value={formData.contactPerson?.name || ''}
                onChange={(e) => setValue('contactPerson.name', e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">טלפון איש קשר</label>
              <input
                type="tel"
                value={formData.contactPerson?.phone || ''}
                onChange={(e) => setValue('contactPerson.phone', e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm"
                dir="ltr"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-600 mb-1">סימול יחידה</p>
              <p className="font-medium text-slate-900">{formData.unitCode || '--'}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-600 mb-1">מפקד מלווה</p>
                <p className="font-medium text-slate-900">{formData.commanderName || '--'}</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-600 mb-1">תפקיד</p>
                <p className="font-medium text-slate-900">{formData.commanderRole || '--'}</p>
              </div>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-600 mb-1">טלפון</p>
              <p className="font-medium text-slate-900" dir="ltr">{formData.phone || '--'}</p>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-600 mb-1">איש קשר</p>
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-900">{formData.contactPerson?.name || '--'}</span>
                {formData.contactPerson?.phone && (
                  <span className="text-slate-600">|</span>
                )}
                {formData.contactPerson?.phone && (
                  <span className="font-medium text-slate-900" dir="ltr">{formData.contactPerson.phone}</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* אימונים שנבחרו */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
              <span className="text-blue-600 font-bold text-sm">2</span>
            </div>
            <h3 className="font-bold text-slate-900">אימונים שנבחרו</h3>
          </div>
          <button
            type="button"
            onClick={() => editingSection === 1 ? onEditSection(null) : onEditSection(1)}
            className="text-blue-600 text-sm hover:bg-blue-50 px-3 py-1 rounded-lg transition-colors flex items-center gap-1"
          >
            <Edit3 className="w-3 h-3" />
            {editingSection === 1 ? 'סגור' : 'ערוך'}
          </button>
        </div>
        {editingSection === 1 ? (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
            <p className="text-sm text-amber-700">{'כדי לשנות אימונים, לחצו "הקודם" ובחרו אימון חדש'}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2">
            {formData.trainingIds.map(id => (
              <div key={id} className="flex items-center gap-2 bg-blue-50 rounded-lg p-3">
                <Check className="w-4 h-4 text-blue-600" />
                <span className="font-medium text-slate-900 text-sm">{getTrainingName(id)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* לוגיסטיקה + דרישות */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
              <span className="text-blue-600 font-bold text-sm">3</span>
            </div>
            <h3 className="font-bold text-slate-900">מנהלות</h3>
          </div>
          <button
            type="button"
            onClick={() => editingSection === 2 ? onEditSection(null) : onEditSection(2)}
            className="text-blue-600 text-sm hover:bg-blue-50 px-3 py-1 rounded-lg transition-colors flex items-center gap-1"
          >
            <Edit3 className="w-3 h-3" />
            {editingSection === 2 ? 'סגור' : 'ערוך'}
          </button>
        </div>
        {editingSection === 2 ? (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
            <p className="text-sm text-amber-700">{'כדי לשנות לוגיסטיקה, לחצו "הקודם" ושנו את הפרטים'}</p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-600 mb-1">מפקדים</p>
                <p className="font-bold text-slate-900">{cmd}</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-600 mb-1">חוגרים</p>
                <p className="font-bold text-slate-900">{sol}</p>
              </div>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-600 mb-1">גזרה</p>
              <p className="font-medium text-slate-900">{getZoneName(formData.zone) || '--'}</p>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-600 mb-1">מיקום</p>
              <p className="font-medium text-slate-900">
                {requestLocation(formData, '--')}
              </p>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-600 mb-1">תאריכים ושעות</p>
              <p className="font-medium text-slate-900" dir="ltr">
                {formData.times && formData.times.length > 0 ? formData.times.map((t: any) =>
                  `${t.date ? formatDateDMY(t.date) : 'לא נבחר'} ${t.startTime || '--:--'}-${t.endTime || '--:--'}`
                ).join(' | ') : '--'}
              </p>
            </div>
            <div className="space-y-2">
              {formData.needsFood ? (
                <div className="bg-green-50 border border-green-200 rounded-lg p-3 flex items-center gap-2">
                  <Check className="w-4 h-4 text-green-600" />
                  <span className="text-sm text-green-900">נדרש תיאום אוכל</span>
                </div>
              ) : (
                <div className="bg-slate-50 rounded-lg p-3">
                  <span className="text-sm text-slate-600">תיאום אוכל - לא נדרש</span>
                </div>
              )}
              {formData.needsSleep ? (
                <div className="bg-green-50 border border-green-200 rounded-lg p-3 flex items-center gap-2">
                  <Check className="w-4 h-4 text-green-600" />
                  <span className="text-sm text-green-900">נדרש תיאום שינה</span>
                </div>
              ) : (
                <div className="bg-slate-50 rounded-lg p-3">
                  <span className="text-sm text-slate-600">תיאום שינה - לא נדרש</span>
                </div>
              )}
              {formData.additionalRequirements && (
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-600 mb-1">דרישות נוספות</p>
                  <p className="text-sm text-slate-900">{formData.additionalRequirements}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* כפתורים - רק הקודם ושליחה */}
      {/* כפתורים מוסרים מכאן - יש כפתורים בחלק החיצוני של המודאל */}
    </div>
  )
}
