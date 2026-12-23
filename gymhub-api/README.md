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

## 3. Tài khoản mẫu 3 vai trò (Seed tự động bằng Argon2id)

| Vai trò | Email | Mật khẩu | Màn hình đích trên `gymhub-web` |
| :--- | :--- | :--- | :--- |
| **Member** | `an.nguyen@gymhub.vn` | `GymHub@123` | `/member` |
| **Trainer** | `huong@gymhub.vn` | `GymHub@123` | `/trainer/schedule` |
| **Admin** | `admin@gymhub.vn` | `GymHub@123` | `/admin/checkin` |
