// Types for training request booking system (no Zod dependency)
export interface TrainingRequestForm {
  // Step 1: User Info
  unitCode: string
  commanderName: string
  commanderRole: string
  phone: string
  contactPerson: { name: string; phone: string }

  // Step 2: Training Selection
  trainingIds: number[]

  // Step 3: Logistics
  forceSize: { 
    commanders: number | 'other' | string
    soldiers: number | 'other' | string
    commandersCustom?: number
    soldiersCustom?: number
  }
  locationType: 'mal' | 'other'
  locationOther?: string
  zone: string
  zoneDetail: string
  startDate: string
  endDate?: string
  startTime?: string
  endTime?: string

  // Step 3: Times per day
  times?: Array<{ date: string; startTime: string; endTime: string }>

  // Step 4: Requirements
  needsFood: boolean
  needsSleep: boolean
  additionalRequirements?: string
}
