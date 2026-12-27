import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { classesApi } from '../api/classes.api'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { reportsKeys } from '@/features/reports/hooks/use-reports'
import type { SessionFilterParams, SessionFormValues } from '../model/class-type.schema'

export const classKeys = {
  allTypes: ['class-types'] as const,
  typeBySlug: (slug: string) => ['class-types', slug] as const,
  trainers: ['trainers'] as const,
  sessions: (filters: SessionFilterParams) => ['sessions', filters] as const,
  allSessions: ['sessions'] as const,
}

export function useClassTypes() {
  return useQuery({
    queryKey: classKeys.allTypes,
    queryFn: () => classesApi.getClassTypes(),
  })
}

export function useTrainers() {
  return useQuery({
    queryKey: classKeys.trainers,
    queryFn: () => classesApi.getTrainers(),
  })
}

export function useClassTypeBySlug(slug: string | undefined) {
  return useQuery({
    queryKey: classKeys.typeBySlug(slug ?? ''),
    queryFn: () => classesApi.getClassTypeBySlug(slug ?? ''),
    enabled: Boolean(slug),
  })
}

export function useSessions(filters: SessionFilterParams = {}) {
  const userId = useAuthStore(s => s.user?.id)
  return useQuery({
    queryKey: filters.trainer === 'me' ? [...classKeys.sessions(filters), userId] : classKeys.sessions(filters),
    queryFn: () => classesApi.getSessions(filters),
  })
}

export function useCreateSession() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: SessionFormValues) => classesApi.createAdminSession(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: classKeys.allSessions })
    },
  })
}

export function useUpdateSession() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: SessionFormValues }) =>
      classesApi.updateAdminSession(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: classKeys.allSessions })
    },
  })
}

export function useCompleteTrainerSession() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => classesApi.completeTrainerSession(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: classKeys.allSessions })
      void queryClient.invalidateQueries({ queryKey: reportsKeys.attendance })
    },
  })
}
