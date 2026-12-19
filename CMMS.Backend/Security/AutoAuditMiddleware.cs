using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using CMMS.Backend.Helpers;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Security;

/// <summary>
/// Middleware tự động ghi nhận 100% thao tác ghi dữ liệu (POST/PUT/PATCH/DELETE)
/// thành công trên API kèm địa chỉ IP và phân loại nguồn LAN / Internet,
/// đảm bảo không bỏ sót thao tác thay đổi dữ liệu nào từ xa.
/// </summary>
public sealed class AutoAuditMiddleware(RequestDelegate next, ILogger<AutoAuditMiddleware> logger)
{
    private const int MaxCapturedBodyChars = 3000;
    private static readonly string[] SensitiveKeys = ["matkhau", "password", "token", "secret", "hash"];

    public async Task InvokeAsync(HttpContext context)
    {
        var path = context.Request.Path;
        if (!path.StartsWithSegments("/api", StringComparison.OrdinalIgnoreCase))
        {
            await next(context);
            return;
        }

        var (ip, nguon) = ClientNetworkHelper.Resolve(context);
        context.Response.OnStarting(() =>
        {
            context.Response.Headers["X-CMMS-Network-Source"] = nguon;
            return Task.CompletedTask;
        });

        var method = context.Request.Method;
        bool isMutation = HttpMethods.IsPost(method)
            || HttpMethods.IsPut(method)
            || HttpMethods.IsPatch(method)
            || HttpMethods.IsDelete(method);

        if (!isMutation)
        {
            await next(context);
            return;
        }

        string payloadSummary = await CaptureRequestSummaryAsync(context.Request);

        await next(context);

        if (context.Response.StatusCode is < 200 or >= 300)
            return;

        if (context.Items.ContainsKey("AuditWritten"))
            return;

        try
        {
            var audit = context.RequestServices.GetRequiredService<AuditLogHelper>();
            int? taiKhoanId = context.User.GetTaiKhoanId() is var tkId && tkId > 0 ? tkId : null;
            var (loaiThaoTac, target) = MapAuditMetadata(path.Value ?? "/api");

            var detail = string.IsNullOrWhiteSpace(payloadSummary)
                ? $"[{nguon} | {ip ?? "N/A"}] {method} {path.Value}"
                : $"[{nguon} | {ip ?? "N/A"}] {method} {path.Value} | Dữ liệu: {payloadSummary}";

            await audit.WriteAsync(taiKhoanId, loaiThaoTac, target, detail);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Không thể ghi nhận AutoAudit cho {Method} {Path}", method, path.Value);
        }
    }

    private static async Task<string> CaptureRequestSummaryAsync(HttpRequest request)
    {
        try
        {
            if (request.HasFormContentType)
            {
                var form = await request.ReadFormAsync();
                if (form.Files.Count == 0) return "[Form data]";
                return "Files: " + string.Join(", ", form.Files.Select(f => $"{f.FileName} ({f.Length}B)"));
            }

            if (request.ContentLength == 0)
                return string.Empty;

            request.EnableBuffering();
            using var reader = new StreamReader(request.Body, Encoding.UTF8, detectEncodingFromByteOrderMarks: false, bufferSize: 1024, leaveOpen: true);
            var raw = await reader.ReadToEndAsync();
            request.Body.Position = 0;

            if (string.IsNullOrWhiteSpace(raw))
                return string.Empty;

            var masked = MaskSensitiveJson(raw.Trim());
            return masked.Length > MaxCapturedBodyChars
                ? masked[..MaxCapturedBodyChars] + "..."
                : masked;
        }
        catch (Exception ex)
        {
            logger.LogDebug(ex, "Could not capture request body for audit trail at {Path}.", request.Path);
            if (request.Body.CanSeek) request.Body.Position = 0;
            return string.Empty;
        }
    }

    private string MaskSensitiveJson(string raw)
    {
        try
        {
            var node = JsonNode.Parse(raw);
            if (node == null) return raw;
            RedactNode(node);
            return node.ToJsonString();
        }
        catch (JsonException ex)
        {
            logger.LogDebug(ex, "Audit body is non-JSON payload; falling back to keyword redaction.");
            return raw.Contains("matKhau", StringComparison.OrdinalIgnoreCase)
                || raw.Contains("password", StringComparison.OrdinalIgnoreCase)
                ? "[Dữ liệu có trường bảo mật - đã ẩn]"
                : raw;
        }
    }

    private static void RedactNode(JsonNode? node)
    {
        if (node is JsonObject obj)
        {
            foreach (var key in obj.Select(kv => kv.Key).ToList())
            {
                if (SensitiveKeys.Any(s => key.Contains(s, StringComparison.OrdinalIgnoreCase)))
                {
                    obj[key] = "***";
                }
                else
                {
                    RedactNode(obj[key]);
                }
            }
        }
        else if (node is JsonArray arr)
        {
            foreach (var item in arr)
                RedactNode(item);
        }
    }

    private static (string LoaiThaoTac, string? Target) MapAuditMetadata(string rawPath)
    {
        var lower = rawPath.Trim('/').ToLowerInvariant();
        var segments = lower.Split('/', StringSplitOptions.RemoveEmptyEntries);
        var resource = segments.Length > 1 ? segments[1] : "api";
        var target = segments.Length > 2 ? rawPath.Trim('/').Split('/')[2] : resource.ToUpperInvariant();

        if (lower.Contains("/auth/profile"))
            return (CmmsConstants.LoaiThaoTacLog.CapNhatHoSoCaNhan, target);
        if (resource is "donvi" or "nhomthietbi" or "maloi" or "mucuutien")
            return (CmmsConstants.LoaiThaoTacLog.QuanLyDanhMuc, target);
        if (resource == "thietbi")
            return (CmmsConstants.LoaiThaoTacLog.QuanLyThietBi, target);
        if (resource == "bieumau")
            return (CmmsConstants.LoaiThaoTacLog.CapNhatBieuMau, target);
        if (resource == "yeucau")
            return (CmmsConstants.LoaiThaoTacLog.BaoHongSuCo, target);
        if (resource == "mauchecklist")
            return (CmmsConstants.LoaiThaoTacLog.QuanLyChecklist, target);
        if (resource == "kehoach")
            return (CmmsConstants.LoaiThaoTacLog.QuanLyKeHoachPM, target);
        if (resource == "lenh")
            return (CmmsConstants.LoaiThaoTacLog.DieuPhoiThucHienLenh, target);
        if (resource is "phutung" or "dinhmuc" or "capnhatkho" or "phieuxuat")
            return (CmmsConstants.LoaiThaoTacLog.QuanLyKhoPhuTung, target);
        if (resource is "nhanvien" or "taikhoan")
            return (CmmsConstants.LoaiThaoTacLog.DeXuatTaiKhoan, target);
        if (resource == "vaitro")
            return (CmmsConstants.LoaiThaoTacLog.ThayDoiPhanQuyen, target);

        return (CmmsConstants.LoaiThaoTacLog.ThaoTacDuLieu, target);
    }
}
