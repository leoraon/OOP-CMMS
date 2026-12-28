using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Contracts;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using CMMS.Shared.Policies;
using Microsoft.Extensions.DependencyInjection;

namespace CMMS.Backend.Services.Implementations;

public class YeuCauService : IYeuCauService
{
    private readonly IYeuCauRepository _repo;
    private readonly IUnitOfWork _uow;
    private readonly FileStorageHelper _files;
    private readonly IKnowledgeBaseQueryPort? _knowledgeBasePort;
    private readonly TimeProvider _timeProvider;
    private readonly IReadOnlyList<IIncidentSlaPolicy> _slaPolicies;

    private DateTime LocalNow => _timeProvider.GetLocalNow().DateTime;

    [ActivatorUtilitiesConstructor]
    public YeuCauService(
        IYeuCauRepository repo,
        IUnitOfWork uow,
        FileStorageHelper files,
        IKnowledgeBaseQueryPort? knowledgeBasePort = null,
        TimeProvider? timeProvider = null,
        IEnumerable<IIncidentSlaPolicy>? slaPolicies = null)
    {
        _repo = repo;
        _uow = uow;
        _files = files;
        _knowledgeBasePort = knowledgeBasePort;
        _timeProvider = timeProvider ?? TimeProvider.System;
        _slaPolicies = slaPolicies?.ToList() is { Count: > 0 } configured
            ? configured
            : [new StandardSlaPolicy()];
    }

    internal YeuCauService(
        CmmsDbContext db,
        FileStorageHelper files,
        TimeProvider? timeProvider = null,
        IEnumerable<IIncidentSlaPolicy>? slaPolicies = null,
        IKnowledgeBaseQueryPort? knowledgeBasePort = null)
        : this(new EfYeuCauRepository(db), new EfUnitOfWork(db), files, knowledgeBasePort, timeProvider, slaPolicies) { }

    private DateTime CalculateSlaDeadline(
        CAU_HINH_MUC_UU_TIEN mucUuTien,
        bool mayDangDung,
        string? nhomThietBiId,
        DateTime thoiDiemGui)
    {
        var context = new IncidentSlaContext(
            mucUuTien.MucUuTienId,
            mucUuTien.ThoiHanPhanHoiPhut,
            mayDangDung,
            nhomThietBiId,
            thoiDiemGui);
        var policy = _slaPolicies.FirstOrDefault(p => p is not StandardSlaPolicy && p.CanHandle(context))
            ?? _slaPolicies.FirstOrDefault(p => p is StandardSlaPolicy)
            ?? new StandardSlaPolicy();
        return policy.CalculateResponseDeadline(context);
    }

    public async Task<ApiResponse<List<MucUuTienDto>>> GetMucUuTienAsync()
    {
        var items = await _repo.GetAllPrioritiesOrderedAsync();
        var list = items.Select(m => new MucUuTienDto
        {
            MucUuTienId = m.MucUuTienId,
            TenMucUuTien = m.TenMucUuTien,
            ThuTuUuTien = m.ThuTuUuTien,
            MaMauHienThi = m.MaMauHienThi,
            ThoiHanPhanHoiPhut = m.ThoiHanPhanHoiPhut
        }).ToList();
        return ApiResponse<List<MucUuTienDto>>.Ok(list);
    }

    public async Task<ApiResponse<MucUuTienDto>> UpdateMucUuTienAsync(int id, MucUuTienDto req)
    {
        var entity = await _repo.FindPriorityAsync(id);
        if (entity == null) return ApiResponse<MucUuTienDto>.Fail("Không tìm thấy cấu hình mức ưu tiên.");
        if (req.ThuTuUuTien <= 0)
            return ApiResponse<MucUuTienDto>.Fail("Thứ tự ưu tiên phải > 0.");
        if (string.IsNullOrWhiteSpace(req.TenMucUuTien) || string.IsNullOrWhiteSpace(req.MaMauHienThi) || req.ThoiHanPhanHoiPhut <= 0)
            return ApiResponse<MucUuTienDto>.Fail("Tên, mã màu và thời hạn phản hồi (> 0 phút) là bắt buộc.");

        if (await _repo.PriorityConflictOtherAsync(id, req.TenMucUuTien.Trim(), req.ThuTuUuTien))
            return ApiResponse<MucUuTienDto>.Fail("Tên hoặc thứ tự ưu tiên bị trùng.");

        entity.Update(
            req.TenMucUuTien,
            req.ThuTuUuTien,
            req.MaMauHienThi,
            req.ThoiHanPhanHoiPhut);
        await _uow.SaveChangesAsync();

        req.MucUuTienId = id;
        return ApiResponse<MucUuTienDto>.Ok(req, "Cập nhật mức ưu tiên SLA thành công.");
    }

    public async Task<ApiResponse<List<YeuCauBaoTriDto>>> GetDanhSachAsync(string? trangThai, string? nguoiBaoId, bool chiQuaHan)
    {
        var now = LocalNow;
        var raw = await _repo.QueryRequestsAsync(trangThai, nguoiBaoId, chiQuaHan, now);

        static int GetPriorityTier(string trangThaiYeuCau) =>
            trangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.ChoTiepNhan ||
            trangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.DaPheDuyet
                ? 0
                : trangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.DangXuLy
                    ? 1
                    : 2;

        var mapped = raw.Select(y => MapDto(y, now));
        var isMineFilter = !string.IsNullOrWhiteSpace(nguoiBaoId);

        var result = (isMineFilter
                ? mapped
                    .OrderBy(y => GetPriorityTier(y.TrangThaiYeuCau))
                    .ThenByDescending(y => y.ThoiDiemGui)
                : mapped
                    .OrderBy(y => GetPriorityTier(y.TrangThaiYeuCau))
                    .ThenByDescending(y =>
                        GetPriorityTier(y.TrangThaiYeuCau) == 0 ? y.IsQuaHanPhanHoi : false)
                    .ThenBy(y =>
                        GetPriorityTier(y.TrangThaiYeuCau) == 0 ? y.ThuTuUuTienHienThi : 0)
                    .ThenByDescending(y => y.ThoiDiemGui))
            .ToList();

        return ApiResponse<List<YeuCauBaoTriDto>>.Ok(result);
    }

    public async Task<ApiResponse<YeuCauBaoTriDto>> GetByIdAsync(string yeuCauId)
    {
        var yc = await _repo.GetDetailedAsync(yeuCauId);
        if (yc == null) return ApiResponse<YeuCauBaoTriDto>.Fail("Không tìm thấy yêu cầu báo hỏng.");
        return ApiResponse<YeuCauBaoTriDto>.Ok(MapDto(yc, LocalNow));
    }

    public async Task<ApiResponse<YeuCauBaoTriDto>> TaoYeuCauAsync(TaoSuaYeuCauReq req, string nguoiBaoId)
    {
        if (string.IsNullOrWhiteSpace(req.MoTaTrieuChung))
            return ApiResponse<YeuCauBaoTriDto>.Fail("Vui lòng mô tả triệu chứng hư hỏng.");
        if (!IsValidRelativeAttachmentPath(req.DuongDanAnhSuCo))
            return ApiResponse<YeuCauBaoTriDto>.Fail("Đường dẫn ảnh sự cố không hợp lệ (chỉ chấp nhận tệp ảnh trong /uploads/suco_anh/ hoặc /anh-su-co/).");

        var normalizedAnh = NormalizeAttachmentPath(req.DuongDanAnhSuCo);
        if (IsUploadedIncidentPhotoPath(normalizedAnh)
            && await _repo.IsAttachmentReferencedByOtherAsync(normalizedAnh!, string.Empty))
        {
            return ApiResponse<YeuCauBaoTriDto>.Fail("Ảnh sự cố đã được gắn cho một yêu cầu khác, không thể tái sử dụng trái phép.");
        }

        var tb = await _repo.FindEquipmentAsync(req.ThietBiId);
        if (tb == null || tb.TrangThaiVanHanh == CmmsConstants.TrangThaiThietBi.NgungSuDung)
            return ApiResponse<YeuCauBaoTriDto>.Fail("Thiết bị không tồn tại hoặc đã ngừng sử dụng.");

        var mucUuTien = await _repo.FindPriorityAsync(req.MucUuTienDeXuatId);
        if (mucUuTien == null) return ApiResponse<YeuCauBaoTriDto>.Fail("Mức ưu tiên đề xuất không hợp lệ.");

        await _uow.BeginTransactionAsync();
        try
        {
            var now = LocalNow;
            var maYc = await _repo.NextMonthlyCodeAsync(now);

            var hanPhanHoi = CalculateSlaDeadline(mucUuTien, req.MayDangDung, tb.NhomThietBiId, now);
            var entity = YEU_CAU_BAO_TRI.Create(
                maYc,
                req.ThietBiId,
                nguoiBaoId,
                now,
                req.MoTaTrieuChung,
                normalizedAnh,
                req.MayDangDung,
                req.MucUuTienDeXuatId,
                hanPhanHoi);

            await _repo.AddAsync(entity);
            if (req.MayDangDung && tb.TrangThaiVanHanh != CmmsConstants.TrangThaiThietBi.DangBaoTri)
                tb.UpdateStatus(CmmsConstants.TrangThaiThietBi.DungDoSuCo);

            await _uow.SaveChangesAsync();
            await _uow.CommitAsync();

            var created = await _repo.GetDetailedAsync(maYc);
            return ApiResponse<YeuCauBaoTriDto>.Ok(MapDto(created!, now), "Đã gửi yêu cầu báo hỏng thiết bị.");
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<YeuCauBaoTriDto>.Fail($"Lỗi khi tạo yêu cầu báo hỏng: {ex.Message}");
        }
    }

    public async Task<ApiResponse<YeuCauBaoTriDto>> SuaYeuCauAsync(
        string yeuCauId, TaoSuaYeuCauReq req, string nguoiSuaId, bool laTruongBp)
    {
        var yc = await _repo.FindAsync(yeuCauId);
        if (yc == null) return ApiResponse<YeuCauBaoTriDto>.Fail("Không tìm thấy yêu cầu báo hỏng.");
        if (yc.TrangThaiYeuCau != CmmsConstants.TrangThaiYeuCau.ChoTiepNhan)
            return ApiResponse<YeuCauBaoTriDto>.Fail("Chỉ được chỉnh sửa yêu cầu khi đang ở trạng thái ChoTiepNhan.");
        if (!laTruongBp && yc.NguoiBaoId != nguoiSuaId)
            return ApiResponse<YeuCauBaoTriDto>.Fail("Bạn chỉ được chỉnh sửa yêu cầu do chính mình gửi.");
        if (string.IsNullOrWhiteSpace(req.MoTaTrieuChung))
            return ApiResponse<YeuCauBaoTriDto>.Fail("Vui lòng nhập mô tả triệu chứng.");
        if (!IsValidRelativeAttachmentPath(req.DuongDanAnhSuCo))
            return ApiResponse<YeuCauBaoTriDto>.Fail("Đường dẫn ảnh sự cố không hợp lệ (chỉ chấp nhận tệp ảnh trong /uploads/suco_anh/ hoặc /anh-su-co/).");

        var mucUuTien = await _repo.FindPriorityAsync(req.MucUuTienDeXuatId);
        if (mucUuTien == null) return ApiResponse<YeuCauBaoTriDto>.Fail("Mức ưu tiên đề xuất không hợp lệ.");

        var newThietBiId = req.ThietBiId.Trim();
        var newTb = await _repo.FindEquipmentAsync(newThietBiId);
        if (newTb == null || newTb.TrangThaiVanHanh == CmmsConstants.TrangThaiThietBi.NgungSuDung)
            return ApiResponse<YeuCauBaoTriDto>.Fail("Thiết bị được chọn không tồn tại hoặc đã ngừng sử dụng.");

        string oldThietBiId = yc.ThietBiId;
        string? oldAnh = yc.DuongDanAnhSuCo;
        string? newAnh = NormalizeAttachmentPath(req.DuongDanAnhSuCo);

        if (IsUploadedIncidentPhotoPath(newAnh)
            && !string.Equals(oldAnh, newAnh, StringComparison.OrdinalIgnoreCase)
            && await _repo.IsAttachmentReferencedByOtherAsync(newAnh!, yeuCauId))
        {
            return ApiResponse<YeuCauBaoTriDto>.Fail("Ảnh sự cố đã được gắn cho một yêu cầu khác, không thể tái sử dụng trái phép.");
        }

        await _uow.BeginTransactionAsync();
        try
        {
            var hanPhanHoi = oldThietBiId != newThietBiId
                || yc.MucUuTienDeXuatId != req.MucUuTienDeXuatId
                || yc.MayDangDung != req.MayDangDung
                ? CalculateSlaDeadline(mucUuTien, req.MayDangDung, newTb.NhomThietBiId, yc.ThoiDiemGui)
                : yc.HanPhanHoi;
            yc.UpdateDetails(
                newThietBiId,
                req.MoTaTrieuChung,
                newAnh,
                req.MayDangDung,
                req.MucUuTienDeXuatId,
                hanPhanHoi);

            if (oldThietBiId != newThietBiId)
            {
                var oldTb = await _repo.FindEquipmentAsync(oldThietBiId);
                if (oldTb != null && oldTb.TrangThaiVanHanh == CmmsConstants.TrangThaiThietBi.DungDoSuCo)
                    await RestoreMachineIfNoOtherStoppageAsync(oldTb, yeuCauId);
            }

            if (req.MayDangDung)
            {
                if (newTb.TrangThaiVanHanh != CmmsConstants.TrangThaiThietBi.DangBaoTri)
                    newTb.UpdateStatus(CmmsConstants.TrangThaiThietBi.DungDoSuCo);
            }
            else if (newTb.TrangThaiVanHanh == CmmsConstants.TrangThaiThietBi.DungDoSuCo)
                await RestoreMachineIfNoOtherStoppageAsync(newTb, yeuCauId);

            await _uow.SaveChangesAsync();
            await _uow.CommitAsync();

            if (IsUploadedIncidentPhotoPath(oldAnh)
                && !string.Equals(oldAnh, newAnh, StringComparison.OrdinalIgnoreCase)
                && !await _repo.IsAttachmentReferencedByOtherAsync(oldAnh!, yeuCauId))
            {
                _files.DeleteRelativeFile(oldAnh);
            }

            var updated = await _repo.GetDetailedAsync(yeuCauId);
            return ApiResponse<YeuCauBaoTriDto>.Ok(MapDto(updated!, LocalNow), "Đã cập nhật yêu cầu báo hỏng.");
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<YeuCauBaoTriDto>.Fail($"Lỗi cập nhật yêu cầu: {ex.Message}");
        }
    }

    public async Task<ApiResponse<bool>> HuyYeuCauAsync(string yeuCauId, string nguoiHuyId, bool laTruongBp)
    {
        var yc = await _repo.FindAsync(yeuCauId);
        if (yc == null) return ApiResponse<bool>.Fail("Không tìm thấy yêu cầu báo hỏng.");
        if (!laTruongBp && yc.NguoiBaoId != nguoiHuyId)
            return ApiResponse<bool>.Fail("Bạn chỉ được hủy yêu cầu do chính mình gửi.");
        if (yc.TrangThaiYeuCau != CmmsConstants.TrangThaiYeuCau.ChoTiepNhan)
            return ApiResponse<bool>.Fail("Chỉ được hủy yêu cầu đang ở trạng thái ChoTiepNhan.");
        if (await _repo.HasLinkedWorkOrderAsync(yeuCauId))
            return ApiResponse<bool>.Fail("Không thể hủy yêu cầu đã phát sinh lệnh bảo trì liên kết.");

        await _uow.BeginTransactionAsync();
        try
        {
            yc.Cancel();
            var tb = await _repo.FindEquipmentAsync(yc.ThietBiId);
            if (tb != null && tb.TrangThaiVanHanh == CmmsConstants.TrangThaiThietBi.DungDoSuCo)
                await RestoreMachineIfNoOtherStoppageAsync(tb, yeuCauId);

            await _uow.SaveChangesAsync();
            await _uow.CommitAsync();
            return ApiResponse<bool>.Ok(true, "Đã hủy yêu cầu báo hỏng.");
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<bool>.Fail($"Lỗi hủy yêu cầu: {ex.Message}");
        }
    }

    public async Task<ApiResponse<YeuCauBaoTriDto>> DuyetHoacTuChoiAsync(
        string yeuCauId, DuyetYeuCauReq req, string nguoiDuyetId)
    {
        var yc = await _repo.GetWithEquipmentAsync(yeuCauId);
        if (yc == null) return ApiResponse<YeuCauBaoTriDto>.Fail("Không tìm thấy yêu cầu báo hỏng.");
        if (yc.TrangThaiYeuCau != CmmsConstants.TrangThaiYeuCau.ChoTiepNhan)
            return ApiResponse<YeuCauBaoTriDto>.Fail("Yêu cầu này đã được đánh giá/xử lý trước đó.");

        var now = LocalNow;

        if (req.LaPheDuyet)
        {
            if (yc.ThietBi.TrangThaiVanHanh == CmmsConstants.TrangThaiThietBi.NgungSuDung)
                return ApiResponse<YeuCauBaoTriDto>.Fail("Thiết bị đã ngừng sử dụng, không thể phê duyệt yêu cầu báo hỏng.");
            if (!req.MucUuTienChinhThucId.HasValue || string.IsNullOrWhiteSpace(req.HuongXuLy))
                return ApiResponse<YeuCauBaoTriDto>.Fail("Khi phê duyệt phải chọn Mức ưu tiên chính thức và Hướng xử lý.");

            var normalizedMaLoiId = string.IsNullOrWhiteSpace(req.MaLoiId) ? null : req.MaLoiId.Trim().ToUpperInvariant();
            if (normalizedMaLoiId != null && !await _repo.FaultCodeExistsAsync(normalizedMaLoiId))
                return ApiResponse<YeuCauBaoTriDto>.Fail("Mã lỗi sơ bộ không tồn tại hoặc chưa được phê duyệt áp dụng.");

            if (!await _repo.PriorityExistsAsync(req.MucUuTienChinhThucId.Value))
                return ApiResponse<YeuCauBaoTriDto>.Fail("Mức ưu tiên chính thức không hợp lệ.");

            if (req.HuongXuLy is not (CmmsConstants.HuongXuLy.SuaChuaKhanCap or CmmsConstants.HuongXuLy.SuaChuaTheoKeHoach))
                return ApiResponse<YeuCauBaoTriDto>.Fail("Hướng xử lý không hợp lệ.");

            yc.Approve(
                nguoiDuyetId,
                now,
                req.MucUuTienChinhThucId.Value,
                req.HuongXuLy,
                normalizedMaLoiId,
                req.NhanDinhNguyenNhanSoBo);
        }
        else
        {
            if (string.IsNullOrWhiteSpace(req.LyDoTuChoi))
                return ApiResponse<YeuCauBaoTriDto>.Fail("Bắt buộc nhập lý do khi từ chối yêu cầu báo hỏng.");

            yc.Reject(nguoiDuyetId, now, req.LyDoTuChoi);
        }

        await _uow.BeginTransactionAsync();
        try
        {
            if (!req.LaPheDuyet)
            {
                var tb = await _repo.FindEquipmentAsync(yc.ThietBiId);
                if (tb != null && tb.TrangThaiVanHanh == CmmsConstants.TrangThaiThietBi.DungDoSuCo)
                    await RestoreMachineIfNoOtherStoppageAsync(tb, yeuCauId);
            }

            await _uow.SaveChangesAsync();
            await _uow.CommitAsync();
            var saved = await _repo.GetDetailedAsync(yeuCauId);
            return ApiResponse<YeuCauBaoTriDto>.Ok(MapDto(saved!, now), req.LaPheDuyet ? "Đã phê duyệt yêu cầu báo hỏng." : "Đã từ chối yêu cầu báo hỏng.");
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<YeuCauBaoTriDto>.Fail($"Lỗi duyệt/từ chối yêu cầu: {ex.Message}");
        }
    }

    public async Task<ApiResponse<string>> UploadAnhSuCoAsync(IFormFile file)
    {
        var saved = await _files.SaveFileAsync(file, "suco_anh", "SC", [".jpg", ".jpeg", ".png", ".webp"]);
        return saved.Ok
            ? ApiResponse<string>.Ok(saved.MessageOrRelativePath, "Tải ảnh sự cố thành công.")
            : ApiResponse<string>.Fail(saved.MessageOrRelativePath);
    }

    public async Task<(bool Found, byte[] Bytes, string ContentType, string FileName)> DownloadAnhSuCoAsync(string yeuCauId)
    {
        var yc = await _repo.GetReadOnlyAsync(yeuCauId);
        if (yc == null || string.IsNullOrWhiteSpace(yc.DuongDanAnhSuCo))
            return (false, [], string.Empty, string.Empty);

        var fullPath = _files.ResolveExistingFile(yc.DuongDanAnhSuCo, "uploads/suco_anh", "anh-su-co");
        if (fullPath == null)
            return (false, [], string.Empty, string.Empty);

        var bytes = await _files.ReadFileBytesAsync(fullPath);
        var ext = Path.GetExtension(fullPath).ToLowerInvariant();
        var contentType = ext switch
        {
            ".png" => "image/png",
            ".webp" => "image/webp",
            _ => "image/jpeg"
        };
        return (true, bytes, contentType, Path.GetFileName(fullPath));
    }

    public async Task<ApiResponse<IReadOnlyList<FaultCodeDetailDto>>> GoiYMaLoiAsync(
        string moTaTrieuChung, string? thietBiId = null)
    {
        if (string.IsNullOrWhiteSpace(moTaTrieuChung) || _knowledgeBasePort == null)
            return ApiResponse<IReadOnlyList<FaultCodeDetailDto>>.Ok([]);

        string? nhomThietBiId = null;
        if (!string.IsNullOrWhiteSpace(thietBiId))
        {
            var tb = await _repo.FindEquipmentAsync(thietBiId.Trim());
            nhomThietBiId = tb?.NhomThietBiId;
        }

        var suggestions = await _knowledgeBasePort.SuggestFaultCodesAsync(moTaTrieuChung.Trim(), nhomThietBiId);
        return ApiResponse<IReadOnlyList<FaultCodeDetailDto>>.Ok(suggestions);
    }

    private async Task RestoreMachineIfNoOtherStoppageAsync(THIET_BI tb, string excludeYeuCauId)
    {
        bool otherStoppingYc = await _repo.HasOtherStoppingRequestAsync(tb.ThietBiId, excludeYeuCauId);
        bool activeWo = await _repo.HasActiveWorkOrderAsync(tb.ThietBiId);

        if (!otherStoppingYc)
        {
            tb.UpdateStatus(activeWo
                ? CmmsConstants.TrangThaiThietBi.DangBaoTri
                : CmmsConstants.TrangThaiThietBi.DangHoatDong);
        }
    }

    private static readonly HashSet<string> AllowedAttachmentExtensions =
        new(StringComparer.OrdinalIgnoreCase) { ".jpg", ".jpeg", ".png", ".webp" };

    private static string? NormalizeAttachmentPath(string? path)
    {
        if (string.IsNullOrWhiteSpace(path)) return null;
        var normalized = path.Trim().Replace('\\', '/');
        return normalized.StartsWith('/') ? normalized : "/" + normalized;
    }

    private static bool IsUploadedIncidentPhotoPath(string? path)
    {
        if (string.IsNullOrWhiteSpace(path)) return false;
        var segs = path.Trim().Split(['/', '\\'], StringSplitOptions.RemoveEmptyEntries);
        return segs.Length == 3
            && string.Equals(segs[0], "uploads", StringComparison.OrdinalIgnoreCase)
            && string.Equals(segs[1], "suco_anh", StringComparison.OrdinalIgnoreCase);
    }

    private static bool IsValidRelativeAttachmentPath(string? path)
    {
        if (string.IsNullOrWhiteSpace(path)) return true;
        var p = path.Trim();
        if (p.IndexOf('\0') >= 0 || p.Contains(':') || p.StartsWith("//") || p.StartsWith(@"\\"))
            return false;

        var segs = p.Split(['/', '\\'], StringSplitOptions.RemoveEmptyEntries);
        if (segs.Length < 2 || segs.Any(s => s is "." or ".."))
            return false;

        if (Path.IsPathRooted(p.TrimStart('/', '\\')))
            return false;

        bool isUploaded = segs.Length == 3
            && string.Equals(segs[0], "uploads", StringComparison.OrdinalIgnoreCase)
            && string.Equals(segs[1], "suco_anh", StringComparison.OrdinalIgnoreCase);
        bool isSeeded = segs.Length == 2
            && string.Equals(segs[0], "anh-su-co", StringComparison.OrdinalIgnoreCase);

        if (!isUploaded && !isSeeded)
            return false;

        var ext = Path.GetExtension(segs[^1]);
        return !string.IsNullOrWhiteSpace(ext) && AllowedAttachmentExtensions.Contains(ext);
    }

    internal static YeuCauBaoTriDto MapDto(YEU_CAU_BAO_TRI y) => MapDto(y, null);

    internal static YeuCauBaoTriDto MapDto(YEU_CAU_BAO_TRI y, DateTime? now) => new()
    {
        YeuCauId = y.YeuCauId,
        ThietBiId = y.ThietBiId,
        TenThietBi = y.ThietBi.TenThietBi,
        NguoiBaoId = y.NguoiBaoId,
        TenNguoiBao = y.NguoiBao.HoTen,
        ThoiDiemGui = y.ThoiDiemGui,
        MoTaTrieuChung = y.MoTaTrieuChung,
        DuongDanAnhSuCo = y.DuongDanAnhSuCo,
        MayDangDung = y.MayDangDung,
        MucUuTienDeXuatId = y.MucUuTienDeXuatId,
        TenMucUuTienDeXuat = y.MucUuTienDeXuat.TenMucUuTien,
        MaMauDeXuat = y.MucUuTienDeXuat.MaMauHienThi,
        ThuTuUuTienHienThi = y.MucUuTienChinhThuc?.ThuTuUuTien ?? y.MucUuTienDeXuat.ThuTuUuTien,
        MucUuTienChinhThucId = y.MucUuTienChinhThucId,
        TenMucUuTienChinhThuc = y.MucUuTienChinhThuc?.TenMucUuTien,
        MaMauChinhThuc = y.MucUuTienChinhThuc?.MaMauHienThi,
        HanPhanHoi = y.HanPhanHoi,
        TrangThaiYeuCau = y.TrangThaiYeuCau,
        MaLoiId = y.MaLoiId,
        TenLoaiSuCo = y.MaLoi?.TenLoaiSuCo,
        NhanDinhNguyenNhanSoBo = y.NhanDinhNguyenNhanSoBo,
        HuongXuLy = y.HuongXuLy,
        NguoiDuyetId = y.NguoiDuyetId,
        TenNguoiDuyet = y.NguoiDuyet?.HoTen,
        ThoiDiemDuyet = y.ThoiDiemDuyet,
        LyDoTuChoi = y.LyDoTuChoi,
        IsQuaHanPhanHoi = y.TrangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.ChoTiepNhan && (now ?? DateTime.Now) > y.HanPhanHoi
    };
}
