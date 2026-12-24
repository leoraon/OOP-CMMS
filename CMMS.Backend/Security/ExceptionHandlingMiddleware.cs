using System.Text.Json;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.DTOs.Common;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Security;

/// <summary>
/// Middleware xử lý ngoại lệ tập trung:
/// chuyển đổi cây <see cref="CmmsDomainException"/> và lỗi xung đột đồng thời EF Core
/// thành HTTP Status Code + chuẩn <see cref="ApiResponse{T}"/>.
/// </summary>
public sealed class ExceptionHandlingMiddleware(
    RequestDelegate next,
    ILogger<ExceptionHandlingMiddleware> logger,
    IHostEnvironment? env = null)
{
    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await next(context);
        }
        catch (CmmsDomainException ex)
        {
            logger.LogWarning("Domain rule violation [{ErrorCode}] at {Path}: {Message}",
                ex.ErrorCode, context.Request.Path, ex.Message);

            await WriteJsonErrorAsync(context, ex.StatusCode, ex.Message);
        }
        catch (DbUpdateConcurrencyException ex)
        {
            logger.LogWarning(ex, "Optimistic concurrency conflict at {Path}", context.Request.Path);
            await WriteJsonErrorAsync(
                context,
                StatusCodes.Status409Conflict,
                "Dữ liệu vừa được cập nhật bởi phiên làm việc khác. Vui lòng tải lại trước khi lưu.");
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Unhandled exception at {Path}", context.Request.Path);
            var safeMessage = env is null || env.IsDevelopment()
                ? $"Lỗi hệ thống: {ex.Message}"
                : "Đã xảy ra lỗi hệ thống nội bộ. Vui lòng thử lại sau.";
            await WriteJsonErrorAsync(
                context,
                StatusCodes.Status500InternalServerError,
                safeMessage);
        }
    }

    private static async Task WriteJsonErrorAsync(HttpContext context, int statusCode, string message)
    {
        if (context.Response.HasStarted)
            return;

        context.Response.StatusCode = statusCode;
        context.Response.ContentType = "application/json";
        await context.Response.WriteAsync(
            JsonSerializer.Serialize(ApiResponse<object>.Fail(message), JsonSerializerOptions.Web));
    }
}
