import { z } from 'zod'

export const USER_ROLES = ['Member', 'Trainer', 'Admin'] as const
export type UserRole = (typeof USER_ROLES)[number]

export const userSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  email: z.email(),
  role: z.enum(USER_ROLES),
  bookingLockedUntil: z.string().nullable().optional(),
})

export type User = z.infer<typeof userSchema>

export const authResponseSchema = z.object({
  accessToken: z.string().min(1),
  user: userSchema,
})

export type AuthResponse = z.infer<typeof authResponseSchema>

export const loginSchema = z.object({
  email: z.email('Email không đúng định dạng.'),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự.'),
})

export type LoginFormValues = z.infer<typeof loginSchema>

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Họ tên tối thiểu 2 ký tự.'),
    email: z.email('Email không đúng định dạng.'),
    password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự.'),
    confirmPassword: z.string().min(6, 'Vui lòng nhập lại mật khẩu.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Mật khẩu nhập lại không khớp.',
  })

export type RegisterFormValues = z.infer<typeof registerSchema>
