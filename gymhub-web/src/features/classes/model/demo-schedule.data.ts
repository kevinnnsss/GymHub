import { SAMPLE_CLASS_TYPES } from './class-type.data'
import type { ClassSession, ClassType, Trainer } from './class-type.schema'

export const DEMO_CLASS_TYPES: ClassType[] = SAMPLE_CLASS_TYPES.map((item, idx) => ({
  id: `ct-${idx + 1}`,
  ...item,
}))

export const DEMO_TRAINERS: Trainer[] = [
  { id: 'demo-trainer-1', fullName: 'HLV Trần Quốc Bình', specialty: 'Yoga & Phục hồi' },
  { id: 'demo-trainer-2', fullName: 'HLV Lê Hoàng Nam', specialty: 'Boxing & HIIT' },
  { id: 'demo-trainer-3', fullName: 'HLV Phạm Ngọc Mai', specialty: 'Zumba & Cardio' },
]

function demoTime(daysAhead: number, hour: number, minute = 0) {
  const date = new Date()
  date.setDate(date.getDate() + daysAhead)
  date.setHours(hour, minute, 0, 0)
  return date.toISOString()
}

export const INITIAL_DEMO_SESSIONS: ClassSession[] = [
  {
    id: 'ses-101',
    classTypeId: 'ct-1',
    classTypeName: 'Yoga Cơ Bản',
    classTypeSlug: 'yoga-co-ban',
    trainerId: 'demo-trainer-1',
    trainerName: 'HLV Trần Quốc Bình',
    room: 'Studio Yoga 1',
    startsAt: demoTime(0, 18, 0),
    endsAt: demoTime(0, 19, 0),
    capacity: 15,
    bookedCount: 14,
    status: 'Scheduled',
    roster: [
      { bookingId: 'bk-1', memberId: 'demo-member-1', memberName: 'Nguyễn Minh An', status: 'Booked' },
      { bookingId: 'bk-2', memberId: 'demo-member-2', memberName: 'Trần Phước Sang', status: 'CheckedIn' },
      { bookingId: 'bk-3', memberId: 'demo-member-3', memberName: 'Nguyễn Quốc Lợi', status: 'Booked' },
    ],
  },
  {
    id: 'ses-102',
    classTypeId: 'ct-2',
    classTypeName: 'Boxing Thể Lực',
    classTypeSlug: 'boxing-the-luc',
    trainerId: 'demo-trainer-2',
    trainerName: 'HLV Lê Hoàng Nam',
    room: 'Phòng Boxing B',
    startsAt: demoTime(0, 19, 30),
    endsAt: demoTime(0, 20, 30),
    capacity: 15,
    bookedCount: 15,
    status: 'Scheduled',
    roster: [
      { bookingId: 'bk-4', memberId: 'demo-member-1', memberName: 'Nguyễn Minh An', status: 'Booked' },
      { bookingId: 'bk-5', memberId: 'demo-member-4', memberName: 'Lê Thanh Tâm', status: 'Waitlisted' },
    ],
  },
  {
    id: 'ses-103',
    classTypeId: 'ct-3',
    classTypeName: 'Zumba Giảm Cân',
    classTypeSlug: 'zumba-giam-can',
    trainerId: 'demo-trainer-3',
    trainerName: 'HLV Phạm Ngọc Mai',
    room: 'Studio Dance 2',
    startsAt: demoTime(1, 8, 0),
    endsAt: demoTime(1, 8, 45),
    capacity: 20,
    bookedCount: 11,
    status: 'Scheduled',
    roster: [
      { bookingId: 'bk-6', memberId: 'demo-member-2', memberName: 'Trần Phước Sang', status: 'Booked' },
    ],
  },
  {
    id: 'ses-104',
    classTypeId: 'ct-1',
    classTypeName: 'Yoga Cơ Bản',
    classTypeSlug: 'yoga-co-ban',
    trainerId: 'demo-trainer-1',
    trainerName: 'HLV Trần Quốc Bình',
    room: 'Studio Yoga 1',
    startsAt: demoTime(1, 9, 0),
    endsAt: demoTime(1, 10, 0),
    capacity: 15,
    bookedCount: 8,
    status: 'Scheduled',
    roster: [
      { bookingId: 'bk-7', memberId: 'demo-member-1', memberName: 'Nguyễn Minh An', status: 'CheckedIn' },
      { bookingId: 'bk-8', memberId: 'demo-member-3', memberName: 'Nguyễn Quốc Lợi', status: 'Booked' },
    ],
  },
]

/**
 * Kiểm tra QT3: một HLV không được xếp dạy 2 buổi giao giờ nhau [startsAt, endsAt).
 * Hai buổi nối đuôi (vd 18:00-19:00 và 19:00-20:00) được phép.
 */
export function hasTrainerScheduleConflict(
  sessions: ClassSession[],
  candidate: {
    trainerId: string
    startsAt: string
    endsAt: string
    excludeSessionId?: string
  },
): ClassSession | undefined {
  const newStart = new Date(candidate.startsAt).getTime()
  const newEnd = new Date(candidate.endsAt).getTime()

  return sessions.find((s) => {
    if (s.status === 'Cancelled') return false
    if (candidate.excludeSessionId && s.id === candidate.excludeSessionId) return false
    if (s.trainerId !== candidate.trainerId) return false

    const sStart = new Date(s.startsAt).getTime()
    const sEnd = new Date(s.endsAt).getTime()
    return newStart < sEnd && newEnd > sStart
  })
}
