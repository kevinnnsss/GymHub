import { z } from 'zod'
import { httpClient } from '@/shared/api/http-client'
import { parseResponse } from '@/shared/api/parse'
import { ApiError } from '@/shared/api/api-error'
import {
  classSessionSchema,
  classTypeSchema,
  sessionListResponseSchema,
  trainerSchema,
  type ClassSession,
  type ClassType,
  type SessionFilterParams,
  type SessionFormValues,
  type SessionListResponse,
  type Trainer,
} from '../model/class-type.schema'
import {
  DEMO_CLASS_TYPES,
  DEMO_TRAINERS,
  INITIAL_DEMO_SESSIONS,
  hasTrainerScheduleConflict,
} from '../model/demo-schedule.data'

// Bộ nhớ tạm dùng khi Backend chưa chạy (Demo mode) để test đầy đủ luồng Mốc 2 trên FE.
let demoSessionsStore: ClassSession[] = structuredClone(INITIAL_DEMO_SESSIONS)

export function resetDemoSessionsStore() {
  demoSessionsStore = structuredClone(INITIAL_DEMO_SESSIONS)
}

function isOfflineNetworkError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 0
}

function filterDemoSessions(filters: SessionFilterParams): SessionListResponse {
  let list = [...demoSessionsStore]
  if (filters.type) {
    list = list.filter(
      (s) => s.classTypeSlug === filters.type || s.classTypeId === filters.type,
    )
  }
  if (filters.trainer) {
    const trainerKey = filters.trainer === 'me' ? 'demo-trainer-1' : filters.trainer
    list = list.filter((s) => s.trainerId === trainerKey)
  }
  if (filters.from) {
    const fromTime = new Date(filters.from).getTime()
    list = list.filter((s) => new Date(s.startsAt).getTime() >= fromTime)
  }
  if (filters.to) {
    const toTime = new Date(filters.to).getTime()
    list = list.filter((s) => new Date(s.startsAt).getTime() <= toTime)
  }
  list.sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
  return { items: list, totalCount: list.length }
}

function demoClassTypes() {
  const upcoming = filterDemoSessions({ from: new Date().toISOString() }).items
  return DEMO_CLASS_TYPES.map(type => {
    const next = upcoming.find(s => s.classTypeId === type.id && s.status === 'Scheduled')
    const nextSchedule = next
      ? new Date(next.startsAt).toLocaleString('vi-VN', {
          weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
        }) + ' – ' + new Date(next.endsAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
      : 'Chưa có lịch sắp tới'
    return { ...type, nextSchedule }
  })
}

export const classesApi = {
  async getClassTypes(allowDemo = true): Promise<ClassType[]> {
    try {
      const res = await httpClient.get('/api/class-types')
      return parseResponse(z.array(classTypeSchema), res.data)
    } catch (error) {
      if (allowDemo && isOfflineNetworkError(error)) {
        return demoClassTypes()
      }
      throw error
    }
  },

  async getTrainers(allowDemo = true): Promise<Trainer[]> {
    try {
      const res = await httpClient.get('/api/trainers')
      return parseResponse(z.array(trainerSchema), res.data)
    } catch (error) {
      if (allowDemo && isOfflineNetworkError(error)) {
        return DEMO_TRAINERS
      }
      throw error
    }
  },

  async getClassTypeBySlug(slug: string): Promise<ClassType | null> {
    try {
      const res = await httpClient.get(`/api/class-types/${encodeURIComponent(slug)}`)
      return parseResponse(classTypeSchema, res.data)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return null
      }
      if (isOfflineNetworkError(error)) {
        return demoClassTypes().find((c) => c.slug === slug) ?? null
      }
      throw error
    }
  },

  async getSessions(filters: SessionFilterParams = {}, allowDemo = true): Promise<SessionListResponse> {
    try {
      const res = await httpClient.get('/api/sessions', { params: filters })
      return parseResponse(sessionListResponseSchema, res.data)
    } catch (error) {
      if (allowDemo && isOfflineNetworkError(error)) {
        return filterDemoSessions(filters)
      }
      throw error
    }
  },

  async createAdminSession(payload: SessionFormValues, allowDemo = true): Promise<ClassSession> {
    try {
      const res = await httpClient.post('/api/admin/sessions', {
        ...payload,
        startsAt: new Date(payload.startsAt).toISOString(),
        endsAt: new Date(payload.endsAt).toISOString(),
      })
      return parseResponse(classSessionSchema, res.data)
    } catch (error) {
      if (!allowDemo || !isOfflineNetworkError(error)) {
        throw error
      }

      const conflict = hasTrainerScheduleConflict(demoSessionsStore, payload)
      if (conflict) {
        throw new ApiError(
          `HLV đã có lịch dạy "${conflict.classTypeName}" bị trùng giờ (QT3).`,
          { status: 409, code: 'CONFLICT' },
        )
      }

      const classType = DEMO_CLASS_TYPES.find((c) => c.id === payload.classTypeId)
      const trainer = DEMO_TRAINERS.find((t) => t.id === payload.trainerId)
      const created: ClassSession = {
        id: `ses-${Date.now()}`,
        classTypeId: payload.classTypeId,
        classTypeName: classType?.name ?? 'Lớp mới',
        classTypeSlug: classType?.slug ?? 'lop-moi',
        trainerId: payload.trainerId,
        trainerName: trainer?.fullName ?? 'HLV',
        room: payload.room,
        startsAt: payload.startsAt,
        endsAt: payload.endsAt,
        capacity: payload.capacity,
        bookedCount: 0,
        status: 'Scheduled',
        roster: [],
      }
      demoSessionsStore = [created, ...demoSessionsStore]
      return created
    }
  },

  async updateAdminSession(id: string, payload: SessionFormValues, allowDemo = true): Promise<ClassSession> {
    try {
      const res = await httpClient.post(`/api/admin/sessions/${encodeURIComponent(id)}/update`, {
        ...payload,
        startsAt: new Date(payload.startsAt).toISOString(),
        endsAt: new Date(payload.endsAt).toISOString(),
      })
      return parseResponse(classSessionSchema, res.data)
    } catch (error) {
      if (!allowDemo || !isOfflineNetworkError(error)) {
        throw error
      }

      const existing = demoSessionsStore.find((s) => s.id === id)
      if (!existing) {
        throw new ApiError('Không tìm thấy buổi lớp cần cập nhật.', {
          status: 404,
          code: 'NOT_FOUND',
        })
      }

      if (payload.capacity < existing.bookedCount) {
        throw new ApiError(
          `Sức chứa mới (${payload.capacity}) không được nhỏ hơn số học viên đã đặt (${existing.bookedCount}).`,
          {
            status: 400,
            code: 'VALIDATION',
            fieldErrors: { capacity: `Phải lớn hơn hoặc bằng ${existing.bookedCount}.` },
          },
        )
      }

      const conflict = hasTrainerScheduleConflict(demoSessionsStore, {
        ...payload,
        excludeSessionId: id,
      })
      if (conflict) {
        throw new ApiError(
          `HLV đã có lịch dạy "${conflict.classTypeName}" bị trùng giờ (QT3).`,
          { status: 409, code: 'CONFLICT' },
        )
      }

      const classType = DEMO_CLASS_TYPES.find((c) => c.id === payload.classTypeId)
      const trainer = DEMO_TRAINERS.find((t) => t.id === payload.trainerId)
      const updated: ClassSession = {
        ...existing,
        classTypeId: payload.classTypeId,
        classTypeName: classType?.name ?? existing.classTypeName,
        classTypeSlug: classType?.slug ?? existing.classTypeSlug,
        trainerId: payload.trainerId,
        trainerName: trainer?.fullName ?? existing.trainerName,
        room: payload.room,
        startsAt: payload.startsAt,
        endsAt: payload.endsAt,
        capacity: payload.capacity,
      }
      demoSessionsStore = demoSessionsStore.map((s) => (s.id === id ? updated : s))
      return updated
    }
  },

  async completeTrainerSession(id: string): Promise<ClassSession> {
    try {
      const res = await httpClient.post(`/api/sessions/${encodeURIComponent(id)}/complete`)
      return parseResponse(classSessionSchema, res.data)
    } catch (error) {
      if (!isOfflineNetworkError(error)) {
        throw error
      }
      const existing = demoSessionsStore.find((s) => s.id === id)
      if (!existing) {
        throw new ApiError('Không tìm thấy buổi lớp.', { status: 404, code: 'NOT_FOUND' })
      }
      const updated: ClassSession = {
        ...existing,
        status: 'Completed',
        roster: existing.roster?.map((item) =>
          item.status === 'Booked' ? { ...item, status: 'NoShow' } : item,
        ),
      }
      demoSessionsStore = demoSessionsStore.map((s) => (s.id === id ? updated : s))
      return updated
    }
  },
}
