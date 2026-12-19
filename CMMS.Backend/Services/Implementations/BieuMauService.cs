using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using Microsoft.Extensions.DependencyInjection;

namespace CMMS.Backend.Services.Implementations;

public class BieuMauService : IBieuMauService
{
    private static readonly string[] AllowedFormExtensions = [".docx", ".pdf", ".xlsx"];
    private readonly IBieuMauRepository _repo;
    private readonly IUnitOfWork _uow;
    private readonly FileStorageHelper _files;

    [ActivatorUtilitiesConstructor]
    public BieuMauService(IBieuMauRepository repo, IUnitOfWork uow, FileStorageHelper files)
    {
        _repo = repo;
        _uow = uow;
        _files = files;
    }

    internal BieuMauService(CmmsDbContext db, FileStorageHelper files)
        : this(new EfBieuMauRepository(db), new EfUnitOfWork(db), files) { }

    public async Task<ApiResponse<List<BieuMauDto>>> GetAllAsync()
    {
        var items = await _repo.GetAllAsync(null);
        var list = items.Select(b => new BieuMauDto
        {
            BieuMauId = b.BieuMauId,
            TenBieuMau = b.TenBieuMau,
            LoaiBieuMau = b.LoaiBieuMau,
            DinhDangTep = b.DinhDangTep,
            DuongDanTep = b.DuongDanTep,
            MoTa = b.MoTa
        }).ToList();

        return ApiResponse<List<BieuMauDto>>.Ok(list);
    }

    public async Task<(bool Found, byte[] Bytes, string ContentType, string FileName, string Error)> DownloadAsync(string bieuMauId)
    {
        var bm = await _repo.FindAsync(bieuMauId);
        if (bm == null) return (false, [], string.Empty, string.Empty, "Không tìm thấy biểu mẫu.");

        var fullPath = _files.ResolveExistingFile(bm.DuongDanTep, "bieu-mau", "uploads/bieu_mau");
        if (fullPath == null)
            return (false, [], string.Empty, string.Empty, "Tệp biểu mẫu không tồn tại trên máy chủ.");

        var bytes = await _files.ReadFileBytesAsync(fullPath);
        var ext = Path.GetExtension(fullPath).ToLowerInvariant();
        var contentType = ext switch
        {
            ".pdf" => "application/pdf",
            ".docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ".xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            _ => "application/octet-stream"
        };
        return (true, bytes, contentType, Path.GetFileName(fullPath), string.Empty);
    }

    public async Task<ApiResponse<BieuMauDto>> UploadVersionAsync(string bieuMauId, IFormFile file)
    {
        var bm = await _repo.FindAsync(bieuMauId);
        if (bm == null) return ApiResponse<BieuMauDto>.Fail("Không tìm thấy biểu mẫu.");

        var saveRes = await _files.SaveFileAsync(file, "bieu_mau", bieuMauId, AllowedFormExtensions);
        if (!saveRes.Ok) return ApiResponse<BieuMauDto>.Fail(saveRes.MessageOrRelativePath);

        _files.DeleteRelativeFile(bm.DuongDanTep);
        var format = Path.GetExtension(file.FileName).TrimStart('.').ToUpperInvariant();
        bm.UpdateFileMetadata(bm.TenBieuMau, format, saveRes.MessageOrRelativePath, bm.MoTa);
        await _uow.SaveChangesAsync();

        return ApiResponse<BieuMauDto>.Ok(new BieuMauDto
        {
            BieuMauId = bm.BieuMauId,
            TenBieuMau = bm.TenBieuMau,
            LoaiBieuMau = bm.LoaiBieuMau,
            DinhDangTep = bm.DinhDangTep,
            DuongDanTep = bm.DuongDanTep,
            MoTa = bm.MoTa
        }, "Cập nhật phiên bản biểu mẫu thành công.");
    }
}
