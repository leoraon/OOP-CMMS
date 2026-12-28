using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Repositories.Adapters;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Contracts;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace CMMS.Backend.Services.Implementations;

public class KhoService : IKhoService
{
    private readonly IKhoRepository _repo;
    private readonly IUnitOfWork _uow;
    private readonly IAuditWriter _audit;
    private readonly TimeProvider _timeProvider;
    private readonly InventorySettings _settings;
    private readonly IWorkOrderPort? _workOrderPort;

    private DateTime LocalNow => _timeProvider.GetLocalNow().DateTime;

    [ActivatorUtilitiesConstructor]
    public KhoService(
        IKhoRepository repo,
        IUnitOfWork uow,
        IAuditWriter audit,
        TimeProvider? timeProvider = null,
        IOptions<InventorySettings>? invOptions = null,
        IWorkOrderPort? workOrderPort = null)
    {
        _repo = repo;
        _uow = uow;
        _audit = audit;
        _timeProvider = timeProvider ?? TimeProvider.System;
        _settings = invOptions?.Value ?? new InventorySettings();
        _workOrderPort = workOrderPort;
    }

    internal KhoService(
        CmmsDbContext db,
        AuditLogHelper audit,
        TimeProvider? timeProvider = null,
        IOptions<InventorySettings>? invOptions = null)
        : this(new EfKhoRepository(db), new EfUnitOfWork(db), new AuditHelperAdapter(audit), timeProvider, invOptions) { }

    public async Task<ApiResponse<List<PhuTungDto>>> GetPhuTungAsync(string? keyword, string? loai, bool chiDuoiToiThieu)
    {
        var items = await _repo.QueryPartsFilteredAsync(keyword, loai, chiDuoiToiThieu);
        return ApiResponse<List<PhuTungDto>>.Ok(items.Select(MapPhuTungDto).ToList());
    }

    public async Task<ApiResponse<PhuTungDto>> CreatePhuTungAsync(PhuTungUpsertReq req)
    {
        if (string.IsNullOrWhiteSpace(req.PhuTungId) || string.IsNullOrWhiteSpace(req.TenPhuTung)
            || string.IsNullOrWhiteSpace(req.QuyCach) || string.IsNullOrWhiteSpace(req.DonViTinh))
            return ApiResponse<PhuTungDto>.Fail("Vui lòng nhập đầy đủ mã, tên, quy cách và đơn vị tính phụ tùng.");
        if (!IsValidLoaiPhuTung(req.LoaiPhuTung))
            return ApiResponse<PhuTungDto>.Fail("Loại phụ tùng không hợp lệ.");
        if (req.SoLuongTonHienCo < 0 || req.MucTonToiThieu < 0)
            return ApiResponse<PhuTungDto>.Fail("Số lượng tồn và mức tồn tối thiểu không được âm.");
        if (await _repo.PartExistsAsync(req.PhuTungId.Trim()))
            return ApiResponse<PhuTungDto>.Fail($"Mã phụ tùng '{req.PhuTungId}' đã tồn tại.");

        var entity = PHU_TUNG.Create(
            req.PhuTungId,
            req.TenPhuTung,
            req.LoaiPhuTung,
            req.QuyCach,
            req.DonViTinh,
            req.SoLuongTonHienCo,
            req.MucTonToiThieu,
            req.MoTa);
        await _repo.AddPartAsync(entity);
        await _uow.SaveChangesAsync();
        return ApiResponse<PhuTungDto>.Ok(MapPhuTungDto(entity), "Thêm danh mục phụ tùng thành công.");
    }

    public async Task<ApiResponse<PhuTungDto>> UpdatePhuTungAsync(string phuTungId, PhuTungUpsertReq req)
    {
        var entity = await _repo.FindPartAsync(phuTungId);
        if (entity == null) return ApiResponse<PhuTungDto>.Fail("Không tìm thấy phụ tùng.");
        if (string.IsNullOrWhiteSpace(req.TenPhuTung) || string.IsNullOrWhiteSpace(req.QuyCach) || string.IsNullOrWhiteSpace(req.DonViTinh))
            return ApiResponse<PhuTungDto>.Fail("Tên, quy cách và đơn vị tính phụ tùng không được trống.");
        if (!IsValidLoaiPhuTung(req.LoaiPhuTung))
            return ApiResponse<PhuTungDto>.Fail("Loại phụ tùng không hợp lệ.");
        if (req.MucTonToiThieu < 0)
            return ApiResponse<PhuTungDto>.Fail("Mức tồn tối thiểu không được âm.");

        var warnings = new List<string>();
        if (req.SoLuongTonHienCo != entity.SoLuongTonHienCo)
            warnings.Add("Lưu ý: Số lượng tồn kho hiện có không thể sửa trực tiếp trên danh mục; hãy lập Phiếu cập nhật tồn kho / kiểm kê.");

        // Không cho phép tự ý sửa trực tiếp SoLuongTonHienCo khi cập nhật danh mục nếu đã có phiếu kho
        entity.UpdateInfo(
            req.TenPhuTung,
            req.LoaiPhuTung,
            req.QuyCach,
            req.DonViTinh,
            req.MucTonToiThieu,
            req.MoTa);

        await _uow.SaveChangesAsync();
        return ApiResponse<PhuTungDto>.Ok(MapPhuTungDto(entity), "Cập nhật thông tin phụ tùng thành công.", warnings);
    }

    public async Task<ApiResponse<bool>> DeletePhuTungAsync(string phuTungId)
    {
        var entity = await _repo.FindPartAsync(phuTungId);
        if (entity == null) return ApiResponse<bool>.Fail("Không tìm thấy phụ tùng.");

        if (await _repo.IsPartInUseAsync(phuTungId))
            return ApiResponse<bool>.Fail("Không thể xóa phụ tùng đã phát sinh định mức hoặc phiếu xuất/nhập kho.");

        _repo.RemovePart(entity);
        await _uow.SaveChangesAsync();
        return ApiResponse<bool>.Ok(true, "Đã xóa phụ tùng.");
    }

    public async Task<ApiResponse<List<DinhMucLinhKienDto>>> GetDinhMucByThietBiAsync(string thietBiId, bool chiThayTheDinhKy)
    {
        var list = await _repo.GetBomDtosByEquipmentAsync(thietBiId, chiThayTheDinhKy);
        return ApiResponse<List<DinhMucLinhKienDto>>.Ok(list);
    }

    public async Task<ApiResponse<DinhMucLinhKienDto>> UpsertDinhMucAsync(DinhMucUpsertReq req)
    {
        if (!await _repo.EquipmentExistsAsync(req.ThietBiId))
            return ApiResponse<DinhMucLinhKienDto>.Fail("Không tìm thấy thiết bị.");
        var pt = await _repo.FindPartAsync(req.PhuTungId);
        if (pt == null) return ApiResponse<DinhMucLinhKienDto>.Fail("Không tìm thấy phụ tùng.");
        if (req.SoLuongDinhMuc <= 0)
            return ApiResponse<DinhMucLinhKienDto>.Fail("Số lượng định mức phải > 0.");

        var entity = await _repo.FindBomByKeyAsync(req.ThietBiId, req.PhuTungId);

        if (entity == null)
        {
            entity = DINH_MUC_LINH_KIEN.Create(
                req.ThietBiId,
                req.PhuTungId,
                req.SoLuongDinhMuc,
                req.ThayTheDinhKy,
                req.ViTriLapDat);
            await _repo.AddBomAsync(entity);
        }
        else
        {
            entity.Update(req.SoLuongDinhMuc, req.ThayTheDinhKy, req.ViTriLapDat);
        }

        await _uow.SaveChangesAsync();
        return ApiResponse<DinhMucLinhKienDto>.Ok(new DinhMucLinhKienDto
        {
            DinhMucId = entity.DinhMucId,
            ThietBiId = entity.ThietBiId,
            PhuTungId = entity.PhuTungId,
            TenPhuTung = pt.TenPhuTung,
            DonViTinh = pt.DonViTinh,
            SoLuongDinhMuc = entity.SoLuongDinhMuc,
            ThayTheDinhKy = entity.ThayTheDinhKy,
            ViTriLapDat = entity.ViTriLapDat,
            TonKhoKhaDung = pt.SoLuongTonHienCo - pt.SoLuongDangDuTru
        }, "Đã lưu định mức linh kiện thiết bị.");
    }

    public async Task<ApiResponse<bool>> DeleteDinhMucAsync(long dinhMucId)
    {
        var entity = await _repo.FindBomAsync(dinhMucId);
        if (entity == null) return ApiResponse<bool>.Fail("Không tìm thấy định mức linh kiện.");

        _repo.RemoveBom(entity);
        await _uow.SaveChangesAsync();
        return ApiResponse<bool>.Ok(true, "Đã xóa định mức linh kiện.");
    }

    public async Task<ApiResponse<List<PhieuCapNhatTonKhoDto>>> GetPhieuCapNhatTonKhoAsync(string? trangThai)
    {
        var items = await _repo.QueryStockAdjustmentsAsync(trangThai);
        return ApiResponse<List<PhieuCapNhatTonKhoDto>>.Ok(items.Select(MapCapNhatKhoDto).ToList());
    }

    public async Task<ApiResponse<PhieuCapNhatTonKhoDto>> TaoPhieuCapNhatTonKhoAsync(TaoPhieuCapNhatTonKhoReq req, string nguoiLapId)
    {
        if (req.LoaiCapNhat is not (CmmsConstants.LoaiCapNhatKho.BoSungTuKhoNgoai or CmmsConstants.LoaiCapNhatKho.DieuChinhKiemKe))
            return ApiResponse<PhieuCapNhatTonKhoDto>.Fail("Loại cập nhật tồn kho không hợp lệ.");
        if (req.ChiTiet.Count == 0)
            return ApiResponse<PhieuCapNhatTonKhoDto>.Fail("Phiếu cập nhật phải có ít nhất 1 phụ tùng.");

        if (req.LoaiCapNhat == CmmsConstants.LoaiCapNhatKho.BoSungTuKhoNgoai)
        {
            if (string.IsNullOrWhiteSpace(req.MaPhieuKhoNgoai))
                return ApiResponse<PhieuCapNhatTonKhoDto>.Fail("Bổ sung tồn kho từ kho ngoài bắt buộc nhập Mã phiếu kho ngoài tham chiếu.");

            var maKhoNgoai = req.MaPhieuKhoNgoai.Trim();
            if (await _repo.HasDuplicateExternalStockRefAsync(maKhoNgoai))
                return ApiResponse<PhieuCapNhatTonKhoDto>.Fail($"Mã phiếu kho ngoài '{maKhoNgoai}' đã được ghi nhận trước đó.");
        }

        var localNow = _timeProvider.GetLocalNow();
        if (req.LoaiCapNhat == CmmsConstants.LoaiCapNhatKho.BoSungTuKhoNgoai && _settings.EnforceReplenishmentWindow)
        {
            var startTod = TimeSpan.FromHours(_settings.ReplenishmentStartHour);
            var endTod = TimeSpan.FromHours(_settings.ReplenishmentEndHour);
            if (localNow.TimeOfDay < startTod || localNow.TimeOfDay > endTod)
            {
                return ApiResponse<PhieuCapNhatTonKhoDto>.Fail(
                    $"Phiếu bổ sung tồn kho từ kho ngoài chỉ được lập vào khung giờ cố định đầu ngày từ {_settings.ReplenishmentStartHour:D2}:00 đến {_settings.ReplenishmentEndHour:D2}:00 sáng (hiện tại: {localNow:HH:mm}).");
            }
        }

        if (req.LoaiCapNhat == CmmsConstants.LoaiCapNhatKho.DieuChinhKiemKe && string.IsNullOrWhiteSpace(req.GhiChu))
            return ApiResponse<PhieuCapNhatTonKhoDto>.Fail("Điều chỉnh kiểm kê bắt buộc nhập ghi chú giải trình.");

        if (req.ChiTiet.Select(x => x.PhuTungId).Distinct().Count() != req.ChiTiet.Count)
            return ApiResponse<PhieuCapNhatTonKhoDto>.Fail("Không được chọn trùng mã phụ tùng trong cùng một phiếu.");

        foreach (var ct in req.ChiTiet)
        {
            if (!await _repo.PartExistsAsync(ct.PhuTungId))
                return ApiResponse<PhieuCapNhatTonKhoDto>.Fail($"Không tìm thấy phụ tùng '{ct.PhuTungId}'.");
            if (req.LoaiCapNhat == CmmsConstants.LoaiCapNhatKho.BoSungTuKhoNgoai && ct.SoLuongThayDoi <= 0)
                return ApiResponse<PhieuCapNhatTonKhoDto>.Fail("Số lượng bổ sung từ kho ngoài phải > 0.");
            if (req.LoaiCapNhat == CmmsConstants.LoaiCapNhatKho.DieuChinhKiemKe && ct.SoLuongThayDoi == 0)
                return ApiResponse<PhieuCapNhatTonKhoDto>.Fail("Số lượng điều chỉnh kiểm kê phải khác 0.");
        }

        var maPhieu = await _repo.NextStockAdjustmentCodeAsync(localNow.DateTime);
        var entity = PHIEU_CAP_NHAT_TON_KHO.Create(
            maPhieu,
            req.LoaiCapNhat,
            req.MaPhieuKhoNgoai,
            localNow.DateTime,
            nguoiLapId,
            req.GhiChu,
            req.ChiTiet.Select(c => new CHI_TIET_CAP_NHAT_TON_KHO
            {
                PhuTungId = c.PhuTungId,
                SoLuongThayDoi = c.SoLuongThayDoi,
                GhiChu = c.GhiChu?.Trim()
            }));

        // 5.1.1: Chưa cộng tồn kho ở bước lập; chỉ cập nhật tồn sau khi Quản lý nhà máy xác nhận
        await _repo.AddStockAdjustmentAsync(entity);
        await _uow.SaveChangesAsync();

        var saved = await _repo.GetStockAdjustmentReadOnlyAsync(maPhieu);
        return ApiResponse<PhieuCapNhatTonKhoDto>.Ok(MapCapNhatKhoDto(saved!), "Đã lập phiếu cập nhật tồn kho, đang chờ Quản lý nhà máy xác nhận.");
    }

    public async Task<ApiResponse<bool>> XacNhanCapNhatTonKhoAsync(
        string phieuId, bool laXacNhan, string nguoiXacNhanId, int actorTaiKhoanId)
    {
        var phieu = await _repo.GetStockAdjustmentWithDetailsAsync(phieuId);

        if (phieu == null) return ApiResponse<bool>.Fail("Không tìm thấy phiếu cập nhật tồn kho.");
        if (phieu.TrangThaiPhieu != CmmsConstants.TrangThaiCapNhatKho.ChoXacNhan)
            return ApiResponse<bool>.Fail("Phiếu cập nhật tồn kho đã được xử lý trước đó.");
        if (phieu.NguoiLapId == nguoiXacNhanId)
            return ApiResponse<bool>.Fail("Vi phạm kiểm soát chéo: Người xác nhận cập nhật tồn kho không được trùng với người lập phiếu.");

        await _uow.BeginTransactionAsync();
        try
        {
            var now = LocalNow;
            if (!laXacNhan)
            {
                phieu.Reject(nguoiXacNhanId, now);
                await _uow.SaveChangesAsync();
                await _audit.WriteAsync(actorTaiKhoanId, CmmsConstants.LoaiThaoTacLog.TuChoiCapNhatTonKho, phieuId,
                    $"Từ chối phiếu cập nhật tồn kho ({phieu.LoaiCapNhat}).");
                await _uow.CommitAsync();
                return ApiResponse<bool>.Ok(true, "Đã từ chối phiếu cập nhật tồn kho.");
            }

            var warnings = new List<string>();
            var partsById = await _repo.FindPartsByIdsAsync(phieu.ChiTiets.Select(c => c.PhuTungId));
            var pendingAdjustments = new List<(CHI_TIET_CAP_NHAT_TON_KHO Detail, PHU_TUNG Part)>();
            foreach (var ct in phieu.ChiTiets)
            {
                if (!partsById.TryGetValue(ct.PhuTungId, out var pt))
                {
                    await _uow.RollbackAsync();
                    return ApiResponse<bool>.Fail($"Không tìm thấy phụ tùng '{ct.PhuTungId}'.");
                }
                if (pt.SoLuongTonHienCo + ct.SoLuongThayDoi < 0)
                {
                    await _uow.RollbackAsync();
                    return ApiResponse<bool>.Fail($"Phụ tùng '{pt.TenPhuTung}' không thể điều chỉnh làm tồn kho bị âm.");
                }
                pendingAdjustments.Add((ct, pt));
            }

            foreach (var (ct, pt) in pendingAdjustments)
            {
                pt.AdjustStock(
                    ct.SoLuongThayDoi,
                    allowBelowReserved: phieu.LoaiCapNhat == CmmsConstants.LoaiCapNhatKho.DieuChinhKiemKe);
                if (pt.SoLuongTonHienCo <= pt.MucTonToiThieu)
                    warnings.Add($"Tồn kho thấp: {pt.TenPhuTung} (Hiện có: {pt.SoLuongTonHienCo} / Tối thiểu: {pt.MucTonToiThieu})");
                if (pt.SoLuongTonHienCo < pt.SoLuongDangDuTru)
                    warnings.Add($"Cảnh báo tồn khả dụng âm: {pt.TenPhuTung} (Hiện có: {pt.SoLuongTonHienCo} < Đang giữ chỗ dự trù: {pt.SoLuongDangDuTru})");
            }

            phieu.Confirm(nguoiXacNhanId, now);
            await _uow.SaveChangesAsync();

            var loaiLog = phieu.LoaiCapNhat == CmmsConstants.LoaiCapNhatKho.BoSungTuKhoNgoai
                ? CmmsConstants.LoaiThaoTacLog.XacNhanBoSungTonKho
                : CmmsConstants.LoaiThaoTacLog.DieuChinhKiemKe;

            await _audit.WriteAsync(actorTaiKhoanId, loaiLog, phieuId,
                $"Quản lý nhà máy xác nhận phiếu {phieu.LoaiCapNhat} (phiếu ngoài: {phieu.MaPhieuKhoNgoai ?? "N/A"}).");

            await _uow.CommitAsync();
            return ApiResponse<bool>.Ok(true, "Đã xác nhận cập nhật tồn kho và ghi nhật ký hệ thống.", warnings);
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<bool>.Fail($"Lỗi xác nhận cập nhật kho: {ex.Message}");
        }
    }

    public async Task<ApiResponse<List<PhieuDuTruXuatDto>>> GetPhieuXuatByLenhAsync(string? lenhBaoTriId, string? trangThai, string? ktvId = null)
    {
        var list = await _repo.QueryIssueSlipsAsync(lenhBaoTriId, trangThai, ktvId);
        return ApiResponse<List<PhieuDuTruXuatDto>>.Ok(list.Select(MapPhieuXuatDto).ToList());
    }

    public async Task<ApiResponse<PhieuDuTruXuatDto>> TaoPhieuDuTruAsync(TaoPhieuDuTruReq req, string nguoiLapId)
    {
        if (_workOrderPort != null)
        {
            var woStatus = await _workOrderPort.GetWorkOrderStatusAsync(req.LenhBaoTriId);
            if (woStatus == null)
                return ApiResponse<PhieuDuTruXuatDto>.Fail("Không tìm thấy lệnh bảo trì.");
            if (woStatus is CmmsConstants.TrangThaiLenh.DaDong
                or CmmsConstants.TrangThaiLenh.DaHuy
                or CmmsConstants.TrangThaiLenh.DaNghiemThu
                or CmmsConstants.TrangThaiLenh.DaHoanThanh)
                return ApiResponse<PhieuDuTruXuatDto>.Fail("Không thể lập phiếu dự trù cho lệnh đã hoàn thành, đã nghiệm thu, đã đóng hoặc đã hủy.");

            bool isAssignedKtv = !string.IsNullOrWhiteSpace(nguoiLapId)
                && await _workOrderPort.IsTechnicianAssignedToWorkOrderAsync(req.LenhBaoTriId, nguoiLapId);
            if (!isAssignedKtv)
                return ApiResponse<PhieuDuTruXuatDto>.Fail("Chỉ kỹ thuật viên được phân công thực hiện lệnh bảo trì này mới được tự lập phiếu dự trù phụ tùng sau khi nhận thông tin công việc.");
        }
        else
        {
            var lenh = await _repo.GetWorkOrderWithAssignmentsAsync(req.LenhBaoTriId);
            if (lenh == null) return ApiResponse<PhieuDuTruXuatDto>.Fail("Không tìm thấy lệnh bảo trì.");
            if (lenh.TrangThaiLenh is CmmsConstants.TrangThaiLenh.DaDong
                or CmmsConstants.TrangThaiLenh.DaHuy
                or CmmsConstants.TrangThaiLenh.DaNghiemThu
                or CmmsConstants.TrangThaiLenh.DaHoanThanh)
                return ApiResponse<PhieuDuTruXuatDto>.Fail("Không thể lập phiếu dự trù cho lệnh đã hoàn thành, đã nghiệm thu, đã đóng hoặc đã hủy.");

            bool isAssignedKtv = !string.IsNullOrWhiteSpace(nguoiLapId)
                && lenh.PhanCongKtvs.Any(p =>
                    p.KyThuatVienId == nguoiLapId
                    && p.TrangThaiPhanCong != CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen);
            if (!isAssignedKtv)
                return ApiResponse<PhieuDuTruXuatDto>.Fail("Chỉ kỹ thuật viên được phân công thực hiện lệnh bảo trì này mới được tự lập phiếu dự trù phụ tùng sau khi nhận thông tin công việc.");
        }

        if (req.ChiTiet.Count == 0)
            return ApiResponse<PhieuDuTruXuatDto>.Fail("Phiếu dự trù phải có ít nhất 1 phụ tùng.");
        if (req.ChiTiet.Select(x => x.PhuTungId).Distinct().Count() != req.ChiTiet.Count)
            return ApiResponse<PhieuDuTruXuatDto>.Fail("Không được chọn trùng mã phụ tùng trong cùng phiếu dự trù.");

        var now = LocalNow;
        await _uow.BeginTransactionAsync();
        try
        {
            var warnings = new List<string>();
            var maPhieu = await _repo.NextIssueSlipCodeAsync(now);
            var chiTiets = new List<CHI_TIET_PHIEU_XUAT>();
            var partsById = await _repo.FindPartsByIdsAsync(req.ChiTiet.Select(x => x.PhuTungId));
            var pendingReservations = new List<(ChiTietDuTruItemReq Item, PHU_TUNG Part)>();

            foreach (var item in req.ChiTiet)
            {
                if (item.SoLuongDuTru <= 0)
                {
                    await _uow.RollbackAsync();
                    return ApiResponse<PhieuDuTruXuatDto>.Fail("Số lượng dự trù phải > 0.");
                }

                if (!partsById.TryGetValue(item.PhuTungId, out var pt))
                {
                    await _uow.RollbackAsync();
                    return ApiResponse<PhieuDuTruXuatDto>.Fail($"Không tìm thấy phụ tùng '{item.PhuTungId}'.");
                }
                pendingReservations.Add((item, pt));
            }

            foreach (var (item, pt) in pendingReservations)
            {
                var khaDung = pt.SoLuongTonHienCo - pt.SoLuongDangDuTru;
                if (item.SoLuongDuTru > khaDung)
                    warnings.Add($"Thiếu tồn khả dụng: {pt.TenPhuTung} (Cần: {item.SoLuongDuTru}, Khả dụng: {khaDung}).");

                pt.Reserve(item.SoLuongDuTru, allowBackorder: true);
                chiTiets.Add(new CHI_TIET_PHIEU_XUAT
                {
                    PhieuXuatId = maPhieu,
                    PhuTungId = pt.PhuTungId,
                    SoLuongDuTru = item.SoLuongDuTru,
                    GhiChuGiaiTrinh = item.GhiChuGiaiTrinh?.Trim()
                });
            }

            await _repo.AddIssueSlipAsync(PHIEU_DU_TRU_XUAT_DUNG.Create(
                maPhieu,
                req.LenhBaoTriId,
                nguoiLapId,
                now,
                req.GhiChu,
                chiTiets));

            await _uow.SaveChangesAsync();
            await _uow.CommitAsync();

            var dto = await LoadPhieuXuatDtoAsync(maPhieu);
            return ApiResponse<PhieuDuTruXuatDto>.Ok(dto!,
                warnings.Count > 0 ? "Đã lập phiếu dự trù và giữ chỗ (có phụ tùng đang thiếu tồn khả dụng)." : "Đã lập phiếu dự trù và giữ chỗ phụ tùng đủ tồn.",
                warnings);
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<PhieuDuTruXuatDto>.Fail($"Lỗi lập phiếu dự trù: {ex.Message}");
        }
    }

    public async Task<ApiResponse<bool>> HuyPhieuDuTruAsync(string phieuXuatId, string? actorNhanVienId = null)
    {
        var phieu = await _repo.GetIssueSlipWithDetailsAsync(phieuXuatId);
        if (phieu == null) return ApiResponse<bool>.Fail("Không tìm thấy phiếu xuất phụ tùng.");
        if (phieu.TrangThaiPhieu is CmmsConstants.TrangThaiPhieuXuat.DaXacNhanTruTon or CmmsConstants.TrangThaiPhieuXuat.DaHuy)
            return ApiResponse<bool>.Fail("Không thể hủy phiếu đã xác nhận trừ tồn hoặc đã hủy.");
        if (!string.IsNullOrWhiteSpace(actorNhanVienId))
        {
            bool isAssignedKtv = phieu.LenhBaoTri.PhanCongKtvs.Any(p =>
                p.KyThuatVienId == actorNhanVienId
                && p.TrangThaiPhanCong != CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen);
            if (!isAssignedKtv)
                return ApiResponse<bool>.Fail("Chỉ kỹ thuật viên được phân công trên lệnh bảo trì mới được hủy phiếu dự trù.");
        }

        await _uow.BeginTransactionAsync();
        try
        {
            var partsById = await _repo.FindPartsByIdsAsync(phieu.ChiTiets.Select(c => c.PhuTungId));
            foreach (var ct in phieu.ChiTiets)
            {
                if (partsById.TryGetValue(ct.PhuTungId, out var pt))
                    pt.ReleaseReservation(ct.SoLuongDuTru, clampToZero: true);
            }

            phieu.Cancel();
            await _uow.SaveChangesAsync();
            await _uow.CommitAsync();
            return ApiResponse<bool>.Ok(true, "Đã hủy phiếu dự trù và giải phóng giữ chỗ tồn kho.");
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<bool>.Fail($"Lỗi hủy phiếu dự trù: {ex.Message}");
        }
    }

    public async Task<ApiResponse<PhieuDuTruXuatDto>> KhaiBaoThucDungAsync(string phieuXuatId, KhaiBaoThucDungReq req, string ktvId)
    {
        var phieu = await _repo.GetIssueSlipWithDetailsAsync(phieuXuatId);
        if (phieu == null) return ApiResponse<PhieuDuTruXuatDto>.Fail("Không tìm thấy phiếu xuất dùng.");
        if (phieu.LenhBaoTri.TrangThaiLenh is CmmsConstants.TrangThaiLenh.DaDong or CmmsConstants.TrangThaiLenh.DaHuy)
            return ApiResponse<PhieuDuTruXuatDto>.Fail("Lệnh bảo trì đã đóng hoặc hủy, không thể khai báo thực dùng.");
        if (phieu.TrangThaiPhieu is not (CmmsConstants.TrangThaiPhieuXuat.DangDuTru or CmmsConstants.TrangThaiPhieuXuat.DaKhaiBaoThucDung))
            return ApiResponse<PhieuDuTruXuatDto>.Fail($"Không thể khai báo thực dùng khi phiếu ở trạng thái '{phieu.TrangThaiPhieu}'.");
        if (string.IsNullOrWhiteSpace(ktvId) || !phieu.LenhBaoTri.PhanCongKtvs.Any(p =>
            p.KyThuatVienId == ktvId && p.TrangThaiPhanCong != CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen))
            return ApiResponse<PhieuDuTruXuatDto>.Fail("Bạn không phải là kỹ thuật viên được phân công thực hiện lệnh bảo trì của phiếu này nên không được phép khai báo vật tư thực dùng.");
        if (req.ChiTiet.Count == 0)
            return ApiResponse<PhieuDuTruXuatDto>.Fail("Danh sách khai báo thực dùng không được trống.");
        if (req.ChiTiet.Select(x => x.PhuTungId).Distinct().Count() != req.ChiTiet.Count)
            return ApiResponse<PhieuDuTruXuatDto>.Fail("Không được khai báo trùng mã phụ tùng trong cùng một phiếu.");
        if (req.ChiTiet.Count != phieu.ChiTiets.Count)
            return ApiResponse<PhieuDuTruXuatDto>.Fail("Phải khai báo số lượng thực dùng cho tất cả phụ tùng trong phiếu (nhập 0 nếu không dùng).");

        bool vuotDuTru = false;
        foreach (var item in req.ChiTiet)
        {
            if (item.SoLuongThucDung < 0)
                return ApiResponse<PhieuDuTruXuatDto>.Fail("Số lượng thực dùng không được âm.");

            var ct = phieu.ChiTiets.FirstOrDefault(c => c.PhuTungId == item.PhuTungId);
            if (ct == null)
                return ApiResponse<PhieuDuTruXuatDto>.Fail($"Phụ tùng '{item.PhuTungId}' không thuộc phiếu dự trù này.");

            if (item.SoLuongThucDung > ct.SoLuongDuTru)
            {
                vuotDuTru = true;
                if (string.IsNullOrWhiteSpace(item.GhiChuGiaiTrinh))
                    return ApiResponse<PhieuDuTruXuatDto>.Fail($"Phụ tùng '{item.PhuTungId}' dùng vượt dự trù ({item.SoLuongThucDung} > {ct.SoLuongDuTru}) bắt buộc nhập lý do giải trình.");
            }

            ct.SoLuongThucDung = item.SoLuongThucDung;
            ct.GhiChuGiaiTrinh = item.GhiChuGiaiTrinh?.Trim();
        }

        if (phieu.ChiTiets.Any(c => !c.SoLuongThucDung.HasValue))
            return ApiResponse<PhieuDuTruXuatDto>.Fail("Phải khai báo số lượng thực dùng cho tất cả phụ tùng trong phiếu (nhập 0 nếu không dùng).");

        // 4.4.4: Bước khai báo thực dùng KHÔNG trừ tồn kho vật lý
        phieu.SubmitActualUsage(ktvId, LocalNow, vuotDuTru);

        await _uow.SaveChangesAsync();
        var dto = await LoadPhieuXuatDtoAsync(phieuXuatId);
        return ApiResponse<PhieuDuTruXuatDto>.Ok(dto!,
            vuotDuTru
                ? "Đã khai báo thực dùng (có vượt dự trù -> chuyển sang ChoDuyetVuotDuTru)."
                : "Đã khai báo số lượng phụ tùng thực dùng, chờ Trưởng BP xác nhận xuất kho.");
    }

    public async Task<ApiResponse<PhieuDuTruXuatDto>> DuyetVuotDuTruAsync(
        string phieuXuatId, DuyetVuotDuTruReq req, string nguoiDuyetId)
    {
        var phieu = await _repo.GetIssueSlipWithDetailsAsync(phieuXuatId);
        if (phieu == null) return ApiResponse<PhieuDuTruXuatDto>.Fail("Không tìm thấy phiếu xuất dùng.");
        if (phieu.LenhBaoTri.TrangThaiLenh is CmmsConstants.TrangThaiLenh.DaDong or CmmsConstants.TrangThaiLenh.DaHuy)
            return ApiResponse<PhieuDuTruXuatDto>.Fail("Lệnh bảo trì đã đóng hoặc hủy, không thể duyệt vượt dự trù.");
        if (phieu.TrangThaiPhieu != CmmsConstants.TrangThaiPhieuXuat.ChoDuyetVuotDuTru)
            return ApiResponse<PhieuDuTruXuatDto>.Fail("Phiếu không ở trạng thái chờ duyệt vượt dự trù.");

        var now = LocalNow;
        if (!req.LaPheDuyet)
        {
            if (string.IsNullOrWhiteSpace(req.GhiChu))
                return ApiResponse<PhieuDuTruXuatDto>.Fail("Bắt buộc nhập lý do khi từ chối duyệt vượt dự trù để KTV khai báo lại.");

            phieu.RejectOverReserve(nguoiDuyetId, now, req.GhiChu);

            await _uow.SaveChangesAsync();
            var rejectedDto = await LoadPhieuXuatDtoAsync(phieuXuatId);
            return ApiResponse<PhieuDuTruXuatDto>.Ok(rejectedDto!, "Đã từ chối duyệt vượt dự trù, trả phiếu về DangDuTru để KTV khai báo lại.");
        }

        var partsById = await _repo.FindPartsByIdsAsync(phieu.ChiTiets.Select(c => c.PhuTungId));
        foreach (var ct in phieu.ChiTiets)
        {
            partsById.TryGetValue(ct.PhuTungId, out var pt);
            decimal thucDung = ct.SoLuongThucDung ?? 0;
            if (pt == null || pt.SoLuongTonHienCo < thucDung)
                return ApiResponse<PhieuDuTruXuatDto>.Fail($"Không thể duyệt vượt dự trù: '{pt?.TenPhuTung ?? ct.PhuTungId}' không đủ tồn kho thực tế (Hiện có: {pt?.SoLuongTonHienCo ?? 0}, Thực dùng: {thucDung}).");
        }

        phieu.ApproveOverReserve(nguoiDuyetId, now);

        await _uow.SaveChangesAsync();
        var dto = await LoadPhieuXuatDtoAsync(phieuXuatId);
        return ApiResponse<PhieuDuTruXuatDto>.Ok(dto!, "Đã duyệt bổ sung vượt dự trù.");
    }

    public async Task<ApiResponse<PhieuDuTruXuatDto>> XacNhanXuatDungAsync(
        string phieuXuatId, string nguoiXacNhanId, int actorTaiKhoanId = 0)
    {
        var phieu = await _repo.GetIssueSlipWithDetailsAsync(phieuXuatId);
        if (phieu == null) return ApiResponse<PhieuDuTruXuatDto>.Fail("Không tìm thấy phiếu xuất dùng.");
        if (phieu.LenhBaoTri.TrangThaiLenh is CmmsConstants.TrangThaiLenh.DaDong or CmmsConstants.TrangThaiLenh.DaHuy)
            return ApiResponse<PhieuDuTruXuatDto>.Fail("Lệnh bảo trì đã đóng hoặc hủy, không thể xác nhận xuất dùng.");
        if (phieu.LenhBaoTri.TrangThaiLenh is not (CmmsConstants.TrangThaiLenh.DaHoanThanh or CmmsConstants.TrangThaiLenh.DaNghiemThu))
            return ApiResponse<PhieuDuTruXuatDto>.Fail("Trưởng bộ phận bảo trì chỉ được xác nhận xuất kho khi đã có thông tin kết thúc công việc từ kỹ thuật viên.");
        if (phieu.TrangThaiPhieu != CmmsConstants.TrangThaiPhieuXuat.DaKhaiBaoThucDung)
            return ApiResponse<PhieuDuTruXuatDto>.Fail("Chỉ được xác nhận xuất trừ tồn khi phiếu ở trạng thái DaKhaiBaoThucDung (và đã duyệt vượt nếu có).");

        var now = LocalNow;
        await _uow.BeginTransactionAsync();
        try
        {
            var warnings = new List<string>();
            var partsById = await _repo.FindPartsByIdsAsync(phieu.ChiTiets.Select(c => c.PhuTungId));
            var pendingConsumptions = new List<(CHI_TIET_PHIEU_XUAT Detail, PHU_TUNG Part, decimal ActualUsed)>();
            foreach (var ct in phieu.ChiTiets)
            {
                if (!partsById.TryGetValue(ct.PhuTungId, out var pt))
                {
                    await _uow.RollbackAsync();
                    return ApiResponse<PhieuDuTruXuatDto>.Fail($"Không tìm thấy phụ tùng '{ct.PhuTungId}'.");
                }

                decimal thucDung = ct.SoLuongThucDung ?? 0;
                if (pt.SoLuongTonHienCo < thucDung)
                {
                    await _uow.RollbackAsync();
                    return ApiResponse<PhieuDuTruXuatDto>.Fail($"Không đủ tồn kho thực tế cho '{pt.TenPhuTung}' (Hiện có: {pt.SoLuongTonHienCo}, Cần xuất: {thucDung}).");
                }
                pendingConsumptions.Add((ct, pt, thucDung));
            }

            foreach (var (ct, pt, thucDung) in pendingConsumptions)
            {
                pt.Consume(thucDung, ct.SoLuongDuTru, allowBelowReserved: true);

                if (pt.SoLuongTonHienCo <= pt.MucTonToiThieu)
                    warnings.Add($"Cảnh báo tồn kho tối thiểu: {pt.TenPhuTung} (Còn: {pt.SoLuongTonHienCo} / Tối thiểu: {pt.MucTonToiThieu})");
                if (pt.SoLuongTonHienCo < pt.SoLuongDangDuTru)
                    warnings.Add($"Cảnh báo tồn khả dụng âm: {pt.TenPhuTung} (Hiện có: {pt.SoLuongTonHienCo} < Đang giữ chỗ dự trù: {pt.SoLuongDangDuTru})");
            }

            phieu.ConfirmDeductStock(nguoiXacNhanId, now);

            await _uow.SaveChangesAsync();
            await _audit.WriteAsync(
                actorTaiKhoanId > 0 ? actorTaiKhoanId : null,
                CmmsConstants.LoaiThaoTacLog.XacNhanXuatDung,
                phieuXuatId,
                $"Xác nhận xuất dùng phụ tùng cho lệnh {phieu.LenhBaoTriId} ({phieu.ChiTiets.Count} hạng mục).");
            await _uow.CommitAsync();

            var dto = await LoadPhieuXuatDtoAsync(phieuXuatId);
            return ApiResponse<PhieuDuTruXuatDto>.Ok(dto!, "Đã xác nhận xuất dùng, trừ tồn kho vật lý và khóa sổ phiếu xuất.", warnings);
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<PhieuDuTruXuatDto>.Fail($"Lỗi xác nhận xuất dùng: {ex.Message}");
        }
    }

    private async Task<PhieuDuTruXuatDto?> LoadPhieuXuatDtoAsync(string phieuXuatId)
    {
        var entity = await _repo.GetIssueSlipReadOnlyAsync(phieuXuatId);
        return entity == null ? null : MapPhieuXuatDto(entity);
    }

    private static bool IsValidLoaiPhuTung(string loai) => loai is
        CmmsConstants.LoaiPhuTung.CoKhi or CmmsConstants.LoaiPhuTung.Dien
        or CmmsConstants.LoaiPhuTung.TieuHao or CmmsConstants.LoaiPhuTung.DungCu;

    internal static PhuTungDto MapPhuTungDto(PHU_TUNG p) => new()
    {
        PhuTungId = p.PhuTungId,
        TenPhuTung = p.TenPhuTung,
        LoaiPhuTung = p.LoaiPhuTung,
        QuyCach = p.QuyCach,
        DonViTinh = p.DonViTinh,
        SoLuongTonHienCo = p.SoLuongTonHienCo,
        SoLuongDangDuTru = p.SoLuongDangDuTru,
        MucTonToiThieu = p.MucTonToiThieu,
        MoTa = p.MoTa
    };

    internal static PhieuCapNhatTonKhoDto MapCapNhatKhoDto(PHIEU_CAP_NHAT_TON_KHO p) => new()
    {
        PhieuCapNhatId = p.PhieuCapNhatId,
        LoaiCapNhat = p.LoaiCapNhat,
        MaPhieuKhoNgoai = p.MaPhieuKhoNgoai,
        ThoiDiemLap = p.ThoiDiemLap,
        NguoiLapId = p.NguoiLapId,
        TenNguoiLap = p.NguoiLap.HoTen,
        NguoiXacNhanId = p.NguoiXacNhanId,
        TenNguoiXacNhan = p.NguoiXacNhan?.HoTen,
        ThoiDiemXacNhan = p.ThoiDiemXacNhan,
        TrangThaiPhieu = p.TrangThaiPhieu,
        GhiChu = p.GhiChu,
        ChiTiet = p.ChiTiets.Select(c => new ChiTietCapNhatTonKhoDto
        {
            ChiTietCapNhatId = c.ChiTietCapNhatId,
            PhuTungId = c.PhuTungId,
            TenPhuTung = c.PhuTung.TenPhuTung,
            DonViTinh = c.PhuTung.DonViTinh,
            SoLuongThayDoi = c.SoLuongThayDoi,
            GhiChu = c.GhiChu
        }).ToList()
    };

    internal static PhieuDuTruXuatDto MapPhieuXuatDto(PHIEU_DU_TRU_XUAT_DUNG p) => new()
    {
        PhieuXuatId = p.PhieuXuatId,
        LenhBaoTriId = p.LenhBaoTriId,
        TrangThaiLenh = p.LenhBaoTri?.TrangThaiLenh,
        ThietBiId = p.LenhBaoTri?.ThietBiId,
        TenThietBi = p.LenhBaoTri?.ThietBi?.TenThietBi,
        NoiDungCongViec = p.LenhBaoTri?.NoiDungCongViec,
        NguoiLapDuTruId = p.NguoiLapDuTruId,
        TenNguoiLap = p.NguoiLapDuTru?.HoTen ?? p.NguoiLapDuTruId,
        ThoiDiemLap = p.ThoiDiemLap,
        NguoiKhaiBaoId = p.NguoiKhaiBaoId,
        TenNguoiKhaiBao = p.NguoiKhaiBao?.HoTen,
        ThoiDiemKhaiBao = p.ThoiDiemKhaiBao,
        NguoiDuyetVuotId = p.NguoiDuyetVuotId,
        TenNguoiDuyetVuot = p.NguoiDuyetVuot?.HoTen,
        ThoiDiemDuyetVuot = p.ThoiDiemDuyetVuot,
        NguoiXacNhanXuatId = p.NguoiXacNhanXuatId,
        TenNguoiXacNhanXuat = p.NguoiXacNhanXuat?.HoTen,
        ThoiDiemXacNhan = p.ThoiDiemXacNhan,
        TrangThaiPhieu = p.TrangThaiPhieu,
        GhiChu = p.GhiChu,
        ChiTiet = p.ChiTiets.Select(c => new ChiTietPhieuXuatDto
        {
            ChiTietId = c.ChiTietId,
            PhuTungId = c.PhuTungId,
            TenPhuTung = c.PhuTung.TenPhuTung,
            DonViTinh = c.PhuTung.DonViTinh,
            SoLuongDuTru = c.SoLuongDuTru,
            SoLuongThucDung = c.SoLuongThucDung,
            TonKhoHienCo = c.PhuTung.SoLuongTonHienCo,
            TonKhoKhaDung = c.PhuTung.SoLuongTonHienCo - c.PhuTung.SoLuongDangDuTru,
            GhiChuGiaiTrinh = c.GhiChuGiaiTrinh
        }).ToList()
    };
}
