using System.Diagnostics;
using CMMS.Shared.Domain.Exceptions;

namespace CMMS.Backend.Helpers.Exporters;

/// <summary>
/// GoF Structural Pattern — Decorator:
/// bọc quanh <see cref="IReportExporter"/> (Excel/PDF) để kiểm tra hợp lệ đầu vào
/// và tự động ghi log kiểm toán hiệu năng kết xuất mà không sửa các lớp Exporter hiện hữu.
/// </summary>
public sealed class AuditLoggingExporterDecorator(
    IReportExporter inner,
    ILogger<AuditLoggingExporterDecorator> logger) : IReportExporter
{
    public string FormatName => inner.FormatName;
    public string ContentType => inner.ContentType;
    public string FileExtension => inner.FileExtension;

    public byte[] Export(string title, string subtitle, List<string> headers, List<List<string>> rows)
    {
        if (string.IsNullOrWhiteSpace(title))
            throw new ValidationException("Tiêu đề báo cáo kết xuất không được để trống.");

        if (headers is null || headers.Count == 0)
            throw new ValidationException("Danh sách cột tiêu đề báo cáo không được rỗng.");

        var safeRows = rows ?? [];
        var sw = Stopwatch.StartNew();
        var bytes = inner.Export(title, subtitle, headers, safeRows);
        sw.Stop();

        logger.LogInformation(
            "Report exported [{Format}] '{Title}' ({RowCount} rows, {ByteCount} bytes) in {ElapsedMs} ms.",
            inner.FormatName,
            title,
            safeRows.Count,
            bytes.Length,
            sw.ElapsedMilliseconds);

        return bytes;
    }
}
