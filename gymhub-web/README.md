# GymHub Web (Front End — IN4529)

Ứng dụng Front End cho đề tài **GymHub – Quản lý phòng tập & đặt lớp thể dục** (đồ án chung 3 môn IN4211 · IN4533 · IN4529).

## Công nghệ sử dụng
- **Vite + React 19 + TypeScript (`strict`)**
- **React Router** (`PublicLayout`, `RoleLayout` với `<Outlet />`, `ProtectedRoute`, xử lý 404 theo slug)
- **Tailwind CSS v4 + shadcn/ui** (`components.json` đã cấu hình sẵn để thêm component bằng `npx shadcn@latest add ...`)
- **React Hook Form + Zod 4** (validate form & kiểm tra response API)
- **TanStack Query v5 + Axios (1 instance + interceptor refresh token) + Zustand**

## Chạy dự án
```bash
npm install
npm run dev
```

## Kiểm tra chất lượng
```bash
npm run typecheck
npm run lint
npm run build
```
