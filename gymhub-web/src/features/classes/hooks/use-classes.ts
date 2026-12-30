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

export function useClassTypes(allowDemo = true) {
  return useQuery({
    queryKey: [...classKeys.allTypes, allowDemo],
    queryFn: () => classesApi.getClassTypes(allowDemo),
    refetchInterval: 30_000,
  })
}

export function useUpcomingClassSessions(slug: string | undefined) {
  return useQuery({
    queryKey: [...classKeys.allSessions, 'upcoming', slug],
    queryFn: () => classesApi.getSessions({ type: slug, from: new Date().toISOString() }),
    enabled: Boolean(slug),
    refetchInterval: 30_000,
  })
}

export function useTrainers(allowDemo = true) {
  return useQuery({
    queryKey: [...classKeys.trainers, allowDemo],
    queryFn: () => classesApi.getTrainers(allowDemo),
  })
}

export function useClassTypeBySlug(slug: string | undefined) {
  return useQuery({
    queryKey: classKeys.typeBySlug(slug ?? ''),
    queryFn: () => classesApi.getClassTypeBySlug(slug ?? ''),
    enabled: Boolean(slug),
  })
}

export function useSessions(filters: SessionFilterParams = {}, allowDemo = true) {
  const userId = useAuthStore(s => s.user?.id)
  return useQuery({
    queryKey: [...classKeys.sessions(filters), allowDemo, filters.trainer === 'me' ? userId : null],
    queryFn: () => classesApi.getSessions(filters, allowDemo),
    refetchInterval: allowDemo ? false : 5000,
  })
}

export function useCreateSession() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: SessionFormValues) => classesApi.createAdminSession(payload, false),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: classKeys.allSessions })
    },
  })
}

export function useUpdateSession() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: SessionFormValues }) =>
      classesApi.updateAdminSession(id, payload, false),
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
