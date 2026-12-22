import type { z } from 'zod'
import { ApiError } from './api-error'

/**
 * Kiểm tra dữ liệu JSON từ backend bằng Zod schema.
 * Nếu backend trả sai kiểu dữ liệu → ném ApiError chuẩn thay vì làm vỡ giao diện.
 */
export function parseResponse<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data)
  if (!result.success) {
    throw new ApiError('Dữ liệu máy chủ trả về không đúng định dạng.', {
      status: 500,
      code: 'INVALID_RESPONSE',
    })
  }
  return result.data
}
