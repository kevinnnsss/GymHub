import { z } from 'zod'

export const classTypeSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  level: z.string().default('Mọi trình độ'),
  durationMin: z.number().int().positive().default(60),
  capacity: z.number().int().positive().default(15),
  trainerName: z.string().default('Đang cập nhật'),
  description: z.string().default(''),
  nextSchedule: z.string().default('Đang cập nhật'),
})

export type ClassType = z.infer<typeof classTypeSchema>

export const trainerSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  specialty: z.string().default(''),
})

export type Trainer = z.infer<typeof trainerSchema>

export const rosterStatusSchema = z.enum(['Booked', 'CheckedIn', 'NoShow', 'Waitlisted', 'Cancelled'])
export type RosterStatus = z.infer<typeof rosterStatusSchema>

export const sessionRosterItemSchema = z.object({
  bookingId: z.string(),
  memberId: z.string(),
  memberName: z.string(),
  status: rosterStatusSchema,
})

export type SessionRosterItem = z.infer<typeof sessionRosterItemSchema>

export const classSessionSchema = z.object({
  id: z.string(),
  classTypeId: z.string(),
  classTypeName: z.string(),
  classTypeSlug: z.string(),
  trainerId: z.string(),
  trainerName: z.string(),
  room: z.string().default('Phòng Studio A'),
  startsAt: z.string(),
  endsAt: z.string(),
  capacity: z.number().int().positive(),
  bookedCount: z.number().int().nonnegative(),
  status: z.enum(['Scheduled', 'Completed', 'Cancelled']).default('Scheduled'),
  roster: z.array(sessionRosterItemSchema).optional(),
})

export type ClassSession = z.infer<typeof classSessionSchema>

export const sessionListResponseSchema = z.object({
  items: z.array(classSessionSchema),
  totalCount: z.number().int().nonnegative(),
})

export type SessionListResponse = z.infer<typeof sessionListResponseSchema>

export const sessionFormSchema = z
  .object({
    classTypeId: z.string().min(1, 'Vui lòng chọn loại lớp.'),
    trainerId: z.string().min(1, 'Vui lòng chọn huấn luyện viên.'),
    room: z.string().trim().min(2, 'Tên phòng tối thiểu 2 ký tự.'),
    startsAt: z.string().min(1, 'Vui lòng chọn thời gian bắt đầu.'),
    endsAt: z.string().min(1, 'Vui lòng chọn thời gian kết thúc.'),
    capacity: z.coerce
      .number()
      .int('Sức chứa phải là số nguyên.')
      .min(1, 'Sức chứa tối thiểu 1 học viên.')
      .max(100, 'Sức chứa tối đa 100 học viên.'),
  })
  .refine(
    (data) => {
      const start = new Date(data.startsAt).getTime()
      const end = new Date(data.endsAt).getTime()
      return Number.isFinite(start) && Number.isFinite(end) && end > start
    },
    {
      path: ['endsAt'],
      message: 'Thời gian kết thúc phải sau thời gian bắt đầu.',
    },
  )

export type SessionFormValues = z.infer<typeof sessionFormSchema>

export interface SessionFilterParams {
  from?: string
  to?: string
  type?: string
  trainer?: string
  page?: number
}
