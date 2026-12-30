# GymHub Backend API (`gymhub-api`)

Nền tảng Backend cho đồ án 3 môn (**IN4211 · IN4533 · IN4529**) — xây dựng theo kiến trúc **Clean Architecture 4 tầng** trên **.NET 10**, **EF Core 10 (Code First)** và **PostgreSQL 18**.

## 1. Cấu trúc dự án

- `GymHub.Domain` — Thực thể nghiệp vụ (`Member`, `RefreshToken`, `MembershipPlan`, `Membership`, `Trainer`, `ClassType`, `ClassSession`, `Booking`, `CheckIn`), `Enums` và `DomainException` (không phụ thuộc framework).
- `GymHub.Application` — DTOs, Interfaces và `AuthService` (đăng ký, đăng nhập 3 vai trò, xoay vòng Refresh Token, phát hiện tái sử dụng token đã thu hồi).
- `GymHub.Infrastructure` — `GymHubDbContext`, EF Core Migrations, Repositories, `Argon2PasswordHasher` (**Argon2id**), `JwtTokenGenerator` (Access Token 15 phút + Refresh Token 7 ngày) và `GymHubDataSeeder`.
- `GymHub.API` — `AuthController` (chỉ dùng `GET` / `POST`), `ProblemDetails` Exception Handler, **Rate Limit 5 lần/phút/IP** trên `/api/auth/login`, CORS cho phép `HttpOnly` Cookie ở cổng `:8080`, ghi log theo ngày (`logs/gymhub-YYYYMMDD.log`).
- `GymHub.Tests` — Kiểm thử đơn vị với **xUnit + Moq**.

## 2. Chạy Migration trên PostgreSQL trống & Khởi động API

1. Tạo file `GymHub.API/appsettings.Development.json` (đã được `.gitignore` bảo vệ mật khẩu):
   ```json
   {
     "ConnectionStrings": {
       "Default": "Host=localhost;Port=5432;Database=gymhub;Username=postgres;Password=<MAT_KHAU_POSTGRES>"
     },
     "Jwt": {
       "Issuer": "GymHub.API",
       "Audience": "GymHub.Web",
       "SigningKey": "GymHub_Dev_SigningKey_2026_DTHU_CleanArch_Secret_Key_99!",
       "AccessTokenMinutes": 15,
       "RefreshTokenDays": 7
     },
     "Database": {
       "SeedOnStartup": true
     }
   }
   ```

2. Áp dụng Migration lên PostgreSQL:
   ```powershell
   dotnet tool restore
   $env:GYMHUB_DB = "Host=localhost;Port=5432;Database=gymhub;Username=postgres;Password=<MAT_KHAU_POSTGRES>"
   dotnet tool run dotnet-ef database update --project GymHub.Infrastructure --startup-project GymHub.API
   ```

3. Chạy API ở cổng `http://localhost:8080` (khớp mặc định với `gymhub-web`):
   ```powershell
   dotnet run --project GymHub.API
   ```

4. Chạy Unit Test (`xUnit + Moq`):
   ```powershell
   dotnet test
   ```

5. Kiểm thử Mốc 3 với PostgreSQL thật, chạy từ thư mục `GymHub/gymhub-api`. Dùng tài khoản PostgreSQL có quyền tạo database. Mỗi ca tự tạo database riêng, chạy migration và dọn database đó khi kết thúc.

   ```powershell
   $env:GYMHUB_TEST_POSTGRES = $env:GYMHUB_DB  # Chuỗi kết nối đã thiết lập ở bước 2
   dotnet test GymHub.slnx
   ```

   Các ca đặt lớp nằm trong `GymHub.Tests/Bookings/BookingWorkflowTests.cs`. Khi thiếu `GYMHUB_TEST_POSTGRES`, xUnit ghi các ca PostgreSQL là skipped. Để chạy riêng nhóm này, thêm `--filter FullyQualifiedName~BookingWorkflowTests`.

   Giao diện hội viên nằm ở `/member/schedule`. Từ thư mục `GymHub/gymhub-web`, chạy `npm test -- --maxWorkers=2` để kiểm thử, hoặc `npm run dev` để mở ứng dụng.

## 3. Tài khoản mẫu 3 vai trò (Seed tự động bằng Argon2id)

| Vai trò | Email | Mật khẩu | Màn hình đích trên `gymhub-web` |
| :--- | :--- | :--- | :--- |
| **Member** | `an.nguyen@gymhub.vn` | `GymHub@123` | `/member` |
| **Trainer** | `huong@gymhub.vn` | `GymHub@123` | `/trainer/schedule` |
| **Admin** | `admin@gymhub.vn` | `GymHub@123` | `/admin/checkin` |

## Mốc 4 · QR vào cổng

Từ thư mục GymHub, chạy `docker compose up -d redis` hoặc dùng Redis 7 trở lên tại localhost:6379. Nếu chạy khác cổng, đặt `ConnectionStrings__Redis` cho API. PostgreSQL vẫn được cấu hình riêng. Không cần tạo thêm bảng khi đã áp dụng đầy đủ migrations mốc 3.

Member gọi `GET /api/me/entry-qr`. Admin gửi `POST /api/check-ins` với JSON `{"token":"…"}`. Mỗi mã dùng một lần trong 60 giây. Khi Redis gián đoạn, tạo lại mã sau khi kết nối phục hồi. Mã mới không thu hồi các mã khác chưa hết hạn.

Chạy `dotnet test GymHub.slnx` trong gymhub-api. Đặt `GYMHUB_TEST_REDIS` đến Redis thử nghiệm và `GYMHUB_TEST_POSTGRES` đến máy chủ PostgreSQL thử nghiệm có quyền CREATEDB để bật test tích hợp. Mỗi ca PostgreSQL dùng một database tạm riêng.

### Tích hợp Mốc 4 · Người B (Lịch, Hàng chờ, Email & QR)

- `BookingService.Cancel` tự động gọi `IWaitlistService.PromoteNextFromWaitlistAsync` ngay sau khi một lượt `Booked` được huỷ hợp lệ (≥ 2 giờ, QT4), phát sự kiện `WaitlistPromoted` để Worker gửi đúng 1 email theo `EventId`.
- Đã loại bỏ các route trùng giữa `BookingsController` và `CatalogControllers`, đồng bộ ngày hiệu lực gói tập (QT1) theo múi giờ Việt Nam `+07:00`.
- Xem chi tiết kiểm thử tích hợp và kịch bản demo tại [gymhub-docs/moc4-tich-hop-nguoi-b.html](../gymhub-docs/moc4-tich-hop-nguoi-b.html).
