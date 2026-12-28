namespace CMMS.Backend.Services.Interfaces;

public interface IBackupService
{
    Task<(byte[] Bytes, string FileName)> ExportBackupJsonAsync(int? exportedByTaiKhoanId, CancellationToken ct = default);
}
