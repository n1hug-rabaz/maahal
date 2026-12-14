'use client'

import { createContext, useContext } from 'react'

export interface ServerUserData {
  fullName: string
  role: string
  militaryRank: string | null
  militaryRole: string | null
}

// null  = אין משתמש מחובר (הפרוביידר קיים)
// undefined = אין פרוביידר בכלל (למשל עמוד לוגין)
export const UserContext = createContext<ServerUserData | null | undefined>(undefined)

export function UserProvider({
  value,
  children,
}: {
  value: ServerUserData | null
  children: React.ReactNode
}) {
  return <UserContext.Provider value={value}>{children}</UserContext.Provider>
}

