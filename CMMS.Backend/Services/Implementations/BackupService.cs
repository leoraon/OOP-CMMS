using System.Text;
using System.Text.Json;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Services.Implementations;

public sealed class BackupService(
    IBackupRepository repo,
    IAuditWriter audit,
    TimeProvider? timeProvider = null) : IBackupService
{
    private static readonly JsonSerializerOptions JsonOptions = new() { WriteIndented = true };
    private readonly TimeProvider _timeProvider = timeProvider ?? TimeProvider.System;

    public async Task<(byte[] Bytes, string FileName)> ExportBackupJsonAsync(int? exportedByTaiKhoanId, CancellationToken ct = default)
    {
        var now = _timeProvider.GetLocalNow().DateTime;
        var data = await repo.LoadSnapshotDataAsync(ct);

        var snapshot = new
        {
            Database = "cmms_db",
            ExportedAt = now,
            ExportedByTaiKhoanId = exportedByTaiKhoanId,
            Data = data
        };

        await audit.WriteAsync(
            exportedByTaiKhoanId,
            CmmsConstants.LoaiThaoTacLog.SaoLuuDuLieu,
            "cmms_db",
            $"Xuất bản sao lưu dữ liệu hệ thống JSON ({data.THIET_BI.Count} thiết bị, {data.LENH_BAO_TRI.Count} lệnh bảo trì).");

        var json = JsonSerializer.Serialize(snapshot, JsonOptions);
        return (Encoding.UTF8.GetBytes(json), $"CMMS_Backup_{now:yyyyMMdd_HHmmss}.json");
    }
}
