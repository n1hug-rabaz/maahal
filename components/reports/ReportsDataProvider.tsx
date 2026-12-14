'use client'

import { createContext, useContext, type ReactNode } from 'react'
import type { TrainingRequestRow } from '@/lib/trainingRequests'

/**
 * כל נתוני הדוחות נשלפים בשרת פעם אחת, ב-layout של /reports.
 *
 * ה-layout נשאר מורכב לאורך כל המעברים בין הדוחות, ולכן מעבר מדוח לדוח
 * לא מבקש נתונים שוב — לא מהשרת ולא מהדפדפן. כל דוח ניגש למה שהוא צריך
 * מכאן, וממשיך להתעדכן בזמן אמת דרך useReportRequests.
 */

export interface ReportsData {
  requests: TrainingRequestRow[]
  users: Record<string, unknown>[]
  courses: Record<string, unknown>[]
  enrollments: Record<string, unknown>[]
  examAttempts: Record<string, unknown>[]
  learningFeedback: Record<string, unknown>[]
  trainingFeedback: Record<string, unknown>[]
  assignments: Record<string, unknown>[]
  soldierStats: Record<string, unknown>[]
  soldierTrainingStats: Record<string, unknown>[]
}

const ReportsDataContext = createContext<ReportsData | null>(null)

export function ReportsDataProvider({ data, children }: { data: ReportsData; children: ReactNode }) {
  return <ReportsDataContext.Provider value={data}>{children}</ReportsDataContext.Provider>
}

/** כל נתוני הדוחות, או null כשלא הורכב מה-layout */
export function useReportsDataFromServer(): ReportsData | null {
  return useContext(ReportsDataContext)
}
