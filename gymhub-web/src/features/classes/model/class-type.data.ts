export interface ClassTypePreview {
  slug: string
  name: string
  level: string
  durationMin: number
  capacity: number
  trainerName: string
  description: string
  nextSchedule: string
}

/**
 * Dữ liệu mẫu ban đầu cho Mốc 1 — sẽ nối GET /api/class-types và /api/class-types/{slug} ở Mốc 2.
 */
export const SAMPLE_CLASS_TYPES: ClassTypePreview[] = [
  {
    slug: 'yoga-co-ban',
    name: 'Yoga Cơ Bản',
    level: 'Mọi trình độ',
    durationMin: 60,
    capacity: 15,
    trainerName: 'HLV Trần Quốc Bình',
    description:
      'Tập trung kiểm soát hơi thở, kéo giãn cơ và cải thiện tư thế cột sống sau giờ làm việc.',
    nextSchedule: 'Thứ 6 · 18:00 – 19:00',
  },
  {
    slug: 'boxing-the-luc',
    name: 'Boxing Thể Lực',
    level: 'Trung cấp',
    durationMin: 60,
    capacity: 15,
    trainerName: 'HLV Lê Hoàng Nam',
    description:
      'Đốt mỡ toàn thân cường độ cao, luyện phản xạ và sức bền tim mạch cùng bao cát.',
    nextSchedule: 'Thứ 6 · 19:30 – 20:30',
  },
  {
    slug: 'zumba-giam-can',
    name: 'Zumba Giảm Cân',
    level: 'Cơ bản',
    durationMin: 45,
    capacity: 20,
    trainerName: 'HLV Phạm Ngọc Mai',
    description:
      'Nhảy theo nhạc Latin sôi động giúp giải tỏa căng thẳng và đốt năng lượng hiệu quả.',
    nextSchedule: 'Thứ 7 · 08:00 – 08:45',
  },
]
