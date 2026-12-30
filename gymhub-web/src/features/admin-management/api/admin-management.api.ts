import { z } from 'zod'
import { httpClient } from '@/shared/api/http-client'
import { parseResponse } from '@/shared/api/parse'
import {
  adminAccountSchema,
  adminTrainerSchema,
  type AdminAccount,
  type AdminTrainer,
  type CreateAccountPayload,
  type CreateTrainerPayload,
  type UpdateAccountPayload,
  type UpdateTrainerPayload,
} from '../model/admin-management.schema'

export const adminManagementApi = {
  async getTrainers(): Promise<AdminTrainer[]> {
    const res = await httpClient.get('/api/admin/trainers')
    return parseResponse(z.array(adminTrainerSchema), res.data)
  },

  async createTrainer(payload: CreateTrainerPayload): Promise<AdminTrainer> {
    const res = await httpClient.post('/api/admin/trainers', payload)
    return parseResponse(adminTrainerSchema, res.data)
  },

  async updateTrainer(trainerId: string, payload: UpdateTrainerPayload): Promise<AdminTrainer> {
    const res = await httpClient.post(
      `/api/admin/trainers/${encodeURIComponent(trainerId)}/update`,
      payload,
    )
    return parseResponse(adminTrainerSchema, res.data)
  },

  async getAccounts(): Promise<AdminAccount[]> {
    const res = await httpClient.get('/api/admin/accounts')
    return parseResponse(z.array(adminAccountSchema), res.data)
  },

  async createAccount(payload: CreateAccountPayload): Promise<AdminAccount> {
    const res = await httpClient.post('/api/admin/accounts', payload)
    return parseResponse(adminAccountSchema, res.data)
  },

  async updateAccount(accountId: string, payload: UpdateAccountPayload): Promise<AdminAccount> {
    const res = await httpClient.post(
      `/api/admin/accounts/${encodeURIComponent(accountId)}/update`,
      payload,
    )
    return parseResponse(adminAccountSchema, res.data)
  },

  async updateBookingLock(
    accountId: string,
    payload: { lock: boolean; days?: number },
  ): Promise<AdminAccount> {
    const res = await httpClient.post(
      `/api/admin/accounts/${encodeURIComponent(accountId)}/booking-lock`,
      payload,
    )
    return parseResponse(adminAccountSchema, res.data)
  },

  async resetPassword(accountId: string, newPassword: string): Promise<void> {
    await httpClient.post(
      `/api/admin/accounts/${encodeURIComponent(accountId)}/reset-password`,
      { newPassword },
    )
  },
}
