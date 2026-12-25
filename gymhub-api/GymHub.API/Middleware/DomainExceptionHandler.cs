using GymHub.Domain.Exceptions;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace GymHub.API.Middleware;

public sealed class DomainExceptionHandler(ILogger<DomainExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        var (statusCode, title) = exception switch
        {
            UnauthorizedDomainException => (StatusCodes.Status401Unauthorized, "Chưa xác thực"),
            ForbiddenDomainException => (StatusCodes.Status403Forbidden, "Không có quyền truy cập"),
            NotFoundDomainException => (StatusCodes.Status404NotFound, "Không tìm thấy dữ liệu"),
            ConflictException => (StatusCodes.Status409Conflict, "Xung đột dữ liệu"),
            DomainException => (StatusCodes.Status400BadRequest, "Dữ liệu hoặc thao tác không hợp lệ"),
            _ => (StatusCodes.Status500InternalServerError, "Lỗi hệ thống")
        };

        if (statusCode >= 500)
        {
            logger.LogError(exception, "Unhandled exception on {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);
        }
        else
        {
            logger.LogWarning("Domain error ({Status}) on {Method} {Path}: {Message}",
                statusCode, httpContext.Request.Method, httpContext.Request.Path, exception.Message);
        }

        var problem = new ProblemDetails
        {
            Status = statusCode,
            Title = title,
            Detail = statusCode >= 500
                ? "Máy chủ đang gặp sự cố. Vui lòng thử lại sau."
                : exception.Message,
            Instance = httpContext.Request.Path
        };

        httpContext.Response.StatusCode = statusCode;
        if (exception is SessionFullException)
            problem.Extensions["code"] = "SESSION_FULL";
        await httpContext.Response.WriteAsJsonAsync(problem, cancellationToken);
        return true;
    }
}
