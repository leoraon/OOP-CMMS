using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Services.Implementations;

public class BieuMauService(CmmsDbContext db, FileStorageHelper files) : IBieuMauService
{
    public async Task<ApiResponse<List<BieuMauDto>>> GetAllAsync()
    {
        var list = await db.THU_VIEN_BIEU_MAU.AsNoTracking()
            .OrderBy(b => b.BieuMauId)
            .Select(b => new BieuMauDto
            {
                BieuMauId = b.BieuMauId,
                TenBieuMau = b.TenBieuMau,
                LoaiBieuMau = b.LoaiBieuMau,
                DinhDangTep = b.DinhDangTep,
                DuongDanTep = b.DuongDanTep,
                MoTa = b.MoTa
            })
            .ToListAsync();

        return ApiResponse<List<BieuMauDto>>.Ok(list);
    }

    public async Task<(bool Found, byte[] Bytes, string ContentType, string FileName, string Error)> DownloadAsync(string bieuMauId)
    {
        var bm = await db.THU_VIEN_BIEU_MAU.AsNoTracking().FirstOrDefaultAsync(b => b.BieuMauId == bieuMauId);
        if (bm == null)
            return (false, [], string.Empty, string.Empty, "Không tìm thấy biểu mẫu.");

        var fullPath = files.ResolveExistingFile(bm.DuongDanTep, "uploads/bieu_mau", "bieu-mau", "templates");
        if (fullPath == null)
            return (false, [], string.Empty, string.Empty, $"Không tìm thấy tệp vật lý cho biểu mẫu '{bm.BieuMauId}'.");

        var bytes = await files.ReadFileBytesAsync(fullPath);
        var contentType = bm.DinhDangTep.Equals("PDF", StringComparison.OrdinalIgnoreCase)
            ? "application/pdf"
            : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

        return (true, bytes, contentType, Path.GetFileName(fullPath), string.Empty);
    }

    public async Task<ApiResponse<BieuMauDto>> UploadVersionAsync(string bieuMauId, IFormFile file)
    {
        var bm = await db.THU_VIEN_BIEU_MAU.FirstOrDefaultAsync(b => b.BieuMauId == bieuMauId);
        if (bm == null)
            return ApiResponse<BieuMauDto>.Fail($"Không tìm thấy biểu mẫu '{bieuMauId}'.");

        var saved = await files.SaveFileAsync(file, "bieu_mau", bieuMauId, [".docx", ".pdf"]);
        if (!saved.Ok)
            return ApiResponse<BieuMauDto>.Fail(saved.MessageOrRelativePath);

        var oldPath = bm.DuongDanTep;
        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        bm.DinhDangTep = ext == ".pdf" ? "PDF" : "DOCX";
        bm.DuongDanTep = saved.MessageOrRelativePath;
        await db.SaveChangesAsync();

        // Chỉ xóa tệp cũ nếu là bản từng upload trước đó trong uploads/ (giữ nguyên tệp seed mẫu gốc)
        files.DeleteRelativeFile(oldPath);

        return ApiResponse<BieuMauDto>.Ok(new BieuMauDto
        {
            BieuMauId = bm.BieuMauId,
            TenBieuMau = bm.TenBieuMau,
            LoaiBieuMau = bm.LoaiBieuMau,
            DinhDangTep = bm.DinhDangTep,
            DuongDanTep = bm.DuongDanTep,
            MoTa = bm.MoTa
        }, $"Đã cập nhật phiên bản biểu mẫu {bm.BieuMauId} ({bm.DinhDangTep}).");
    }
}
