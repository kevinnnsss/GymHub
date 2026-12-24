import type { AxiosError } from 'axios'

export type ApiErrorCode =
  | 'VALIDATION'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'SESSION_FULL'
  | 'GONE'
  | 'RATE_LIMITED'
  | 'INVALID_RESPONSE'
  | 'NETWORK'
  | 'SERVER'
  | 'UNKNOWN'

export type FieldErrors = Record<string, string>

interface ProblemDetails {
  code?: string
  title?: string
  detail?: string
  message?: string
  errors?: Record<string, string[] | string>
}

export class ApiError extends Error {
  readonly status: number
  readonly code: ApiErrorCode
  readonly fieldErrors: FieldErrors

  constructor(
    message: string,
    options: { status?: number; code?: ApiErrorCode; fieldErrors?: FieldErrors } = {},
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = options.status ?? 0
    this.code = options.code ?? 'UNKNOWN'
    this.fieldErrors = options.fieldErrors ?? {}
  }
}

function statusToCode(status: number): ApiErrorCode {
  switch (status) {
    case 400:
    case 422:
      return 'VALIDATION'
    case 401:
      return 'UNAUTHORIZED'
    case 403:
      return 'FORBIDDEN'
    case 404:
      return 'NOT_FOUND'
    case 409:
      return 'CONFLICT'
    case 410:
      return 'GONE'
    case 429:
      return 'RATE_LIMITED'
    default:
      return status >= 500 ? 'SERVER' : 'UNKNOWN'
  }
}

function defaultMessageForStatus(status: number): string {
  switch (status) {
    case 400:
      return 'Dữ liệu gửi lên không hợp lệ.'
    case 401:
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    case 403:
      return 'Bạn không có quyền thực hiện thao tác này.'
    case 404:
      return 'Không tìm thấy dữ liệu yêu cầu.'
    case 409:
      return 'Xung đột dữ liệu (lớp đã đủ chỗ hoặc trùng lịch).'
    case 410:
      return 'Mã QR đã hết hạn hoặc đã được sử dụng.'
    case 429:
      return 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.'
    default:
      return status >= 500
        ? 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau.'
        : 'Đã xảy ra lỗi không xác định.'
  }
}

export function toApiError(status: number, body?: unknown): ApiError {
  const problem = (body && typeof body === 'object' ? body : {}) as ProblemDetails
  const code = status === 409 && problem.code === 'SESSION_FULL' ? 'SESSION_FULL' : statusToCode(status)
  const fieldErrors: FieldErrors = {}

  if (problem.errors && typeof problem.errors === 'object') {
    for (const [key, val] of Object.entries(problem.errors)) {
      if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'string') {
        fieldErrors[key] = val[0]
      } else if (typeof val === 'string') {
        fieldErrors[key] = val
      }
    }
  }

  const serverMessage =
    status >= 500
      ? defaultMessageForStatus(status)
      : problem.detail || problem.message || problem.title || defaultMessageForStatus(status)

  return new ApiError(serverMessage, { status, code, fieldErrors })
}

export function normalizeAxiosError(error: unknown): ApiError {
  if (error instanceof ApiError) return error

  const axiosErr = error as AxiosError | undefined
  if (axiosErr?.response) {
    return toApiError(axiosErr.response.status, axiosErr.response.data)
  }

  if (axiosErr?.code === 'ECONNABORTED') {
    return new ApiError('Kết nối máy chủ quá thời gian chờ. Vui lòng thử lại.', {
      status: 0,
      code: 'NETWORK',
    })
  }

  return new ApiError('Không thể kết nối tới máy chủ. Kiểm tra mạng hoặc backend.', {
    status: 0,
    code: 'NETWORK',
  })
}
