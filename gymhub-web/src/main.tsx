import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './app/App'
import { httpClient } from './shared/api/http-client'
import { authResponseSchema } from './features/auth/model/auth.schema'
import { useAuthStore } from './features/auth/store/auth.store'

async function restoreSession() {
  if (!sessionStorage.getItem('gymhub-restore-session')) return
  try {
    const response = await httpClient.post('/api/auth/refresh')
    const { user, accessToken } = authResponseSchema.parse(response.data)
    useAuthStore.getState().setSession(user, accessToken)
  } catch {
    useAuthStore.getState().logout()
  }
}

void restoreSession().then(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
))
