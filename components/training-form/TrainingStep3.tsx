'use client'

import { useEffect } from 'react'
import { format, parseISO } from 'date-fns'
import { trainingDateIssue } from '@/lib/constants/holidays'
import { todayLocalISO } from '@/lib/formatDate'
import { he } from 'date-fns/locale'

interface TrainingStep3Props {
  register: any
  errors: any
  watch: any
  setValue: any
}

export function TrainingStep3({ register, errors, watch, setValue }: TrainingStep3Props) {
  const locationType = watch('locationType') || ''
  // הסימון נגזר מהטופס עצמו. שמירת עותק ב-state גרמה לכך שטעינת בקשה
  // קיימת לעריכה הציגה מיקום ריק, ואי אפשר היה לשמור את העריכה.
  const isMalChecked = locationType === 'mal'
  const isOtherChecked = locationType === 'other'

  const formatDate = (dateStr: string) => {
    if (!dateStr) return ''
    try {
      return format(parseISO(dateStr), 'dd/MM/yyyy', { locale: he })
    } catch {
      return dateStr
    }
  }

  /**
   * האם התאריך פסול — ואם כן, למה. התאריך נבנה בזמן מקומי (שנה, חודש, יום)
   * ולא דרך UTC, כדי שיום בישראל לא ייחשב ליום שלפניו.
   */
  // כללי התאריך במקום אחד — גם הטופס וגם השמירה בשרת
  const dateIssue = (dateStr: string): string | null => trainingDateIssue(dateStr)

  const validateDate = (dateStr: string) => !dateIssue(dateStr)

  const daysOfWeek = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי']
  
  // Get times from form (persistent - survives navigation between steps)
  const times = watch('times')
  
  // Initialize times on first render if empty
  useEffect(() => {
    const current = watch('times')
    if (!current || current.length === 0) {
      setValue('times', [{ date: '', startTime: '', endTime: '' }])
    }
  }, [setValue, watch])
  
  // "הוסף יום" נועד לאימון שנמשך כמה ימים — ברירת המחדל היא היום שאחרי
  const addTime = () => {
    const current = watch('times') || []
    const last = current[current.length - 1]
    let next = ''
    if (last?.date) {
      const [y, m, d] = String(last.date).split('-').map(Number)
      if (y && m && d) {
        const dt = new Date(y, m - 1, d)
        dt.setDate(dt.getDate() + 1)
        const pad = (n: number) => String(n).padStart(2, '0')
        next = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
      }
    }
    setValue('times', [...current, { date: next, startTime: '', endTime: '' }])
  }

  const removeTime = (index: number) => {
    const current = watch('times') || []
    if (current.length > 1) {
      setValue('times', current.filter((_: any, i: number) => i !== index))
    }
  }

  const updateTime = (index: number, field: string, value: string) => {
    const current = watch('times') || []
    const newTimes = [...current]
    newTimes[index] = { ...newTimes[index], [field]: value }
    setValue('times', newTimes)
  }

  const getDayName = (dateStr: string) => {
    if (!dateStr) return ''
    try {
      const date = new Date(dateStr)
      const dayIndex = date.getDay()
      return daysOfWeek[dayIndex] || ''
    } catch {
      return ''
    }
  }

  const zones = [
    { value: 'north', label: 'צפון' },
    { value: 'center', label: 'מרכז' },
    { value: 'south', label: 'דרום' },
    { value: 'rear', label: 'העורף' },
  ]

  /**
   * שעות אפשריות. בתאריך של היום — רק שעות שעוד לא עברו.
   * ההשוואה לפי השעה המקומית במכשיר.
   */
  const timeOptions = (dateStr?: string) => {
    const options = []
    let cutoff: string | null = null
    if (dateStr) {
      const [y, m, d] = dateStr.split('-').map(Number)
      const now = new Date()
      const isToday =
        now.getFullYear() === y && now.getMonth() === m - 1 && now.getDate() === d
      if (isToday) {
        const mins = now.getHours() * 60 + now.getMinutes()
        // מעגלים לרבע השעה הבאה, כדי שלא יבחרו שעה שכבר התחילה
        const nextQuarter = Math.ceil((mins + 1) / 15) * 15
        cutoff = `${String(Math.floor(nextQuarter / 60)).padStart(2, '0')}:${String(
          nextQuarter % 60,
        ).padStart(2, '0')}`
      }
    }
    for (let hour = 6; hour < 24; hour++) {
      for (let minute = 0; minute < 60; minute += 15) {
        const h = hour.toString().padStart(2, '0')
        const m = minute.toString().padStart(2, '0')
        options.push(`${h}:${m}`)
      }
    }
    for (let hour = 0; hour <= 5; hour++) {
      for (let minute = 0; minute < 60; minute += 15) {
        const h = hour.toString().padStart(2, '0')
        const m = minute.toString().padStart(2, '0')
        options.push(`${h}:${m}`)
      }
    }
    return cutoff ? options.filter((t) => t >= cutoff) : options
  }

  return (
    <div className="space-y-0">
      <h2 className="text-lg font-bold text-slate-900 mb-5">לוגיסטיקת האימון</h2>

      {/* סדר כוחות - ריבועי */}
      <div className="pb-5 border-b border-slate-100">
        <label className="block text-sm font-medium text-slate-700 mb-3">סדר כוחות</label>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] text-slate-600 mb-1">מפקדים</label>
            <input
              type="number"
              {...register('forceSize.commandersCustom', { valueAsNumber: true })}
              className="w-full px-2 py-2 border border-slate-200 rounded-md focus:ring-1 focus:ring-blue-500 text-base md:text-sm"
              placeholder="הקלד כמות"
              min="0"
            />
          </div>
          <div>
            <label className="block text-[10px] text-slate-600 mb-1">חוגרים</label>
            <input
              type="number"
              {...register('forceSize.soldiersCustom', { valueAsNumber: true })}
              className="w-full px-2 py-2 border border-slate-200 rounded-md focus:ring-1 focus:ring-blue-500 text-base md:text-sm"
              placeholder="הקלד כמות"
              min="0"
            />
          </div>
        </div>
      </div>

      {/* מיקום - independent checkboxes */}
      <div className="py-5 border-b border-slate-100">
        <label className="block text-sm font-medium text-slate-700 mb-2">מיקום</label>
        <div className="space-y-2">
          <label className="flex items-center gap-2 cursor-pointer">
            <input 
              type="checkbox" 
              data-location="mal"
              checked={isMalChecked}
              onChange={(e) => {
                if (e.target.checked) {
                  setValue('locationType', 'mal')
                  setValue('locationOther', '')
                  // מא''ל נמצא בדרום — הגזרה נקבעת אוטומטית
                  setValue('zone', 'south')
                } else {
                  setValue('locationType', '')
                }
              }}
              className="w-4 h-4 accent-blue-600"
            />
            <span className="text-sm text-slate-700">מא״ל</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input 
              type="checkbox" 
              data-location="other"
              checked={isOtherChecked}
              onChange={(e) => {
                if (e.target.checked) {
                  setValue('locationType', 'other')
                } else {
                  setValue('locationType', '')
                }
              }}
              className="w-4 h-4 accent-blue-600"
            />
            <span className="text-sm text-slate-700">מקום אחר</span>
          </label>
          {locationType === 'other' && (
            <input
              type="text"
              {...register('locationOther')}
              className="w-full px-3 py-2 border border-slate-200 rounded-md focus:ring-1 focus:ring-blue-500 text-sm mt-2"
              placeholder="הזן מקום אחר"
            />
          )}
        </div>
      </div>

      {/* גזרה */}
      <div className="py-5 border-b border-slate-100">
        <label className="block text-sm font-medium text-slate-700 mb-2">גזרה</label>
        <div className="relative overflow-hidden">
          <select
            {...register('zone', { required: 'יש לבחור גזרה' })}
            className="w-full px-3 py-2 border border-slate-200 rounded-md focus:ring-1 focus:ring-blue-500 text-base md:text-sm bg-white pl-10 select-no-arrow"
            style={{ appearance: "none", WebkitAppearance: "none", MozAppearance: "none", backgroundImage: "none" }}
          >
            <option value="" className="text-slate-600">בחר גזרה</option>
            {zones.map(z => (
              <option key={z.value} value={z.value}>{z.label}</option>
            ))}
          </select>
          {/* Custom arrow pointing left - צמוד לשמאל */}
          <div className="absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none text-slate-600">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </div>
        </div>
        {errors.zone && <p className="text-red-500 text-[10px] mt-1">{errors.zone.message}</p>}
      </div>

      {/* תאריך ושעות */}
      <div className="py-5 border-b border-slate-100">
        <label className="block text-sm font-medium text-slate-700 mb-3">תאריך ושעות אימון</label>
        <div className="space-y-3">
          {(times as Array<{date: string; startTime: string; endTime: string}>).map((time, index) => (
            <div key={index} className="bg-slate-50 rounded-lg p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-slate-600">
                  {getDayName(time.date) || `יום ${index + 1}`}
                </span>
                <button
                  type="button"
                  onClick={() => removeTime(index)}
                  className="text-red-500 hover:text-red-700 text-xs"
                >
                  ❌
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] text-slate-600 mb-1">תאריך</label>
                  <input
                    type="date"
                    value={time.date || ''}
                    onChange={(e) => updateTime(index, 'date', e.target.value)}
                    className={`w-full px-2 py-1.5 border rounded-md text-base md:text-xs ${
                      !time.date
                        ? 'border-slate-200'
                        : dateIssue(time.date)
                        ? 'border-red-400 bg-red-50 text-red-700'
                        : 'border-green-500 bg-green-50 text-green-800'
                    }`}
                    min={todayLocalISO()}
                    dir="ltr"
                  />
                  {dateIssue(time.date) && (
                    <p className="text-red-500 text-[10px] mt-1">{dateIssue(time.date)}</p>
                  )}
                </div>
                <div>
                  <label className="block text-[10px] text-slate-600 mb-1">שעת התחלה</label>
                  <select
                    value={time.startTime || ''}
                    onChange={(e) => updateTime(index, 'startTime', e.target.value)}
                    className="w-full px-1 py-1.5 border border-slate-200 rounded-md text-base md:text-xs appearance-none bg-white"
                    style={{ paddingRight: '2.5rem' }}
                  >
                    <option value=""></option>
                    {timeOptions(time.date).map(t => (
                      <option key={`start-${t}`} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-600 mb-1">שעת סיום</label>
                  <select
                    value={time.endTime || ''}
                    onChange={(e) => updateTime(index, 'endTime', e.target.value)}
                    className="w-full px-1 py-1.5 border border-slate-200 rounded-md text-base md:text-xs appearance-none bg-white"
                    style={{ paddingRight: '2.5rem' }}
                  >
                    <option value=""></option>
                    {timeOptions(time.date).map(t => (
                      <option key={`end-${t}`} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>
              {time.date && validateDate(time.date) && (
                <p className="text-green-600 text-[10px] mt-1">{formatDate(time.date)}</p>
              )}
            </div>
          ))}

          <button
            type="button"
            onClick={addTime}
            className="w-full px-3 py-2 border border-dashed border-slate-300 rounded-md text-xs text-slate-600 hover:bg-slate-50 transition-colors"
          >
            + הוסף יום נוסף
          </button>
        </div>
      </div>

      {/* דרישות */}
      <div className="py-5">
        <label className="block text-sm font-medium text-slate-700 mb-3">דרישות לאימון</label>
        <div className="space-y-2">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" {...register('needsFood')} className="w-4 h-4 accent-blue-600" />
            <span className="text-sm text-slate-700">נדרש לתאם אוכל</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" {...register('needsSleep')} className="w-4 h-4 accent-blue-600" />
            <span className="text-sm text-slate-700">נדרש לתאם שינה</span>
          </label>
        </div>
        <div className="mt-3">
          <textarea
            {...register('additionalRequirements')}
            rows={2}
            className="w-full px-3 py-2 border border-slate-200 rounded-md focus:ring-1 focus:ring-blue-500 text-base md:text-sm resize-none"
            placeholder="דרישות נוספות..."
          />
        </div>
      </div>
    </div>
  )
}
