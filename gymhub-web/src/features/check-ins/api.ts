import { httpClient } from '@/shared/api/http-client'
import { z } from 'zod'

const qr = z.object({ token: z.string().regex(/^[\da-f]{64}$/i), expiresAt: z.string().datetime({ offset: true }) })
const result = z.object({
  memberName: z.string(), bookingUpdated: z.boolean(), alreadyCheckedIn: z.boolean(),
  className: z.string().nullable(), checkedInAt: z.string(), message: z.string(),
})
export type ScanResult = z.infer<typeof result>
export async function issueQr({ signal }: { signal: AbortSignal }) {
  return qr.parse((await httpClient.get('/api/me/entry-qr', { signal })).data)
}
export async function scan(token: string) {
  return result.parse((await httpClient.post('/api/check-ins', { token })).data)
}
