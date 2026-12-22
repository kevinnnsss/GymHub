import { useMutation } from '@tanstack/react-query'
import { authApi } from '../api/auth.api'
import { useAuthStore } from '../store/auth.store'
import type { LoginFormValues, RegisterFormValues } from '../model/auth.schema'

export function useLogin() {
  const setSession = useAuthStore((s) => s.setSession)

  return useMutation({
    mutationFn: (payload: LoginFormValues) => authApi.login(payload),
    onSuccess: (data) => {
      setSession(data.user, data.accessToken)
    },
  })
}

export function useRegister() {
  const setSession = useAuthStore((s) => s.setSession)

  return useMutation({
    mutationFn: (payload: Omit<RegisterFormValues, 'confirmPassword'>) =>
      authApi.register(payload),
    onSuccess: (data) => {
      setSession(data.user, data.accessToken)
    },
  })
}
