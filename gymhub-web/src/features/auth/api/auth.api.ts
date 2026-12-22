import { httpClient } from '@/shared/api/http-client'
import { parseResponse } from '@/shared/api/parse'
import {
  authResponseSchema,
  type AuthResponse,
  type LoginFormValues,
  type RegisterFormValues,
} from '../model/auth.schema'

export const authApi = {
  async login(payload: LoginFormValues): Promise<AuthResponse> {
    const res = await httpClient.post('/api/auth/login', payload)
    return parseResponse(authResponseSchema, res.data)
  },

  async register(payload: Omit<RegisterFormValues, 'confirmPassword'>): Promise<AuthResponse> {
    const res = await httpClient.post('/api/auth/register', payload)
    return parseResponse(authResponseSchema, res.data)
  },
}
