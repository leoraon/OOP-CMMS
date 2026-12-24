using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Helpers.Exporters;
using CMMS.Backend.Repositories.Adapters;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Events;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.Extensions.DependencyInjection;

namespace CMMS.Backend.Services.Implementations;

public class ThietBiService : IThietBiService
{
    private readonly IThietBiRepository _repo;
    private readonly IUnitOfWork _uow;
    private readonly IDomainEventBus _eventBus;
    private readonly FileStorageHelper _files;
    private readonly IEnumerable<IReportExporter> _exporters;
    private readonly TimeProvider _timeProvider;

    private DateTime LocalNow => _timeProvider.GetLocalNow().DateTime;

    [ActivatorUtilitiesConstructor]
    public ThietBiService(
        IThietBiRepository repo,
        IUnitOfWork uow,
        IDomainEventBus eventBus,
        FileStorageHelper files,
        IEnumerable<IReportExporter> exporters,
        TimeProvider? timeProvider = null)
    {
        _repo = repo;
        _uow = uow;
        _eventBus = eventBus;
        _files = files;
        _exporters = exporters;
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    internal ThietBiService(
        CmmsDbContext db,
        FileStorageHelper files,
        IEnumerable<IReportExporter> exporters,
        TimeProvider? timeProvider = null)
        : this(
            new EfThietBiRepository(db),
            new EfUnitOfWork(db),
            new DirectDomainEventBus(new WorkOrderLifecycleCrossModuleHandler(
                db, new EfEquipmentPort(db), new EfKhoInventoryPort(db))),
            files,
            exporters,
            timeProvider) { }

    public async Task<ApiResponse<List<ThietBiListDto>>> SearchAsync(
        string? keyword, string? viTriId, string? boPhanId, string? nhomId, string? trangThai)
    {
        var items = await _repo.QueryEquipmentsAsync(viTriId, boPhanId, nhomId, trangThai);
        if (!string.IsNullOrWhiteSpace(keyword))
        {
            items = items
                .Where(t => TextSearchHelper.MatchesKeyword(
                    keyword,
                    t.ThietBiId,
                    t.TenThietBi,
                    t.Model,
                    t.Serial,
                    t.NhaSanXuat,
                    t.NhomThietBi?.TenNhom,
                    t.ViTriLapDat?.TenDonVi,
                    t.ThietBiCha?.TenThietBi))
                .ToList();
        }
        return ApiResponse<List<ThietBiListDto>>.Ok(items.Select(MapDto).ToList());
    }

    public async Task<ApiResponse<List<ThietBiListDto>>> GetTreeAsync(
        string? keyword, string? viTriId, string? boPhanId, string? nhomId, string? trangThai)
    {
        var list = (await SearchAsync(keyword, viTriId, boPhanId, nhomId, trangThai)).Data ?? [];
        var map = list.ToDictionary(t => t.ThietBiId);
        var roots = new List<ThietBiListDto>();

        foreach (var tb in list)
        {
            if (!string.IsNullOrEmpty(tb.ThietBiChaId) && map.TryGetValue(tb.ThietBiChaId, out var parent))
                parent.CumCon.Add(tb);
            else
                roots.Add(tb);
        }

        return ApiResponse<List<ThietBiListDto>>.Ok(roots);
    }

    public async Task<ApiResponse<PhieuLyLichThietBiDto>> GetPhieuLyLichAsync(string thietBiId)
    {
        var tb = await _repo.GetDetailedAsync(thietBiId);
        if (tb == null) return ApiResponse<PhieuLyLichThietBiDto>.Fail("Không tìm thấy thiết bị.");

        var dto = MapDto(tb);
        dto.CumCon = tb.CumCon.Select(MapDto).ToList();

        var specs = (await GetThongSoAsync(thietBiId)).Data ?? [];
        var boms = await _repo.GetBomDtosAsync(thietBiId);
        var history = (await GetLichSuBaoTriAsync(thietBiId)).Data ?? [];

        return ApiResponse<PhieuLyLichThietBiDto>.Ok(new PhieuLyLichThietBiDto
        {
            ThongTinChung = dto,
            CongDungMoTa = tb.CongDungMoTa,
            LuuYAnToan = tb.LuuYAnToan,
            ThongSoKyThuat = specs,
            DinhMucLinhKien = boms,
            LichSuBaoTri = history
        });
    }

    public async Task<ApiResponse<ThietBiListDto>> CreateAsync(ThietBiUpsertReq req)
    {
        var err = await ValidateThietBiAsync(req, isCreate: true);
        if (err != null) return ApiResponse<ThietBiListDto>.Fail(err);

        var entity = THIET_BI.Create(
            req.ThietBiId,
            req.TenThietBi,
            req.ThietBiChaId,
            req.NhomThietBiId,
            req.ViTriLapDatId,
            req.BoPhanQuanLyId,
            req.Model,
            req.Serial,
            req.NhaSanXuat,
            req.NgayDuaVaoSuDung,
            req.ChuKyBaoTriKhuyenNghiNgay,
            req.CongDungMoTa,
            req.LuuYAnToan,
            req.TrangThaiVanHanh);
        await _repo.AddAsync(entity);
        await _uow.SaveChangesAsync();
        return await LoadSingleDtoAsync(entity.ThietBiId, "Thêm hồ sơ thiết bị thành công.");
    }

    public async Task<ApiResponse<ThietBiListDto>> UpdateAsync(string thietBiId, ThietBiUpsertReq req)
    {
        var entity = await _repo.FindAsync(thietBiId);
        if (entity == null) return ApiResponse<ThietBiListDto>.Fail("Không tìm thấy thiết bị.");

        req.ThietBiId = thietBiId;
        var err = await ValidateThietBiAsync(req, isCreate: false);
        if (err != null) return ApiResponse<ThietBiListDto>.Fail(err);

        var newNhomId = req.NhomThietBiId.Trim();
        if (entity.NhomThietBiId != newNhomId)
        {
            if (await _repo.HasActivePlanOrOpenWorkOrderAsync(thietBiId))
                return ApiResponse<ThietBiListDto>.Fail("Không thể đổi nhóm thiết bị khi máy đang có kế hoạch bảo trì hiệu lực hoặc lệnh bảo trì chưa đóng.");
        }

        if (entity.TrangThaiVanHanh != req.TrangThaiVanHanh)
        {
            var transitionErr = await ValidateStatusTransitionAsync(thietBiId, req.TrangThaiVanHanh);
            if (transitionErr != null) return ApiResponse<ThietBiListDto>.Fail(transitionErr);
        }

        entity.UpdateInfo(
            req.TenThietBi,
            req.ThietBiChaId,
            newNhomId,
            req.ViTriLapDatId,
            req.BoPhanQuanLyId,
            req.Model,
            req.Serial,
            req.NhaSanXuat,
            req.NgayDuaVaoSuDung,
            req.ChuKyBaoTriKhuyenNghiNgay,
            req.CongDungMoTa,
            req.LuuYAnToan,
            req.TrangThaiVanHanh);

        if (req.TrangThaiVanHanh == CmmsConstants.TrangThaiThietBi.NgungSuDung)
            await _eventBus.PublishAsync(new EquipmentDecommissionedEvent(thietBiId, null, LocalNow));

        await _uow.SaveChangesAsync();
        return await LoadSingleDtoAsync(entity.ThietBiId, "Cập nhật hồ sơ thiết bị thành công.");
    }

    public async Task<ApiResponse<bool>> DeleteAsync(string thietBiId)
    {
        var entity = await _repo.FindAsync(thietBiId);
        if (entity == null) return ApiResponse<bool>.Fail("Không tìm thấy thiết bị.");

        // 3.1.1: Chặn xóa thiết bị cha khi còn cụm con trực thuộc
        if (await _repo.HasChildEquipmentsAsync(thietBiId))
            return ApiResponse<bool>.Fail("Không thể xóa thiết bị cha khi vẫn còn cụm bộ phận con trực thuộc.");

        if (await _repo.HasMaintenanceHistoryAsync(thietBiId))
            return ApiResponse<bool>.Fail("Thiết bị đã phát sinh lịch sử bảo trì/kế hoạch. Hãy chuyển sang trạng thái NgungSuDung.");

        _files.DeleteRelativeFile(entity.DuongDanAnh);
        _files.DeleteRelativeFile(entity.DuongDanTaiLieu);

        _repo.Remove(entity);
        await _uow.SaveChangesAsync();
        return ApiResponse<bool>.Ok(true, "Đã xóa thiết bị.");
    }

    public async Task<ApiResponse<bool>> UpdateTrangThaiAsync(string thietBiId, string trangThaiMoi)
    {
        if (!IsValidTrangThaiThietBi(trangThaiMoi))
            return ApiResponse<bool>.Fail("Trạng thái vận hành thiết bị không hợp lệ.");

        var tb = await _repo.FindAsync(thietBiId);
        if (tb == null) return ApiResponse<bool>.Fail("Không tìm thấy thiết bị.");

        if (tb.TrangThaiVanHanh != trangThaiMoi)
        {
            var transitionErr = await ValidateStatusTransitionAsync(thietBiId, trangThaiMoi);
            if (transitionErr != null) return ApiResponse<bool>.Fail(transitionErr);
        }

        // 3.2.1: Quản lý độc lập trạng thái giữa máy cha với các cụm con
        tb.UpdateStatus(trangThaiMoi);
        if (trangThaiMoi == CmmsConstants.TrangThaiThietBi.NgungSuDung)
            await _eventBus.PublishAsync(new EquipmentDecommissionedEvent(thietBiId, null, LocalNow));

        await _uow.SaveChangesAsync();
        return ApiResponse<bool>.Ok(true, $"Đã cập nhật trạng thái thiết bị sang {trangThaiMoi}.");
    }

    public async Task<ApiResponse<List<LichSuBaoTriThietBiDto>>> GetLichSuBaoTriAsync(string thietBiId)
    {
        if (!await _repo.ExistsAsync(thietBiId))
            return ApiResponse<List<LichSuBaoTriThietBiDto>>.Fail("Không tìm thấy thiết bị.");

        var list = await _repo.GetClosedWorkOrderHistoryAsync(thietBiId);

        if (list.Count > 0)
        {
            var woIds = list.Select(x => x.LenhBaoTriId).ToList();
            var byWo = await _repo.GetUsedPartsLabelsByWorkOrdersAsync(woIds);

            foreach (var item in list)
            {
                if (byWo.TryGetValue(item.LenhBaoTriId, out var parts))
                    item.PhuTungDaThay = parts;
            }
        }

        return ApiResponse<List<LichSuBaoTriThietBiDto>>.Ok(list);
    }

    public async Task<ApiResponse<List<ThongSoThietBiDto>>> GetThongSoAsync(string thietBiId)
    {
        var list = await _repo.GetSpecsReadOnlyAsync(thietBiId);
        return ApiResponse<List<ThongSoThietBiDto>>.Ok(list);
    }

    public async Task<ApiResponse<ThongSoThietBiDto>> AddThongSoAsync(string thietBiId, ThongSoUpsertReq req)
    {
        if (!await _repo.ExistsAsync(thietBiId))
            return ApiResponse<ThongSoThietBiDto>.Fail("Không tìm thấy thiết bị.");
        if (string.IsNullOrWhiteSpace(req.TenThongSo) || string.IsNullOrWhiteSpace(req.GiaTri))
            return ApiResponse<ThongSoThietBiDto>.Fail("Tên thông số và giá trị không được để trống.");

        var entity = new THONG_SO_THIET_BI
        {
            ThietBiId = thietBiId,
            TenThongSo = req.TenThongSo.Trim(),
            GiaTri = req.GiaTri.Trim(),
            DonViDo = req.DonViDo?.Trim(),
            MoTa = req.MoTa?.Trim()
        };
        await _repo.AddSpecAsync(entity);
        await _uow.SaveChangesAsync();

        return ApiResponse<ThongSoThietBiDto>.Ok(new ThongSoThietBiDto
        {
            ThongSoId = entity.ThongSoId,
            ThietBiId = entity.ThietBiId,
            TenThongSo = entity.TenThongSo,
            GiaTri = entity.GiaTri,
            DonViDo = entity.DonViDo,
            MoTa = entity.MoTa
        }, "Đã thêm thông số kỹ thuật.");
    }

    public async Task<ApiResponse<ThongSoThietBiDto>> UpdateThongSoAsync(long thongSoId, ThongSoUpsertReq req)
    {
        var entity = await _repo.FindSpecAsync(thongSoId);
        if (entity == null) return ApiResponse<ThongSoThietBiDto>.Fail("Không tìm thấy thông số kỹ thuật.");
        if (string.IsNullOrWhiteSpace(req.TenThongSo) || string.IsNullOrWhiteSpace(req.GiaTri))
            return ApiResponse<ThongSoThietBiDto>.Fail("Tên thông số và giá trị không được để trống.");

        entity.TenThongSo = req.TenThongSo.Trim();
        entity.GiaTri = req.GiaTri.Trim();
        entity.DonViDo = req.DonViDo?.Trim();
        entity.MoTa = req.MoTa?.Trim();
        await _uow.SaveChangesAsync();

        return ApiResponse<ThongSoThietBiDto>.Ok(new ThongSoThietBiDto
        {
            ThongSoId = entity.ThongSoId,
            ThietBiId = entity.ThietBiId,
            TenThongSo = entity.TenThongSo,
            GiaTri = entity.GiaTri,
            DonViDo = entity.DonViDo,
            MoTa = entity.MoTa
        }, "Đã cập nhật thông số kỹ thuật.");
    }

    public async Task<ApiResponse<bool>> DeleteThongSoAsync(long thongSoId)
    {
        var entity = await _repo.FindSpecAsync(thongSoId);
        if (entity == null) return ApiResponse<bool>.Fail("Không tìm thấy thông số.");

        _repo.RemoveSpec(entity);
        await _uow.SaveChangesAsync();
        return ApiResponse<bool>.Ok(true, "Đã xóa thông số kỹ thuật.");
    }

    public async Task<ApiResponse<string>> UploadAnhAsync(string thietBiId, IFormFile file)
    {
        var tb = await _repo.FindAsync(thietBiId);
        if (tb == null) return ApiResponse<string>.Fail("Không tìm thấy thiết bị.");

        var saved = await _files.SaveFileAsync(file, "thietbi_anh", thietBiId, [".jpg", ".jpeg", ".png", ".webp"]);
        if (!saved.Ok) return ApiResponse<string>.Fail(saved.MessageOrRelativePath);

        _files.DeleteRelativeFile(tb.DuongDanAnh);
        tb.SetImagePath(saved.MessageOrRelativePath);
        await _uow.SaveChangesAsync();
        return ApiResponse<string>.Ok(tb.DuongDanAnh!, "Tải ảnh đại diện thiết bị thành công.");
    }

    public async Task<ApiResponse<string>> UploadTaiLieuPdfAsync(string thietBiId, IFormFile file)
    {
        var tb = await _repo.FindAsync(thietBiId);
        if (tb == null) return ApiResponse<string>.Fail("Không tìm thấy thiết bị.");

        var saved = await _files.SaveFileAsync(file, "thietbi_pdf", thietBiId, [".pdf"]);
        if (!saved.Ok) return ApiResponse<string>.Fail(saved.MessageOrRelativePath);

        _files.DeleteRelativeFile(tb.DuongDanTaiLieu);
        tb.SetDocumentPath(saved.MessageOrRelativePath);
        await _uow.SaveChangesAsync();
        return ApiResponse<string>.Ok(tb.DuongDanTaiLieu!, "Tải tài liệu hướng dẫn PDF thành công.");
    }

    public async Task<(bool Found, byte[] Bytes, string ContentType, string FileName)> DownloadTaiLieuAsync(string thietBiId, bool isImage)
    {
        var tb = await _repo.GetReadOnlyAsync(thietBiId);
        if (tb == null) return (false, [], string.Empty, string.Empty);

        var rel = isImage ? tb.DuongDanAnh : tb.DuongDanTaiLieu;
        var fullPath = _files.ResolveExistingFile(rel,
            isImage ? "uploads/thietbi_anh" : "uploads/thietbi_pdf",
            isImage ? "anh-may" : "tai-lieu");

        if (fullPath == null) return (false, [], string.Empty, string.Empty);

        var bytes = await _files.ReadFileBytesAsync(fullPath);
        var ext = Path.GetExtension(fullPath).ToLowerInvariant();
        var contentType = ext switch
        {
            ".pdf" => "application/pdf",
            ".png" => "image/png",
            ".webp" => "image/webp",
            _ => "image/jpeg"
        };
        return (true, bytes, contentType, Path.GetFileName(fullPath));
    }

    public async Task<(bool Ok, byte[] Bytes, string ContentType, string FileName, string Error)> ExportPhieuLyLichAsync(string thietBiId, string format)
    {
        var exporter = _exporters.FirstOrDefault(e => e.FormatName.Equals(format, StringComparison.OrdinalIgnoreCase));
        if (exporter == null)
            return (false, [], string.Empty, string.Empty, "Định dạng xuất không hợp lệ (chọn pdf hoặc excel).");

        var card = await GetPhieuLyLichAsync(thietBiId);
        if (!card.Success || card.Data == null)
            return (false, [], string.Empty, string.Empty, card.Message);

        var d = card.Data;
        var t = d.ThongTinChung;
        var now = LocalNow;
        var title = $"PHIẾU LÝ LỊCH THIẾT BỊ (BM-01) — {t.ThietBiId}";
        var subtitle = $"{t.TenThietBi} | Model: {t.Model} | Serial: {t.Serial} | Xuất lúc: {now:dd/MM/yyyy HH:mm}";
        var headers = new List<string> { "Nhóm mục", "Hạng mục / Thông số", "Giá trị / Chi tiết" };
        var rows = new List<List<string>>
        {
            new() { "Định danh", "Mã thiết bị / Máy cha", $"{t.ThietBiId} (Cha: {t.TenThietBiCha ?? "Không"})" },
            new() { "Định danh", "Nhóm / Nhà sản xuất", $"{t.TenNhomThietBi} | {t.NhaSanXuat}" },
            new() { "Định danh", "Vị trí / Bộ phận QL", $"{t.TenViTriLapDat} | {t.TenBoPhanQuanLy}" },
            new() { "Định danh", "Ngày đưa vào SD / Chu kỳ KN", $"{t.NgayDuaVaoSuDung:dd/MM/yyyy} (Tuổi: {t.TuoiThoNgay} ngày) | Chu kỳ: {t.ChuKyBaoTriKhuyenNghiNgay} ngày" },
            new() { "Vận hành", "Trạng thái hiện tại", t.TrangThaiVanHanh },
            new() { "Vận hành", "Công dụng & An toàn", $"{d.CongDungMoTa} | Lưu ý: {d.LuuYAnToan ?? "Không"}" }
        };

        foreach (var ts in d.ThongSoKyThuat)
            rows.Add(["Thông số KT", ts.TenThongSo, $"{ts.GiaTri} {ts.DonViDo}".Trim()]);

        foreach (var dm in d.DinhMucLinhKien)
            rows.Add(["Định mức PT", $"{dm.PhuTungId} - {dm.TenPhuTung}", $"SL: {dm.SoLuongDinhMuc} {dm.DonViTinh} (Định kỳ: {(dm.ThayTheDinhKy ? "Có" : "Không")}, Vị trí: {dm.ViTriLapDat ?? "-"})"]);

        foreach (var ls in d.LichSuBaoTri)
        {
            var ptTxt = ls.PhuTungDaThay.Count > 0 ? $" | Phụ tùng thay: {string.Join(", ", ls.PhuTungDaThay)}" : string.Empty;
            rows.Add(["Lịch sử BT", $"{ls.LenhBaoTriId} ({ls.LoaiLenh})", $"{ls.ThoiDiemThucTeKetThuc:dd/MM/yyyy}: {ls.NoiDungCongViec} -> {ls.TinhTrangSauBaoTri}{ptTxt}"]);
        }

        var bytes = exporter.Export(title, subtitle, headers, rows);
        var fileName = $"LyLich_{t.ThietBiId}_{now:yyyyMMdd}{exporter.FileExtension}";
        return (true, bytes, exporter.ContentType, fileName, string.Empty);
    }

    private async Task<string?> ValidateStatusTransitionAsync(string thietBiId, string trangThaiMoi)
    {
        if (trangThaiMoi == CmmsConstants.TrangThaiThietBi.NgungSuDung)
        {
            if (await _repo.HasRunningOrPausedWorkOrdersAsync(thietBiId))
                return "Không thể chuyển thiết bị sang NgungSuDung khi đang có lệnh bảo trì thực hiện hoặc tạm dừng.";
        }
        else if (trangThaiMoi is CmmsConstants.TrangThaiThietBi.DangHoatDong or CmmsConstants.TrangThaiThietBi.DuPhong)
        {
            if (await _repo.HasRunningWorkOrdersAsync(thietBiId))
                return $"Không thể chuyển thiết bị sang {trangThaiMoi} khi đang có lệnh bảo trì đang thực hiện.";
        }
        return null;
    }

    private async Task<string?> ValidateThietBiAsync(ThietBiUpsertReq req, bool isCreate)
    {
        if (string.IsNullOrWhiteSpace(req.ThietBiId) || string.IsNullOrWhiteSpace(req.TenThietBi)
            || string.IsNullOrWhiteSpace(req.Model) || string.IsNullOrWhiteSpace(req.Serial)
            || string.IsNullOrWhiteSpace(req.NhaSanXuat) || string.IsNullOrWhiteSpace(req.CongDungMoTa))
            return "Vui lòng nhập đầy đủ thông tin định danh và công dụng thiết bị.";

        var today = DateOnly.FromDateTime(LocalNow);
        if (req.NgayDuaVaoSuDung == default || req.NgayDuaVaoSuDung > today.AddDays(30))
            return "Ngày đưa vào sử dụng không hợp lệ hoặc vượt quá 30 ngày so với hiện tại.";

        if (req.ChuKyBaoTriKhuyenNghiNgay <= 0)
            return "Chu kỳ bảo trì khuyến nghị phải > 0 ngày.";

        if (!IsValidTrangThaiThietBi(req.TrangThaiVanHanh))
            return "Trạng thái vận hành thiết bị không hợp lệ.";

        var id = req.ThietBiId.Trim();
        if (isCreate && await _repo.ExistsAsync(id))
            return $"Mã thiết bị '{id}' đã tồn tại.";

        if (await _repo.SerialExistsOtherAsync(req.Serial.Trim(), id))
            return $"Số Serial '{req.Serial}' đã tồn tại trên hệ thống.";

        var nhom = await _repo.GetEquipmentGroupReadOnlyAsync(req.NhomThietBiId.Trim());
        if (nhom == null)
            return "Nhóm thiết bị không tồn tại.";

        bool laCumCon = !string.IsNullOrWhiteSpace(req.ThietBiChaId);
        if (!laCumCon && nhom.LaCumChiTiet)
            return "Thiết bị chính (cấp 1) không thể gán vào nhóm cụm chi tiết con.";
        if (laCumCon && !nhom.LaCumChiTiet)
            return "Cụm thiết bị con (cấp 2) phải thuộc nhóm cụm chi tiết (LaCumChiTiet = true).";

        if (!await _repo.UnitExistsAsync(req.ViTriLapDatId.Trim()))
            return "Vị trí lắp đặt không tồn tại.";

        if (!await _repo.UnitExistsAsync(req.BoPhanQuanLyId.Trim()))
            return "Bộ phận quản lý không tồn tại.";

        // 3.1.1: Cây tối đa 2 cấp cha - con & chống vòng lặp
        if (!string.IsNullOrWhiteSpace(req.ThietBiChaId))
        {
            var chaId = req.ThietBiChaId.Trim();
            if (chaId == id)
                return "Thiết bị không thể tự làm cha của chính nó (vòng lặp).";

            var parent = await _repo.GetReadOnlyAsync(chaId);
            if (parent == null)
                return "Không tìm thấy thiết bị cha.";
            if (parent.TrangThaiVanHanh == CmmsConstants.TrangThaiThietBi.NgungSuDung)
                return "Không thể gắn cụm con vào thiết bị cha đã ngừng sử dụng.";
            if (!string.IsNullOrEmpty(parent.ThietBiChaId))
                return "Hệ thống chỉ hỗ trợ cấu trúc cây tối đa 2 cấp (Máy chính -> Cụm con).";

            if (!isCreate && await _repo.HasChildEquipmentsAsync(id))
                return "Thiết bị này đang có cụm con trực thuộc, không thể chuyển thành cụm con của máy khác.";
        }

        return null;
    }

    private async Task<ApiResponse<ThietBiListDto>> LoadSingleDtoAsync(string thietBiId, string msg)
    {
        var tb = await _repo.GetWithRelationsReadOnlyAsync(thietBiId);
        return ApiResponse<ThietBiListDto>.Ok(MapDto(tb!), msg);
    }

    private static bool IsValidTrangThaiThietBi(string status) => status is
        CmmsConstants.TrangThaiThietBi.DangHoatDong
        or CmmsConstants.TrangThaiThietBi.DungDoSuCo
        or CmmsConstants.TrangThaiThietBi.DangBaoTri
        or CmmsConstants.TrangThaiThietBi.DuPhong
        or CmmsConstants.TrangThaiThietBi.NgungSuDung;

    internal static ThietBiListDto MapDto(THIET_BI t) => new()
    {
        ThietBiId = t.ThietBiId,
        TenThietBi = t.TenThietBi,
        ThietBiChaId = t.ThietBiChaId,
        TenThietBiCha = t.ThietBiCha?.TenThietBi,
        NhomThietBiId = t.NhomThietBiId,
        TenNhomThietBi = t.NhomThietBi.TenNhom,
        ViTriLapDatId = t.ViTriLapDatId,
        TenViTriLapDat = t.ViTriLapDat.TenDonVi,
        BoPhanQuanLyId = t.BoPhanQuanLyId,
        TenBoPhanQuanLy = t.BoPhanQuanLy.TenDonVi,
        Model = t.Model,
        Serial = t.Serial,
        NhaSanXuat = t.NhaSanXuat,
        NgayDuaVaoSuDung = t.NgayDuaVaoSuDung,
        ChuKyBaoTriKhuyenNghiNgay = t.ChuKyBaoTriKhuyenNghiNgay,
        TrangThaiVanHanh = t.TrangThaiVanHanh,
        DuongDanAnh = t.DuongDanAnh,
        DuongDanTaiLieu = t.DuongDanTaiLieu
    };
}
