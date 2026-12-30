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

## Mốc 4 · QR và điểm danh

Chạy `npm ci`, sau đó `npm run dev`. Mở hai phiên đăng nhập riêng, hội viên tại `/member/qr` và Admin tại `/admin/checkin`. Hai trang yêu cầu API và Redis. Camera cần HTTPS hoặc localhost và quyền truy cập của trình duyệt. Nếu không có camera, chọn Sao chép trên trang hội viên rồi dán vào ô nhập mã của Admin. Mã chỉ dùng một lần, tránh lưu hoặc chia sẻ mã.

Chạy `npm test` và `npm run build` để kiểm tra. Xem thêm [luồng và ảnh demo QR](../gymhub-docs/moc4-qr-checkin.html) và [tài liệu tích hợp Mốc 4 — Người B](../gymhub-docs/moc4-tich-hop-nguoi-b.html).
