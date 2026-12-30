import { z } from 'zod'

export const adminUserRoleSchema = z.enum(['Member', 'Trainer', 'Admin'])

export const adminTrainerSchema = z.object({
  id: z.string(),
  memberId: z.string(),
  fullName: z.string(),
  email: z.string(),
  phone: z.string().nullable().optional(),
  slug: z.string(),
  specialty: z.string().nullable().optional(),
  bio: z.string().nullable().optional(),
  weeklySessions: z.number().int().nonnegative(),
})

export type AdminTrainer = z.infer<typeof adminTrainerSchema>

export const adminAccountSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  email: z.string(),
  phone: z.string().nullable().optional(),
  role: adminUserRoleSchema,
  bookingLockedUntil: z.string().nullable().optional(),
  createdAt: z.string(),
  trainerId: z.string().nullable().optional(),
  specialty: z.string().nullable().optional(),
  bio: z.string().nullable().optional(),
})

export type AdminAccount = z.infer<typeof adminAccountSchema>

export interface CreateTrainerPayload {
  mode: 'new' | 'promote'
  memberId?: string | null
  fullName?: string | null
  email?: string | null
  phone?: string | null
  password?: string | null
  specialty: string
  slug?: string | null
  bio?: string | null
}

export interface UpdateTrainerPayload {
  fullName: string
  phone?: string | null
  specialty: string
  slug?: string | null
  bio?: string | null
}

export interface CreateAccountPayload {
  fullName: string
  email: string
  phone?: string | null
  role: 'Member' | 'Trainer' | 'Admin'
  password: string
  specialty?: string | null
  bio?: string | null
}

export interface UpdateAccountPayload {
  fullName: string
  phone?: string | null
  role: 'Member' | 'Trainer' | 'Admin'
  specialty?: string | null
  bio?: string | null
}
