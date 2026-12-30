import { useLayoutEffect } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { setupInterceptors } from '@/shared/api/interceptors'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute'
import { PublicLayout } from '@/shared/layouts/PublicLayout'
import { RoleLayout } from '@/shared/layouts/RoleLayout'
import { HomePage } from '@/pages/HomePage'
import { ClassesPage } from '@/pages/ClassesPage'
import { ClassDetailPage } from '@/pages/ClassDetailPage'
import { LoginPage } from '@/pages/LoginPage'
import { RegisterPage } from '@/pages/RegisterPage'
import { AdminSessionsPage } from '@/pages/AdminSessionsPage'
import { AdminPlansPage } from '@/pages/AdminPlansPage'
import { AdminPaymentsPage } from '@/pages/AdminPaymentsPage'
import { AdminReportsPage } from '@/pages/AdminReportsPage'
import { AdminTrainersPage } from '@/pages/AdminTrainersPage'
import { AdminAccountsPage } from '@/pages/AdminAccountsPage'
import { TrainerSchedulePage } from '@/pages/TrainerSchedulePage'
import { MemberSchedulePage } from '@/pages/MemberSchedulePage'
import { MemberOverviewPage } from '@/pages/MemberOverviewPage'
import { MemberMembershipsPage } from '@/pages/MemberMembershipsPage'
import { MemberQrPage } from '@/pages/MemberQrPage'
import { AdminCheckInPage } from '@/pages/AdminCheckInPage'
import { NotFoundPage } from '@/pages/NotFoundPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
})

export function App() {
  // Install auth before the first query on a direct visit to a protected page.
  useLayoutEffect(() => {
    return setupInterceptors({
      getAccessToken: () => useAuthStore.getState().accessToken,
      setAccessToken: (token) => useAuthStore.getState().setAccessToken(token),
      onLogout: () => useAuthStore.getState().logout(),
    })
  }, [])

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          {/* Khu vực công khai & xác thực */}
          <Route element={<PublicLayout />}>
            <Route index element={<HomePage />} />
            <Route path="/lop-hoc" element={<ClassesPage />} />
            <Route path="/lop-hoc/:slug" element={<ClassDetailPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>

          {/* Khu vực Member */}
          <Route
            path="/member"
            element={
              <ProtectedRoute allowedRoles={['Member']}>
                <RoleLayout role="Member" />
              </ProtectedRoute>
            }
          >
            <Route index element={<MemberOverviewPage />} />
            <Route path="schedule" element={<MemberSchedulePage />} />
            <Route path="qr" element={<MemberQrPage />} />
            <Route path="memberships" element={<MemberMembershipsPage />} />
          </Route>

          {/* Khu vực Trainer */}
          <Route
            path="/trainer"
            element={
              <ProtectedRoute allowedRoles={['Trainer']}>
                <RoleLayout role="Trainer" />
              </ProtectedRoute>
            }
          >
            <Route path="schedule" element={<TrainerSchedulePage />} />
          </Route>

          {/* Khu vực Admin */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['Admin']}>
                <RoleLayout role="Admin" />
              </ProtectedRoute>
            }
          >
            <Route path="checkin" element={<AdminCheckInPage />} />
            <Route path="plans" element={<AdminPlansPage />} />
            <Route path="payments" element={<AdminPaymentsPage />} />
            <Route path="sessions" element={<AdminSessionsPage />} />
            <Route path="trainers" element={<AdminTrainersPage />} />
            <Route path="accounts" element={<AdminAccountsPage />} />
            <Route path="reports" element={<AdminReportsPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
