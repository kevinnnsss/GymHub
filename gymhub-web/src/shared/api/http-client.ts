import axios from 'axios'
import { env } from '@/shared/config/env'

/**
 * Axios instance duy nhất cho toàn bộ ứng dụng GymHub.
 * Mọi feature đều import từ đây — không tạo axios.create() thứ hai.
 */
export const httpClient = axios.create({
  baseURL: env.API_URL,
  timeout: 10_000,
  withCredentials: true, // Gửi kèm HttpOnly cookie chứa Refresh Token
  headers: {
    'Content-Type': 'application/json',
  },
})
