using CMMS.Backend.Domain.States.LenhBaoTri;
using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Repositories.Adapters;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Contracts;
using CMMS.Backend.Services.Events;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.Domain.Abstractions;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.Extensions.DependencyInjection;

namespace CMMS.Backend.Services.Implementations;

public class LenhBaoTriService : ILenhBaoTriService, IWorkOrderPort
{
    private readonly ILenhBaoTriRepository _repo;
    private readonly IUnitOfWork _uow;
    private readonly IKhoInventoryPort _khoPort;
    private readonly IEquipmentPort _equipmentPort;
    private readonly IDomainEventBus _eventBus;
    private readonly IWorkOrderStateRegistry _stateRegistry;
    private readonly DocumentSubmissionValidator _documentValidator;
    private readonly IAuditWriter _audit;
    private readonly TimeProvider _timeProvider;

    private DateTime LocalNow => _timeProvider.GetLocalNow().DateTime;

    [ActivatorUtilitiesConstructor]
    public LenhBaoTriService(
        ILenhBaoTriRepository repo,
        IUnitOfWork uow,
        IKhoInventoryPort khoPort,
        IEquipmentPort equipmentPort,
        IDomainEventBus eventBus,
        IWorkOrderStateRegistry stateRegistry,
        DocumentSubmissionValidator documentValidator,
        IAuditWriter audit,
        TimeProvider? timeProvider = null)
    {
        _repo = repo;
        _uow = uow;
        _khoPort = khoPort;
        _equipmentPort = equipmentPort;
        _eventBus = eventBus;
        _stateRegistry = stateRegistry;
        _documentValidator = documentValidator;
        _audit = audit;
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    internal LenhBaoTriService(CmmsDbContext db, AuditLogHelper audit, TimeProvider? timeProvider = null)
        : this(
            new EfLenhBaoTriRepository(db),
            new EfUnitOfWork(db),
            new EfKhoInventoryPort(db),
            new EfEquipmentPort(db),
            new DirectDomainEventBus(new WorkOrderLifecycleCrossModuleHandler(
                db, new EfEquipmentPort(db), new EfKhoInventoryPort(db))),
            new WorkOrderStateRegistry(),
            new DocumentSubmissionValidator(),
            new AuditHelperAdapter(audit),
            timeProvider) { }

    public Task<bool> WorkOrderExistsAsync(string lenhBaoTriId, CancellationToken ct = default)
        => _repo.ExistsWorkOrderAsync(lenhBaoTriId);

    public Task<string?> GetWorkOrderStatusAsync(string lenhBaoTriId, CancellationToken ct = default)
        => _repo.GetWorkOrderStatusAsync(lenhBaoTriId);

    public Task<bool> IsTechnicianAssignedToWorkOrderAsync(string lenhBaoTriId, string nhanVienId, CancellationToken ct = default)
        => _repo.IsTechnicianAssignedAsync(lenhBaoTriId, nhanVienId);

    public async Task<ApiResponse<List<LenhBaoTriDto>>> GetDanhSachAsync(
        string? loaiLenh, string? trangThai, string? thietBiId, string? ktvId, DateTime? tuNgay, DateTime? denNgay)
    {
        var now = LocalNow;
        var list = await _repo.QueryWorkOrdersAsync(loaiLenh, trangThai, thietBiId, ktvId, tuNgay, denNgay);
        return ApiResponse<List<LenhBaoTriDto>>.Ok(list.Select(l => MapDto(l, now)).ToList());
    }

    public async Task<ApiResponse<LenhBaoTriDetailDto>> GetDetailAsync(string lenhBaoTriId)
    {
        var l = await _repo.GetDetailReadOnlyAsync(lenhBaoTriId);
        if (l == null) return ApiResponse<LenhBaoTriDetailDto>.Fail("Không tìm thấy lệnh bảo trì.");

        var baseDto = MapDto(l, LocalNow);
        var dto = new LenhBaoTriDetailDto
        {
            LenhBaoTriId = baseDto.LenhBaoTriId,
            ThietBiId = baseDto.ThietBiId,
            TenThietBi = baseDto.TenThietBi,
            LoaiLenh = baseDto.LoaiLenh,
            YeuCauId = baseDto.YeuCauId,
            KeHoachId = baseDto.KeHoachId,
            NoiDungCongViec = baseDto.NoiDungCongViec,
            MucUuTienId = baseDto.MucUuTienId,
            TenMucUuTien = baseDto.TenMucUuTien,
            MaMauHienThi = baseDto.MaMauHienThi,
            ThoiGianDuKienBatDau = baseDto.ThoiGianDuKienBatDau,
            ThoiGianDuKienKetThuc = baseDto.ThoiGianDuKienKetThuc,
            ThoiDiemThucTeBatDau = baseDto.ThoiDiemThucTeBatDau,
            ThoiDiemThucTeKetThuc = baseDto.ThoiDiemThucTeKetThuc,
            LyDoTamDung = baseDto.LyDoTamDung,
            TrangThaiLenh = baseDto.TrangThaiLenh,
            TinhTrangSauBaoTri = baseDto.TinhTrangSauBaoTri,
            NguoiBanGiaoId = baseDto.NguoiBanGiaoId,
            TenNguoiBanGiao = baseDto.TenNguoiBanGiao,
            NguoiKyNhanId = baseDto.NguoiKyNhanId,
            TenNguoiKyNhan = baseDto.TenNguoiKyNhan,
            ThoiDiemNghiemThu = baseDto.ThoiDiemNghiemThu,
            NhanXetNghiemThu = baseDto.NhanXetNghiemThu,
            NguoiTaoId = baseDto.NguoiTaoId,
            NguoiDuyetDongId = baseDto.NguoiDuyetDongId,
            IsTreHan = baseDto.IsTreHan,
            MaLoiSoBoId = l.YeuCau?.MaLoiId,
            TenLoaiSuCoSoBo = l.YeuCau?.MaLoi?.TenLoaiSuCo,
            ThoiDiemBaoHong = l.YeuCau?.ThoiDiemGui,
            TongGioCongThucTe = Math.Round(l.PhanCongKtvs.Sum(p => p.SoGioCongThucTe), 2),
            PhanCong = l.PhanCongKtvs.OrderBy(p => p.KhungGioBatDau).Select(p => new PhanCongKtvDto
            {
                PhanCongId = p.PhanCongId,
                LenhBaoTriId = p.LenhBaoTriId,
                KyThuatVienId = p.KyThuatVienId,
                TenKyThuatVien = p.KyThuatVien.HoTen,
                CaLamViec = p.KyThuatVien.CaLamViec,
                NguoiPhanCongId = p.NguoiPhanCongId,
                ThoiDiemPhanCong = p.ThoiDiemPhanCong,
                KhungGioBatDau = p.KhungGioBatDau,
                KhungGioKetThuc = p.KhungGioKetThuc,
                VaiTroTrongLenh = p.VaiTroTrongLenh,
                SoGioCongThucTe = p.SoGioCongThucTe,
                TrangThaiPhanCong = p.TrangThaiPhanCong
            }).ToList(),
            KetQuaChecklist = l.KetQuaChecklists.OrderBy(k => k.HangMuc.ThuTuThucHien).Select(k => new KetQuaChecklistDto
            {
                KetQuaId = k.KetQuaId,
                LenhBaoTriId = k.LenhBaoTriId,
                HangMucId = k.HangMucId,
                NhomBoPhan = k.HangMuc.NhomBoPhan,
                NoiDungCongViec = k.HangMuc.NoiDungCongViec,
                KieuKetQua = k.HangMuc.KieuKetQua,
                GiaTriMin = k.HangMuc.GiaTriMin,
                GiaTriMax = k.HangMuc.GiaTriMax,
                DonViDo = k.HangMuc.DonViDo,
                GiaTriDoThucTe = k.GiaTriDoThucTe,
                KetLuan = k.KetLuan,
                NguoiKiemTraId = k.NguoiKiemTraId,
                TenNguoiKiemTra = k.NguoiKiemTra.HoTen,
                ThoiDiemKiemTra = k.ThoiDiemKiemTra,
                GhiChu = k.GhiChu
            }).ToList(),
            BaoCaoSuCo = l.BaoCaoSuCo == null ? null : new BaoCaoSuCoDto
            {
                BaoCaoSuCoId = l.BaoCaoSuCo.BaoCaoSuCoId,
                LenhBaoTriId = l.BaoCaoSuCo.LenhBaoTriId,
                MaLoiChinhThucId = l.BaoCaoSuCo.MaLoiChinhThucId,
                TenLoaiSuCo = l.BaoCaoSuCo.MaLoiChinhThuc.TenLoaiSuCo,
                CoDungMay = l.BaoCaoSuCo.CoDungMay,
                ThoiDiemXayRa = l.BaoCaoSuCo.ThoiDiemXayRa,
                ThoiDiemKhoiPhuc = l.BaoCaoSuCo.ThoiDiemKhoiPhuc,
                MoTaHuHong = l.BaoCaoSuCo.MoTaHuHong,
                NguyenNhanGocRe = l.BaoCaoSuCo.NguyenNhanGocRe,
                MucDoAnhHuongPhanTram = l.BaoCaoSuCo.MucDoAnhHuongPhanTram,
                BienPhapKhacPhuc = l.BaoCaoSuCo.BienPhapKhacPhuc,
                NguoiLapBaoCaoId = l.BaoCaoSuCo.NguoiLapBaoCaoId,
                TenNguoiLap = l.BaoCaoSuCo.NguoiLapBaoCao.HoTen,
                LaBaiHocTieuBieu = await _repo.IsTypicalLessonAsync(l.BaoCaoSuCo.BaoCaoSuCoId)
            },
            PhieuVatTu = l.PhieuDuTruXuatDungs.OrderBy(p => p.ThoiDiemLap).Select(KhoService.MapPhieuXuatDto).ToList()
        };

        return ApiResponse<LenhBaoTriDetailDto>.Ok(dto);
    }

    public async Task<ApiResponse<LenhBaoTriDto>> TaoLenhTuYeuCauAsync(TaoLenhTuYeuCauReq req, string nguoiTaoId, int actorTaiKhoanId = 0)
    {
        var (yc, equipmentStatus, hasExistingActiveWo) = await _repo.GetRequestForWorkOrderCreationAsync(req.YeuCauId);
        if (yc == null) return ApiResponse<LenhBaoTriDto>.Fail("Không tìm thấy yêu cầu báo hỏng.");
        if (equipmentStatus == CmmsConstants.TrangThaiThietBi.NgungSuDung)
            return ApiResponse<LenhBaoTriDto>.Fail("Thiết bị đã ngừng sử dụng, không thể tạo lệnh sửa chữa.");
        if (yc.TrangThaiYeuCau != CmmsConstants.TrangThaiYeuCau.DaPheDuyet)
            return ApiResponse<LenhBaoTriDto>.Fail("Chỉ được tạo lệnh sửa chữa từ yêu cầu đã được phê duyệt.");
        if (hasExistingActiveWo)
            return ApiResponse<LenhBaoTriDto>.Fail("Yêu cầu báo hỏng này đã được tạo lệnh sửa chữa.");
        if (req.ThoiGianDuKienBatDau >= req.ThoiGianDuKienKetThuc)
            return ApiResponse<LenhBaoTriDto>.Fail("Thời gian dự kiến kết thúc phải sau thời gian bắt đầu.");
        if (string.IsNullOrWhiteSpace(req.NoiDungCongViec))
            return ApiResponse<LenhBaoTriDto>.Fail("Vui lòng nhập nội dung công việc sửa chữa.");

        var now = LocalNow;
        await _uow.BeginTransactionAsync();
        try
        {
            var prefix = $"WO-{now:yyyyMM}-";
            var existingCodes = await _repo.GetWorkOrderCodesWithPrefixAsync(prefix);
            var woId = CodeGeneratorHelper.NextMonthlyCodeFromList(existingCodes, "WO", now);

            var lenh = LENH_BAO_TRI.CreateIncident(
                woId,
                yc.ThietBiId,
                yc.YeuCauId,
                req.NoiDungCongViec,
                yc.MucUuTienChinhThucId ?? yc.MucUuTienDeXuatId,
                req.ThoiGianDuKienBatDau,
                req.ThoiGianDuKienKetThuc,
                nguoiTaoId);

            var auditLabel = _documentValidator.ValidateAndBuildAuditLabel(lenh);
            await _repo.AddWorkOrderAsync(lenh);
            _repo.MarkRequestInProgress(yc);

            await _uow.SaveChangesAsync();
            await _audit.WriteAsync(
                actorTaiKhoanId > 0 ? actorTaiKhoanId : null,
                CmmsConstants.LoaiThaoTacLog.PhatLenhBaoTri,
                woId,
                $"Khởi tạo {auditLabel} từ yêu cầu báo hỏng {yc.YeuCauId} cho thiết bị {yc.ThietBiId}.");
            await _uow.CommitAsync();

            var saved = await _repo.GetDetailReadOnlyAsync(woId) ?? lenh;
            return ApiResponse<LenhBaoTriDto>.Ok(MapDto(saved, now), "Đã khởi tạo lệnh sửa chữa.");
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<LenhBaoTriDto>.Fail($"Lỗi khởi tạo lệnh: {ex.Message}");
        }
    }

    public async Task<ApiResponse<LenhBaoTriDto>> DoiLichAsync(string lenhBaoTriId, DoiLichLenhReq req)
    {
        var lenh = await _repo.GetWithRescheduleInfoAsync(lenhBaoTriId);
        if (lenh == null) return ApiResponse<LenhBaoTriDto>.Fail("Không tìm thấy lệnh bảo trì.");

        try
        {
            _stateRegistry.Resolve(lenh.TrangThaiLenh).EnsureCanReschedule(lenh);
        }
        catch (InvalidStateTransitionException)
        {
            return ApiResponse<LenhBaoTriDto>.Fail("Không thể dời lịch cho lệnh đã hoàn thành/đóng/hủy.");
        }

        if (req.ThoiGianDuKienBatDau >= req.ThoiGianDuKienKetThuc)
            return ApiResponse<LenhBaoTriDto>.Fail("Thời gian dự kiến kết thúc phải sau thời gian bắt đầu.");
        if (lenh.ThoiDiemThucTeBatDau.HasValue && req.ThoiGianDuKienKetThuc < lenh.ThoiDiemThucTeBatDau.Value)
            return ApiResponse<LenhBaoTriDto>.Fail("Thời gian dự kiến kết thúc mới không được trước thời điểm thực tế đã bắt đầu.");

        lenh.Reschedule(req.ThoiGianDuKienBatDau, req.ThoiGianDuKienKetThuc);
        await _uow.SaveChangesAsync();

        var warnings = lenh.PhanCongKtvs
            .Where(p => p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DaGiao
                     && (p.KhungGioBatDau < req.ThoiGianDuKienBatDau || p.KhungGioKetThuc > req.ThoiGianDuKienKetThuc))
            .Select(p => $"Cảnh báo: Khung giờ phân công của KTV '{p.KyThuatVien.HoTen}' ({p.KhungGioBatDau:dd/MM HH:mm}–{p.KhungGioKetThuc:dd/MM HH:mm}) nằm ngoài lịch mới của lệnh.")
            .ToList();

        return ApiResponse<LenhBaoTriDto>.Ok(MapDto(lenh, LocalNow), "Đã dời lịch lệnh bảo trì.", warnings);
    }

    public async Task<ApiResponse<List<ChuyenMonKtvDto>>> GetHoSoKtvAsync(
        string? thietBiId = null, DateTime? tuGio = null, DateTime? denGio = null)
    {
        string? targetNhomId = null;
        if (!string.IsNullOrWhiteSpace(thietBiId))
        {
            var tbKey = thietBiId.Trim();
            targetNhomId = await _repo.GetEquipmentGroupIdAsync(tbKey);
            if (targetNhomId == null)
                return ApiResponse<List<ChuyenMonKtvDto>>.Fail($"Không tìm thấy thiết bị '{tbKey}'.");
        }

        if (tuGio.HasValue != denGio.HasValue || (tuGio.HasValue && tuGio.Value >= denGio!.Value))
            return ApiResponse<List<ChuyenMonKtvDto>>.Fail("Khoảng thời gian lọc KTV khả dụng không hợp lệ.");

        bool filterAvailableOnly = targetNhomId != null || tuGio.HasValue;
        var ktvs = await _repo.QueryTechniciansWithSkillsAsync(filterAvailableOnly, targetNhomId);

        if (tuGio.HasValue && denGio.HasValue)
        {
            var busyKtvIds = await _repo.GetBusyTechnicianIdsInWindowAsync(tuGio.Value, denGio.Value);
            ktvs = ktvs
                .Where(n => IsWithinShift(n.CaLamViec, tuGio.Value, denGio.Value) && !busyKtvIds.Contains(n.NhanVienId))
                .ToList();
        }

        var result = ktvs.Select(n => new ChuyenMonKtvDto
        {
            NhanVienId = n.NhanVienId,
            HoTen = n.HoTen,
            ChuyenNganh = n.ChuyenNganh,
            BacTho = n.BacTho,
            CaLamViec = n.CaLamViec,
            TrangThaiSanSang = n.TrangThaiSanSang,
            NhomThietBi = n.ChuyenMonKtvs.Select(c => new NhomKtvItemDto
            {
                NhomThietBiId = c.NhomThietBiId,
                TenNhom = c.NhomThietBi.TenNhom,
                GhiChu = c.GhiChu
            }).ToList()
        }).ToList();

        return ApiResponse<List<ChuyenMonKtvDto>>.Ok(result);
    }

    public async Task<ApiResponse<bool>> CapNhatChuyenMonKtvAsync(string nhanVienId, CapNhatChuyenMonKtvReq req)
    {
        var nv = await _repo.FindEmployeeAsync(nhanVienId);
        if (nv == null) return ApiResponse<bool>.Fail("Không tìm thấy kỹ thuật viên.");
        if (nv.TrangThai != CmmsConstants.TrangThaiNhanVien.DangLamViec)
            return ApiResponse<bool>.Fail("Nhân viên đã ngừng công tác, không thể cập nhật chuyên môn.");

        var distinctGroups = req.DanhSachNhom
            .Where(x => !string.IsNullOrWhiteSpace(x.NhomThietBiId))
            .GroupBy(x => x.NhomThietBiId.Trim())
            .Select(g => (NhomId: g.Key, GhiChu: g.First().GhiChu))
            .ToList();

        if (distinctGroups.Count > 3)
            return ApiResponse<bool>.Fail("Ràng buộc nghiệp vụ: Mỗi kỹ thuật viên chỉ được phụ trách tối đa 3 nhóm thiết bị.");

        foreach (var item in distinctGroups)
        {
            if (!await _repo.EquipmentGroupExistsAsync(item.NhomId))
                return ApiResponse<bool>.Fail($"Nhóm thiết bị '{item.NhomId}' không tồn tại.");
        }

        await _uow.BeginTransactionAsync();
        try
        {
            await _repo.ReplaceTechnicianSkillsAsync(nhanVienId, distinctGroups);
            await _uow.SaveChangesAsync();
            await _uow.CommitAsync();
            return ApiResponse<bool>.Ok(true, "Đã cập nhật hồ sơ chuyên môn kỹ thuật viên.");
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<bool>.Fail($"Lỗi cập nhật chuyên môn KTV: {ex.Message}");
        }
    }

    public async Task<ApiResponse<PhanCongKtvDto>> PhanCongKtvAsync(
        string lenhBaoTriId, PhanCongKtvReq req, string nguoiPhanCongId)
    {
        var lenh = await _repo.GetWithAssignmentsAndEquipmentAsync(lenhBaoTriId);
        if (lenh == null) return ApiResponse<PhanCongKtvDto>.Fail("Không tìm thấy lệnh bảo trì.");

        try
        {
            _stateRegistry.Resolve(lenh.TrangThaiLenh).EnsureCanAssignTechnician(lenh);
        }
        catch (InvalidStateTransitionException)
        {
            return ApiResponse<PhanCongKtvDto>.Fail("Lệnh bảo trì đã ở trạng thái không cho phép phân công thêm.");
        }

        if (req.KhungGioBatDau >= req.KhungGioKetThuc)
            return ApiResponse<PhanCongKtvDto>.Fail("Khung giờ kết thúc phải sau khung giờ bắt đầu.");

        var vaiTro = string.IsNullOrWhiteSpace(req.VaiTroTrongLenh)
            ? CmmsConstants.VaiTroTrongLenh.ThoChinh
            : req.VaiTroTrongLenh.Trim();
        if (vaiTro is not (CmmsConstants.VaiTroTrongLenh.ThoChinh or CmmsConstants.VaiTroTrongLenh.ThoPhu))
            return ApiResponse<PhanCongKtvDto>.Fail("Vai trò trong lệnh không hợp lệ (chọn ThoChinh hoặc ThoPhu).");

        var ktv = await _repo.FindEmployeeAsync(req.KyThuatVienId);
        if (ktv == null || ktv.TrangThai != CmmsConstants.TrangThaiNhanVien.DangLamViec || ktv.TrangThaiSanSang == CmmsConstants.TrangThaiSanSang.NghiPhep)
            return ApiResponse<PhanCongKtvDto>.Fail("Kỹ thuật viên không tồn tại hoặc đang nghỉ phép / ngừng công tác.");

        var equipInfo = await _equipmentPort.GetEquipmentBasicAsync(lenh.ThietBiId);
        var groupId = equipInfo?.NhomThietBiId ?? lenh.ThietBi.NhomThietBiId;

        if (!await _repo.HasSkillForGroupAsync(req.KyThuatVienId, groupId))
            return ApiResponse<PhanCongKtvDto>.Fail($"KTV '{ktv.HoTen}' chưa được gán chuyên môn cho nhóm thiết bị '{groupId}'.");

        if (!IsWithinShift(ktv.CaLamViec, req.KhungGioBatDau, req.KhungGioKetThuc))
            return ApiResponse<PhanCongKtvDto>.Fail($"Khung giờ phân công ({req.KhungGioBatDau:HH:mm}–{req.KhungGioKetThuc:HH:mm}) không nằm trong ca làm việc ({ktv.CaLamViec}) của KTV.");

        if (await _repo.HasOverlappingAssignmentSameWoAsync(lenhBaoTriId, req.KyThuatVienId, req.KhungGioBatDau, req.KhungGioKetThuc))
            return ApiResponse<PhanCongKtvDto>.Fail($"KTV '{ktv.HoTen}' đã được phân công trong khung giờ này ở chính lệnh {lenhBaoTriId}.");

        var overlapList = await _repo.GetOverlappingAssignmentsOtherWosAsync(
            lenhBaoTriId, req.KyThuatVienId, req.KhungGioBatDau, req.KhungGioKetThuc);

        var excludedIds = overlapList.Select(x => x.PhanCongId).ToHashSet();
        if (lenh.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien)
        {
            var otherRunning = await _repo.FindOtherRunningWoForKtvAsync(lenhBaoTriId, req.KyThuatVienId, excludedIds);
            if (otherRunning != null)
                return ApiResponse<PhanCongKtvDto>.Fail($"KTV '{ktv.HoTen}' đang thực hiện trực tiếp lệnh '{otherRunning}', không thể gán trạng thái DangLam đồng thời.");
        }

        var now = LocalNow;
        await _uow.BeginTransactionAsync();
        try
        {
            var preemptedWoIds = new List<string>();
            var pausedRunningWoLogs = new List<(string WoId, string Reason)>();
            var affectedReadinessKtvIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { req.KyThuatVienId };
            if (overlapList.Count > 0)
            {
                if (lenh.MucUuTienId != 1 || !req.ChoPhepChenNgang)
                {
                    await _uow.RollbackAsync();
                    var conflicts = string.Join(", ", overlapList.Select(x => x.LenhBaoTriId).Distinct());
                    return ApiResponse<PhanCongKtvDto>.Fail($"KTV bị trùng khung giờ với lệnh: {conflicts}.");
                }

                if (string.IsNullOrWhiteSpace(req.LyDoTamDung))
                {
                    await _uow.RollbackAsync();
                    return ApiResponse<PhanCongKtvDto>.Fail("Khi chen ngang lệnh Khẩn cấp bắt buộc phải nhập lý do tạm dừng/điều chuyển lệnh mức thấp hơn.");
                }

                var urgentConflict = overlapList.FirstOrDefault(pcCu => pcCu.LenhBaoTri.MucUuTienId == 1);
                if (urgentConflict != null)
                {
                    await _uow.RollbackAsync();
                    return ApiResponse<PhanCongKtvDto>.Fail($"Không thể chen ngang lệnh cùng mức Khẩn cấp ({urgentConflict.LenhBaoTriId}).");
                }

                var runningPreemptedWos = overlapList
                    .Where(pcCu => pcCu.LenhBaoTri.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien)
                    .Select(pcCu => pcCu.LenhBaoTri)
                    .DistinctBy(w => w.LenhBaoTriId)
                    .ToList();

                foreach (var oldRunningWo in runningPreemptedWos)
                {
                    var segStart = await _repo.GetLastActiveSegmentStartAsync(
                        oldRunningWo.LenhBaoTriId,
                        oldRunningWo.ThoiDiemThucTeBatDau ?? now);
                    var runningAssignments = await _repo.GetActiveAssignmentsByWoAsync(oldRunningWo.LenhBaoTriId);
                    AccumulateActiveSegmentHours(runningAssignments, segStart, now);
                    foreach (var runningPc in runningAssignments)
                        affectedReadinessKtvIds.Add(runningPc.KyThuatVienId);
                }

                foreach (var pcCu in overlapList)
                {
                    pcCu.CancelTransfer();
                    preemptedWoIds.Add(pcCu.LenhBaoTriId);
                    if (pcCu.LenhBaoTri.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien)
                    {
                        var reason = $"Điều chuyển sang lệnh khẩn cấp {lenhBaoTriId}: {req.LyDoTamDung.Trim()}";
                        pcCu.LenhBaoTri.Pause(reason);
                        pausedRunningWoLogs.Add((pcCu.LenhBaoTriId, reason));
                    }
                    else
                    {
                        pcCu.LenhBaoTri.RevertToCreatedIfNoActiveAssignments();
                    }
                }
            }

            var existingRunningAssignments = lenh.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien
                ? lenh.PhanCongKtvs
                    .Where(p => p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DangLam)
                    .ToList()
                : [];

            if (existingRunningAssignments.Count > 0)
            {
                var currentSegStart = await _repo.GetLastActiveSegmentStartAsync(
                    lenhBaoTriId,
                    lenh.ThoiDiemThucTeBatDau ?? now);
                AccumulateActiveSegmentHours(existingRunningAssignments, currentSegStart, now);
            }

            var pc = lenh.AssignTechnician(
                req.KyThuatVienId,
                nguoiPhanCongId,
                req.KhungGioBatDau,
                req.KhungGioKetThuc,
                vaiTro,
                now);

            var joinedRunningWo = lenh.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien;
            if (joinedRunningWo)
                pc.StartWork();

            await _uow.SaveChangesAsync();
            await _repo.RefreshTechnicianReadinessAsync(affectedReadinessKtvIds);
            await _uow.SaveChangesAsync();

            foreach (var paused in pausedRunningWoLogs.DistinctBy(x => x.WoId))
            {
                await _audit.WriteAsync(
                    null,
                    CmmsConstants.LoaiThaoTacLog.DieuPhoiThucHienLenh,
                    paused.WoId,
                    $"[WO_PAUSE] Tạm dừng do chen ngang khẩn cấp: {paused.Reason}");
            }

            if (joinedRunningWo)
            {
                await _audit.WriteAsync(
                    null,
                    CmmsConstants.LoaiThaoTacLog.DieuPhoiThucHienLenh,
                    lenhBaoTriId,
                    $"[WO_RESUME] Phân công bổ sung KTV {ktv.NhanVienId} tham gia lệnh đang thực hiện {lenhBaoTriId}.");
            }

            await _uow.CommitAsync();

            var warnings = new List<string>();
            if (req.KhungGioBatDau < lenh.ThoiGianDuKienBatDau || req.KhungGioKetThuc > lenh.ThoiGianDuKienKetThuc)
                warnings.Add("Khung giờ phân công KTV nằm ngoài khung thời gian dự kiến của lệnh.");
            if (preemptedWoIds.Count > 0)
                warnings.Add($"Đã tạm điều chuyển KTV '{ktv.HoTen}' từ lệnh [{string.Join(", ", preemptedWoIds.Distinct())}] sang lệnh khẩn cấp.");

            return ApiResponse<PhanCongKtvDto>.Ok(new PhanCongKtvDto
            {
                PhanCongId = pc.PhanCongId,
                LenhBaoTriId = lenhBaoTriId,
                KyThuatVienId = ktv.NhanVienId,
                TenKyThuatVien = ktv.HoTen,
                CaLamViec = ktv.CaLamViec,
                NguoiPhanCongId = nguoiPhanCongId,
                ThoiDiemPhanCong = now,
                KhungGioBatDau = req.KhungGioBatDau,
                KhungGioKetThuc = req.KhungGioKetThuc,
                VaiTroTrongLenh = vaiTro,
                SoGioCongThucTe = 0m,
                TrangThaiPhanCong = pc.TrangThaiPhanCong
            }, "Đã phân công kỹ thuật viên thực hiện lệnh.", warnings);
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<PhanCongKtvDto>.Fail($"Lỗi phân công KTV: {ex.Message}");
        }
    }

    public async Task<ApiResponse<bool>> HuyPhanCongKtvAsync(long phanCongId)
    {
        var pc = await _repo.GetAssignmentWithWorkOrderAsync(phanCongId);
        if (pc == null) return ApiResponse<bool>.Fail("Không tìm thấy phân công KTV.");

        if (pc.TrangThaiPhanCong is CmmsConstants.TrangThaiPhanCong.HoanThanh or CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen)
            return ApiResponse<bool>.Fail("Phân công đã hoàn thành hoặc đã hủy trước đó.");

        if (pc.LenhBaoTri.TrangThaiLenh is CmmsConstants.TrangThaiLenh.DaDong
            or CmmsConstants.TrangThaiLenh.DaHuy
            or CmmsConstants.TrangThaiLenh.DaNghiemThu
            or CmmsConstants.TrangThaiLenh.DaHoanThanh)
            return ApiResponse<bool>.Fail("Không thể hủy phân công khi lệnh đã hoàn thành/nghiệm thu/đóng/hủy.");

        var now = LocalNow;
        var autoPausedWo = false;
        var pauseReason = "Tạm dừng do gỡ phân công kỹ thuật viên đang thực hiện; chờ điều phối lại.";

        await _uow.BeginTransactionAsync();
        try
        {
            if (pc.LenhBaoTri.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien
                && pc.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DangLam)
            {
                var segStart = await _repo.GetLastActiveSegmentStartAsync(
                    pc.LenhBaoTriId,
                    pc.LenhBaoTri.ThoiDiemThucTeBatDau ?? now);
                AccumulateActiveSegmentHours([pc], segStart, now);
            }

            pc.CancelTransfer();

            if (pc.LenhBaoTri.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien
                && !pc.LenhBaoTri.PhanCongKtvs.Any(p =>
                    p.PhanCongId != pc.PhanCongId
                    && p.TrangThaiPhanCong is CmmsConstants.TrangThaiPhanCong.DaGiao or CmmsConstants.TrangThaiPhanCong.DangLam))
            {
                pc.LenhBaoTri.Pause(pauseReason);
                autoPausedWo = true;
            }
            else
            {
                pc.LenhBaoTri.RevertToCreatedIfNoActiveAssignments();
            }

            await _uow.SaveChangesAsync();
            await _repo.RefreshTechnicianReadinessAsync([pc.KyThuatVienId]);
            await _uow.SaveChangesAsync();

            if (autoPausedWo)
            {
                await _audit.WriteAsync(
                    null,
                    CmmsConstants.LoaiThaoTacLog.DieuPhoiThucHienLenh,
                    pc.LenhBaoTriId,
                    $"[WO_PAUSE] {pauseReason}");
            }

            await _uow.CommitAsync();
            return ApiResponse<bool>.Ok(
                true,
                autoPausedWo
                    ? "Đã chốt giờ công, gỡ phân công KTV và tự động chuyển lệnh sang Tạm dừng để chờ điều phối lại."
                    : "Đã hủy phân công kỹ thuật viên.");
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<bool>.Fail($"Lỗi hủy phân công KTV: {ex.Message}");
        }
    }

    public async Task<ApiResponse<bool>> BatDauLenhAsync(
        string lenhBaoTriId, string actorNhanVienId, int actorTaiKhoanId = 0)
    {
        var lenh = await _repo.GetWithAssignmentsAndEquipmentAsync(lenhBaoTriId);
        if (lenh == null) return ApiResponse<bool>.Fail("Không tìm thấy lệnh bảo trì.");

        var equipInfo = await _equipmentPort.GetEquipmentBasicAsync(lenh.ThietBiId);
        if ((equipInfo?.TrangThaiVanHanh ?? lenh.ThietBi.TrangThaiVanHanh) == CmmsConstants.TrangThaiThietBi.NgungSuDung)
            return ApiResponse<bool>.Fail("Thiết bị đã ngừng sử dụng, không thể bắt đầu thực hiện lệnh bảo trì.");

        try
        {
            _stateRegistry.Resolve(lenh.TrangThaiLenh).EnsureCanStart(lenh);
        }
        catch (InvalidStateTransitionException)
        {
            return ApiResponse<bool>.Fail("Lệnh phải ở trạng thái DaPhanCong mới có thể bắt đầu thực hiện.");
        }

        var actorAssignment = lenh.PhanCongKtvs.FirstOrDefault(p =>
            p.KyThuatVienId == actorNhanVienId
            && p.TrangThaiPhanCong != CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen);
        if (actorAssignment == null)
            return ApiResponse<bool>.Fail("Bạn không phải là kỹ thuật viên được phân công vào lệnh bảo trì này.");

        var now = LocalNow;
        if (!CanStartShiftAt(actorAssignment.KyThuatVien.CaLamViec, actorAssignment.KhungGioBatDau, now, out var shiftErr))
            return ApiResponse<bool>.Fail(shiftErr!);

        var toStart = lenh.PhanCongKtvs
            .Where(p => p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DaGiao
                     && (lenh.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DaPhanCong || p.KyThuatVienId == actorNhanVienId))
            .ToList();

        if (lenh.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien && toStart.Count == 0)
            return ApiResponse<bool>.Ok(true, "Lệnh bảo trì đang được thực hiện.");

        foreach (var pc in toStart)
        {
            var busyWo = await _repo.FindOtherRunningWoForKtvAsync(lenhBaoTriId, pc.KyThuatVienId, []);
            if (busyWo != null)
                return ApiResponse<bool>.Fail($"KTV '{pc.KyThuatVien.HoTen}' đang thực hiện dở lệnh '{busyWo}'. Vui lòng tạm dừng hoặc hoàn thành lệnh trước khi bắt đầu lệnh mới.");
        }

        await _uow.BeginTransactionAsync();
        try
        {
            bool wasAlreadyRunning = lenh.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien;
            if (wasAlreadyRunning)
            {
                var alreadyRunning = lenh.PhanCongKtvs
                    .Where(p => p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DangLam)
                    .ToList();
                if (alreadyRunning.Count > 0)
                {
                    var segStart = await _repo.GetLastActiveSegmentStartAsync(
                        lenhBaoTriId,
                        lenh.ThoiDiemThucTeBatDau ?? now);
                    AccumulateActiveSegmentHours(alreadyRunning, segStart, now);
                }
            }

            foreach (var pc in toStart)
                pc.StartWork();

            if (!wasAlreadyRunning)
                lenh.StartOrResume(now);

            await _uow.SaveChangesAsync();
            await _eventBus.PublishAsync(new WorkOrderStartedEvent(lenh.LenhBaoTriId, lenh.ThietBiId, lenh.LoaiLenh, now));
            await _repo.RefreshTechnicianReadinessAsync(toStart.Select(p => p.KyThuatVienId));
            await _uow.SaveChangesAsync();

            var marker = wasAlreadyRunning ? "[WO_RESUME]" : "[WO_START]";
            await _audit.WriteAsync(
                actorTaiKhoanId > 0 ? actorTaiKhoanId : null,
                CmmsConstants.LoaiThaoTacLog.DieuPhoiThucHienLenh,
                lenhBaoTriId,
                $"{marker} Kỹ thuật viên {actorNhanVienId} bắt đầu thực hiện lệnh bảo trì {lenhBaoTriId}.");

            await _uow.CommitAsync();
            return ApiResponse<bool>.Ok(true, "Đã bắt đầu thực hiện lệnh bảo trì.");
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<bool>.Fail($"Lỗi bắt đầu lệnh: {ex.Message}");
        }
    }

    public async Task<ApiResponse<bool>> TamDungLenhAsync(
        string lenhBaoTriId, TamDungLenhReq req, string? actorNhanVienId = null, int actorTaiKhoanId = 0)
    {
        if (string.IsNullOrWhiteSpace(req.LyDoTamDung))
            return ApiResponse<bool>.Fail("Bắt buộc nhập lý do tạm dừng lệnh bảo trì.");

        var lenh = await _repo.GetWithAssignmentsAsync(lenhBaoTriId);
        if (lenh == null) return ApiResponse<bool>.Fail("Không tìm thấy lệnh bảo trì.");

        try
        {
            _stateRegistry.Resolve(lenh.TrangThaiLenh).EnsureCanPause(lenh);
        }
        catch (InvalidStateTransitionException)
        {
            return ApiResponse<bool>.Fail("Chỉ được tạm dừng lệnh khi đang thực hiện.");
        }

        if (!string.IsNullOrWhiteSpace(actorNhanVienId))
        {
            bool isAssigned = lenh.PhanCongKtvs.Any(p =>
                p.KyThuatVienId == actorNhanVienId
                && (p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DangLam
                    || p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DaGiao));
            if (!isAssigned)
                return ApiResponse<bool>.Fail("Bạn không phải là kỹ thuật viên đang được phân công thực hiện lệnh bảo trì này nên không thể tạm dừng.");
        }

        var now = LocalNow;
        var lastActiveStart = await _repo.GetLastActiveSegmentStartAsync(lenhBaoTriId, lenh.ThoiDiemThucTeBatDau ?? now);

        await _uow.BeginTransactionAsync();
        try
        {
            AccumulateActiveSegmentHours(lenh.PhanCongKtvs, lastActiveStart, now);
            lenh.Pause(req.LyDoTamDung);

            await _uow.SaveChangesAsync();
            await _repo.RefreshTechnicianReadinessAsync(lenh.PhanCongKtvs.Select(p => p.KyThuatVienId));
            await _uow.SaveChangesAsync();

            await _audit.WriteAsync(
                actorTaiKhoanId > 0 ? actorTaiKhoanId : null,
                CmmsConstants.LoaiThaoTacLog.DieuPhoiThucHienLenh,
                lenhBaoTriId,
                $"[WO_PAUSE] Tạm dừng lệnh bảo trì {lenhBaoTriId}: {lenh.LyDoTamDung}");
            await _uow.CommitAsync();
            return ApiResponse<bool>.Ok(true, "Đã tạm dừng lệnh bảo trì và tự động ghi nhận giờ công phiên làm việc hiện tại.");
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<bool>.Fail($"Lỗi tạm dừng lệnh: {ex.Message}");
        }
    }

    public async Task<ApiResponse<bool>> TiepTucLenhAsync(
        string lenhBaoTriId, string? actorNhanVienId = null, int actorTaiKhoanId = 0)
    {
        var lenh = await _repo.GetWithAssignmentsAndEquipmentAsync(lenhBaoTriId);
        if (lenh == null) return ApiResponse<bool>.Fail("Không tìm thấy lệnh bảo trì.");

        var equipInfo = await _equipmentPort.GetEquipmentBasicAsync(lenh.ThietBiId);
        if ((equipInfo?.TrangThaiVanHanh ?? lenh.ThietBi.TrangThaiVanHanh) == CmmsConstants.TrangThaiThietBi.NgungSuDung)
            return ApiResponse<bool>.Fail("Thiết bị đã ngừng sử dụng, không thể tiếp tục lệnh bảo trì.");

        if (lenh.TrangThaiLenh != CmmsConstants.TrangThaiLenh.TamDung)
            return ApiResponse<bool>.Fail("Chỉ có thể tiếp tục lệnh đang tạm dừng.");

        try
        {
            _stateRegistry.Resolve(lenh.TrangThaiLenh).EnsureCanStart(lenh);
        }
        catch (InvalidStateTransitionException ex)
        {
            return ApiResponse<bool>.Fail(ex.Message);
        }

        var activeAssignments = lenh.PhanCongKtvs
            .Where(p => p.TrangThaiPhanCong is CmmsConstants.TrangThaiPhanCong.DaGiao or CmmsConstants.TrangThaiPhanCong.DangLam)
            .ToList();

        if (activeAssignments.Count == 0)
            return ApiResponse<bool>.Fail("Toàn bộ phân công kỹ thuật viên của lệnh đã bị điều chuyển hoặc hủy. Vui lòng phân công lại KTV trước khi tiếp tục.");

        var now = LocalNow;
        if (!string.IsNullOrWhiteSpace(actorNhanVienId))
        {
            var actorAssignment = activeAssignments.FirstOrDefault(p => p.KyThuatVienId == actorNhanVienId);
            if (actorAssignment == null)
                return ApiResponse<bool>.Fail("Bạn không phải là kỹ thuật viên đang được phân công thực hiện lệnh bảo trì này nên không thể tiếp tục thực hiện.");

            if (actorAssignment.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DaGiao
                && !CanStartShiftAt(actorAssignment.KyThuatVien.CaLamViec, actorAssignment.KhungGioBatDau, now, out var shiftErr))
                return ApiResponse<bool>.Fail(shiftErr!);
        }

        foreach (var pc in activeAssignments)
        {
            if (pc.KyThuatVien.TrangThai != CmmsConstants.TrangThaiNhanVien.DangLamViec
                || pc.KyThuatVien.TrangThaiSanSang == CmmsConstants.TrangThaiSanSang.NghiPhep)
                return ApiResponse<bool>.Fail($"KTV '{pc.KyThuatVien.HoTen}' đang nghỉ phép hoặc ngừng công tác, vui lòng đổi phân công trước khi tiếp tục.");

            var busyWo = await _repo.FindOtherRunningWoForKtvAsync(lenhBaoTriId, pc.KyThuatVienId, []);
            if (busyWo != null)
                return ApiResponse<bool>.Fail($"KTV '{pc.KyThuatVien.HoTen}' đang thực hiện lệnh '{busyWo}', chưa thể tiếp tục lệnh này.");
        }

        await _uow.BeginTransactionAsync();
        try
        {
            foreach (var pc in activeAssignments.Where(p => p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DaGiao))
                pc.StartWork();

            lenh.StartOrResume(now);

            await _uow.SaveChangesAsync();
            await _eventBus.PublishAsync(new WorkOrderStartedEvent(lenh.LenhBaoTriId, lenh.ThietBiId, lenh.LoaiLenh, now));
            await _repo.RefreshTechnicianReadinessAsync(activeAssignments.Select(p => p.KyThuatVienId));
            await _uow.SaveChangesAsync();

            await _audit.WriteAsync(
                actorTaiKhoanId > 0 ? actorTaiKhoanId : null,
                CmmsConstants.LoaiThaoTacLog.DieuPhoiThucHienLenh,
                lenhBaoTriId,
                $"[WO_RESUME] Tiếp tục thực hiện lệnh bảo trì {lenhBaoTriId}.");
            await _uow.CommitAsync();
            return ApiResponse<bool>.Ok(true, "Đã tiếp tục thực hiện lệnh bảo trì.");
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<bool>.Fail($"Lỗi tiếp tục lệnh: {ex.Message}");
        }
    }

    public async Task<ApiResponse<bool>> KetThucLenhAsync(
        string lenhBaoTriId, KetThucLenhReq req, string? actorNhanVienId = null, int actorTaiKhoanId = 0)
    {
        if (req.GioCongKtv is { Count: > 0 })
            return ApiResponse<bool>.Fail("Kỹ thuật viên không được tự nhập số giờ công; hệ thống tự động tính theo thời gian thực hiện thực tế.");

        var lenh = await _repo.GetWithAssignmentsAndReportAsync(lenhBaoTriId);
        if (lenh == null) return ApiResponse<bool>.Fail("Không tìm thấy lệnh bảo trì.");
        try
        {
            _stateRegistry.Resolve(lenh.TrangThaiLenh).EnsureCanComplete(lenh);
        }
        catch (InvalidStateTransitionException)
        {
            return ApiResponse<bool>.Fail("Chỉ có thể kết thúc lệnh đang thực hiện hoặc tạm dừng.");
        }

        var activeAssignments = lenh.PhanCongKtvs
            .Where(p => p.TrangThaiPhanCong != CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen)
            .ToList();
        if (activeAssignments.Count == 0)
            return ApiResponse<bool>.Fail("Lệnh bảo trì chưa có kỹ thuật viên được phân công hợp lệ để kết thúc.");

        if (!string.IsNullOrWhiteSpace(actorNhanVienId))
        {
            bool isAssigned = activeAssignments.Any(p => p.KyThuatVienId == actorNhanVienId);
            if (!isAssigned)
                return ApiResponse<bool>.Fail("Bạn không phải là kỹ thuật viên được phân công thực hiện lệnh bảo trì này nên không thể kết thúc lệnh.");
        }

        var now = LocalNow;
        DateTime actualStart;
        DateTime actualEnd;
        if (!string.IsNullOrWhiteSpace(actorNhanVienId))
        {
            actualStart = lenh.ThoiDiemThucTeBatDau ?? now;
            actualEnd = now;
        }
        else
        {
            actualStart = req.ThoiDiemThucTeBatDau ?? lenh.ThoiDiemThucTeBatDau ?? now;
            actualEnd = req.ThoiDiemThucTeKetThuc ?? now;
        }

        if (actualStart > now.AddMinutes(5) || actualEnd > now.AddMinutes(5))
            return ApiResponse<bool>.Fail("Thời điểm thực tế bắt đầu và kết thúc không được ở tương lai.");
        if (actualEnd < actualStart)
            return ApiResponse<bool>.Fail("Thời điểm thực tế kết thúc phải sau hoặc bằng thời điểm thực tế bắt đầu.");

        bool hadPause = await _repo.HasPauseHistoryAsync(lenhBaoTriId);

        await _uow.BeginTransactionAsync();
        try
        {
            if (lenh.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien)
            {
                if (string.IsNullOrWhiteSpace(actorNhanVienId)
                    && !hadPause
                    && !activeAssignments.Any(p => p.SoGioCongThucTe > 0)
                    && (req.ThoiDiemThucTeBatDau.HasValue || req.ThoiDiemThucTeKetThuc.HasValue))
                {
                    var totalHours = Math.Min(9999.99m, Math.Round((decimal)Math.Max(0, (actualEnd - actualStart).TotalHours), 2));
                    foreach (var pc in activeAssignments)
                        pc.Complete(totalHours);
                }
                else
                {
                    var lastActiveStart = await _repo.GetLastActiveSegmentStartAsync(lenhBaoTriId, actualStart);
                    AccumulateActiveSegmentHours(activeAssignments, lastActiveStart, actualEnd, includeAssignedNotStarted: true);
                    foreach (var pc in activeAssignments) pc.Complete();
                }
            }
            else if (lenh.TrangThaiLenh == CmmsConstants.TrangThaiLenh.TamDung)
            {
                if (!hadPause
                    && string.IsNullOrWhiteSpace(actorNhanVienId)
                    && (req.ThoiDiemThucTeBatDau.HasValue || req.ThoiDiemThucTeKetThuc.HasValue))
                {
                    var fallbackHours = Math.Min(9999.99m, Math.Round((decimal)Math.Max(0, (actualEnd - actualStart).TotalHours), 2));
                    foreach (var pc in activeAssignments)
                    {
                        pc.Complete(pc.SoGioCongThucTe <= 0 ? fallbackHours : null);
                    }
                }
                else
                {
                    foreach (var pc in activeAssignments) pc.Complete();
                }
            }

            DateTime? overrideStart = string.IsNullOrWhiteSpace(actorNhanVienId) && req.ThoiDiemThucTeBatDau.HasValue
                ? actualStart
                : (!lenh.ThoiDiemThucTeBatDau.HasValue ? actualStart : null);

            lenh.Complete(actualEnd, overrideStart);

            if (lenh.BaoCaoSuCo is { CoDungMay: true })
                lenh.BaoCaoSuCo.EnsureStoppageWindow(actualStart, actualEnd);

            await _uow.SaveChangesAsync();
            await _repo.RefreshTechnicianReadinessAsync(activeAssignments.Select(p => p.KyThuatVienId));
            await _uow.SaveChangesAsync();

            await _audit.WriteAsync(
                actorTaiKhoanId > 0 ? actorTaiKhoanId : null,
                CmmsConstants.LoaiThaoTacLog.DieuPhoiThucHienLenh,
                lenhBaoTriId,
                $"[WO_FINISH] Hoàn thành thực hiện lệnh bảo trì {lenhBaoTriId}.");
            await _uow.CommitAsync();
            return ApiResponse<bool>.Ok(true, "Đã xác nhận hoàn thành công việc; giờ công thực tế được hệ thống tự động chốt.");
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<bool>.Fail($"Lỗi kết thúc lệnh: {ex.Message}");
        }
    }

    public async Task<ApiResponse<List<KetQuaChecklistDto>>> LuuKetQuaChecklistAsync(
        string lenhBaoTriId, List<KetQuaChecklistItemReq> items, string ktvId)
    {
        var lenh = await _repo.GetWithChecklistsAndAssignmentsAsync(lenhBaoTriId);
        if (lenh == null) return ApiResponse<List<KetQuaChecklistDto>>.Fail("Không tìm thấy lệnh bảo trì.");
        if (lenh.LoaiLenh != CmmsConstants.LoaiLenh.BaoTriPhongNgua)
            return ApiResponse<List<KetQuaChecklistDto>>.Fail("Chỉ lệnh bảo trì phòng ngừa định kỳ mới ghi nhận kết quả Checklist.");

        try
        {
            _stateRegistry.Resolve(lenh.TrangThaiLenh).EnsureCanRecordExecutionData(lenh);
        }
        catch (InvalidStateTransitionException)
        {
            return ApiResponse<List<KetQuaChecklistDto>>.Fail("Trạng thái lệnh hiện tại không cho phép cập nhật kết quả checklist.");
        }

        if (string.IsNullOrWhiteSpace(ktvId) || !lenh.PhanCongKtvs.Any(p =>
            p.KyThuatVienId == ktvId && p.TrangThaiPhanCong != CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen))
            return ApiResponse<List<KetQuaChecklistDto>>.Fail("Bạn không phải là kỹ thuật viên được phân công vào lệnh bảo trì này nên không được phép ghi nhận kết quả Checklist.");
        if (items.Count == 0)
            return ApiResponse<List<KetQuaChecklistDto>>.Fail("Danh sách kết quả checklist trống.");
        if (items.Select(i => i.HangMucId).Distinct().Count() != items.Count)
            return ApiResponse<List<KetQuaChecklistDto>>.Fail("Danh sách kết quả checklist không được trùng lặp hạng mục.");

        string? expectedMauId = !string.IsNullOrEmpty(lenh.KeHoachId)
            ? await _repo.GetChecklistTemplateIdForPlanAsync(lenh.KeHoachId)
            : null;

        var hmIds = items.Select(i => i.HangMucId).Distinct().ToList();
        var hmMap = await _repo.GetChecklistItemsByIdsAsync(hmIds);
        var warnings = new List<string>();
        var now = LocalNow;
        var newResults = new List<KET_QUA_CHECKLIST>(items.Count);

        await _uow.BeginTransactionAsync();
        try
        {
            foreach (var item in items)
            {
                if (!hmMap.TryGetValue(item.HangMucId, out var hm))
                    throw new ValidationException($"Hạng mục checklist ID={item.HangMucId} không tồn tại.");

                if (expectedMauId != null && hm.MauChecklistId != expectedMauId)
                    throw new ValidationException($"Hạng mục ID={item.HangMucId} không thuộc mẫu checklist chuẩn của kế hoạch.");

                string ketLuan;
                if (hm.KieuKetQua == CmmsConstants.KieuKetQua.NhapSoDo)
                {
                    if (!item.GiaTriDoThucTe.HasValue)
                        throw new ValidationException($"Hạng mục '{hm.NoiDungCongViec}' yêu cầu nhập số đo thực tế.");

                    ketLuan = hm.IsValueWithinThreshold(item.GiaTriDoThucTe.Value)
                        ? CmmsConstants.KetLuanChecklist.Dat
                        : CmmsConstants.KetLuanChecklist.KhongDat;

                    if (ketLuan == CmmsConstants.KetLuanChecklist.KhongDat)
                        warnings.Add($"Cảnh báo thông số vượt ngưỡng [{hm.NoiDungCongViec}]: đo {item.GiaTriDoThucTe} (chuẩn {hm.GiaTriMin}–{hm.GiaTriMax} {hm.DonViDo}).");
                }
                else
                {
                    if (item.KetLuan is not (CmmsConstants.KetLuanChecklist.Dat or CmmsConstants.KetLuanChecklist.KhongDat))
                        throw new ValidationException($"Hạng mục '{hm.NoiDungCongViec}' phải có kết luận Dat hoặc KhongDat.");
                    ketLuan = item.KetLuan;
                }

                newResults.Add(KET_QUA_CHECKLIST.Record(
                    lenhBaoTriId,
                    item.HangMucId,
                    hm.KieuKetQua == CmmsConstants.KieuKetQua.NhapSoDo ? item.GiaTriDoThucTe : null,
                    ketLuan,
                    ktvId,
                    now,
                    item.GhiChu));
            }

            _repo.ReplaceChecklistResults(lenh, newResults);
            await _uow.SaveChangesAsync();
            await _uow.CommitAsync();

            var detail = await GetDetailAsync(lenhBaoTriId);
            return ApiResponse<List<KetQuaChecklistDto>>.Ok(detail.Data!.KetQuaChecklist, "Đã ghi nhận kết quả checklist định kỳ.", warnings);
        }
        catch (ValidationException ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<List<KetQuaChecklistDto>>.Fail(ex.Message);
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<List<KetQuaChecklistDto>>.Fail($"Lỗi lưu kết quả checklist: {ex.Message}");
        }
    }

    public async Task<ApiResponse<BaoCaoSuCoDto>> LuuBaoCaoSuCoAsync(string lenhBaoTriId, BaoCaoSuCoUpsertReq req, string ktvId)
    {
        var lenh = await _repo.GetWithAssignmentsAndReportAsync(lenhBaoTriId);
        if (lenh == null) return ApiResponse<BaoCaoSuCoDto>.Fail("Không tìm thấy lệnh bảo trì.");
        if (lenh.LoaiLenh != CmmsConstants.LoaiLenh.BaoTriSuCo)
            return ApiResponse<BaoCaoSuCoDto>.Fail("Chỉ lệnh bảo trì sự cố mới được lập Báo cáo sự cố.");

        try
        {
            _stateRegistry.Resolve(lenh.TrangThaiLenh).EnsureCanRecordExecutionData(lenh);
        }
        catch (InvalidStateTransitionException)
        {
            return ApiResponse<BaoCaoSuCoDto>.Fail("Trạng thái lệnh không cho phép lập hoặc chỉnh sửa báo cáo sự cố.");
        }

        if (string.IsNullOrWhiteSpace(ktvId) || !lenh.PhanCongKtvs.Any(p =>
            p.KyThuatVienId == ktvId && p.TrangThaiPhanCong != CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen))
            return ApiResponse<BaoCaoSuCoDto>.Fail("Bạn không phải là kỹ thuật viên được phân công vào lệnh sửa chữa này nên không được phép lập Báo cáo xử lý sự cố.");

        // QT-10: Chỉ mã lỗi ở trạng thái DaDuyet mới được chọn làm mã lỗi chính thức
        var normalizedFaultCode = req.MaLoiChinhThucId?.Trim().ToUpperInvariant() ?? string.Empty;
        var fault = await _repo.FindFaultCodeAsync(normalizedFaultCode);
        if (fault == null)
            return ApiResponse<BaoCaoSuCoDto>.Fail("Mã lỗi chính thức không tồn tại.");
        if (fault.TrangThaiDuyet != CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet)
            return ApiResponse<BaoCaoSuCoDto>.Fail(
                $"Mã lỗi '{normalizedFaultCode}' đang ở trạng thái '{fault.TrangThaiDuyet}', cần Trưởng BP phê duyệt trước khi dùng chính thức. Có thể chọn tạm mã dự phòng '{CmmsConstants.MaLoiHeThong.ChuaPhanLoai}' để hoàn thành báo cáo sự cố.");

        if (req.MucDoAnhHuongPhanTram is < 0 or > 100)
            return ApiResponse<BaoCaoSuCoDto>.Fail("Mức độ ảnh hưởng phải từ 0% đến 100%.");
        if (string.IsNullOrWhiteSpace(req.MoTaHuHong) || string.IsNullOrWhiteSpace(req.NguyenNhanGocRe) || string.IsNullOrWhiteSpace(req.BienPhapKhacPhuc))
            return ApiResponse<BaoCaoSuCoDto>.Fail("Vui lòng nhập mô tả hư hỏng, nguyên nhân gốc rễ và biện pháp khắc phục.");

        DateTime? resolvedStart = null;
        DateTime? resolvedEnd = null;
        if (req.CoDungMay)
        {
            resolvedStart = req.ThoiDiemXayRa ?? lenh.ThoiDiemThucTeBatDau ?? LocalNow;
            resolvedEnd = req.ThoiDiemKhoiPhuc ?? lenh.ThoiDiemThucTeKetThuc ?? LocalNow;

            if (req.ThoiDiemXayRa.HasValue && req.ThoiDiemKhoiPhuc.HasValue)
            {
                if (req.ThoiDiemXayRa.Value > req.ThoiDiemKhoiPhuc.Value)
                    return ApiResponse<BaoCaoSuCoDto>.Fail("Thời điểm khôi phục vận hành phải sau hoặc bằng thời điểm bắt đầu xử lý / xảy ra sự cố.");
            }
            else if (resolvedEnd.Value < resolvedStart.Value)
            {
                resolvedEnd = resolvedStart;
            }

            if (resolvedEnd.Value > LocalNow.AddMinutes(5))
                return ApiResponse<BaoCaoSuCoDto>.Fail("Thời điểm khôi phục vận hành không được ở tương lai.");
        }

        var report = lenh.BaoCaoSuCo;
        if (report == null)
        {
            report = BAO_CAO_SU_CO.Create(
                lenhBaoTriId,
                normalizedFaultCode,
                req.CoDungMay,
                resolvedStart,
                resolvedEnd,
                req.MoTaHuHong,
                req.NguyenNhanGocRe,
                req.MucDoAnhHuongPhanTram,
                req.BienPhapKhacPhuc,
                ktvId);
            _repo.AttachIncidentReport(lenh, report);
        }
        else
        {
            report.UpdateReport(
                normalizedFaultCode,
                req.CoDungMay,
                resolvedStart,
                resolvedEnd,
                req.MoTaHuHong,
                req.NguyenNhanGocRe,
                req.MucDoAnhHuongPhanTram,
                req.BienPhapKhacPhuc,
                ktvId);
        }

        await _uow.SaveChangesAsync();
        var detail = await GetDetailAsync(lenhBaoTriId);
        return ApiResponse<BaoCaoSuCoDto>.Ok(detail.Data!.BaoCaoSuCo!, "Đã lưu báo cáo xử lý sự cố.");
    }

    public async Task<ApiResponse<bool>> NghiemThuLenhAsync(
        string lenhBaoTriId, NghiemThuLenhReq req, string? actorNhanVienId = null, bool canDispatchWo = false)
    {
        var lenh = await _repo.GetWithAssignmentsAsync(lenhBaoTriId);
        if (lenh == null) return ApiResponse<bool>.Fail("Không tìm thấy lệnh bảo trì.");

        try
        {
            _stateRegistry.Resolve(lenh.TrangThaiLenh).EnsureCanAcceptHandover(lenh);
        }
        catch (InvalidStateTransitionException)
        {
            return ApiResponse<bool>.Fail("Chỉ được lập biên bản nghiệm thu khi lệnh đã ở trạng thái DaHoanThanh.");
        }

        if (lenh.LoaiLenh == CmmsConstants.LoaiLenh.BaoTriSuCo)
        {
            if (!await _repo.HasIncidentReportAsync(lenhBaoTriId))
                return ApiResponse<bool>.Fail("Lệnh sửa chữa sự cố bắt buộc phải lập Báo cáo xử lý sự cố trước khi nghiệm thu.");
        }
        else if (lenh.LoaiLenh == CmmsConstants.LoaiLenh.BaoTriPhongNgua && !string.IsNullOrEmpty(lenh.KeHoachId))
        {
            var mauId = await _repo.GetChecklistTemplateIdForPlanAsync(lenh.KeHoachId);
            if (!string.IsNullOrEmpty(mauId))
            {
                var requiredIds = await _repo.GetRequiredChecklistItemIdsAsync(mauId);
                var recordedIds = await _repo.GetRecordedChecklistItemIdsAsync(lenhBaoTriId);

                if (requiredIds.Any(id => !recordedIds.Contains(id)))
                    return ApiResponse<bool>.Fail("Lệnh bảo trì phòng ngừa bắt buộc phải hoàn thành đầy đủ tất cả hạng mục Checklist định kỳ trước khi nghiệm thu.");
            }
        }

        if (req.TinhTrangSauBaoTri is not (CmmsConstants.TinhTrangSauBaoTri.DatChuan or CmmsConstants.TinhTrangSauBaoTri.CanTheoDoi))
            return ApiResponse<bool>.Fail("Tình trạng sau bảo trì không hợp lệ (chọn DatChuan hoặc CanTheoDoi).");

        var banGiaoId = req.NguoiBanGiaoId?.Trim() ?? string.Empty;
        var kyNhanId = !string.IsNullOrWhiteSpace(req.NguoiKyNhanId)
            ? req.NguoiKyNhanId.Trim()
            : (actorNhanVienId?.Trim() ?? string.Empty);

        if (!canDispatchWo
            && !string.IsNullOrWhiteSpace(actorNhanVienId)
            && !string.IsNullOrWhiteSpace(req.NguoiKyNhanId)
            && !string.Equals(req.NguoiKyNhanId.Trim(), actorNhanVienId.Trim(), StringComparison.OrdinalIgnoreCase))
        {
            return ApiResponse<bool>.Fail("Người ký nhận nghiệm thu phải trùng khớp với tài khoản người dùng đang đăng nhập.");
        }

        if (string.IsNullOrWhiteSpace(banGiaoId) || string.IsNullOrWhiteSpace(kyNhanId))
            return ApiResponse<bool>.Fail("Bắt buộc chọn người bàn giao và người ký nhận nghiệm thu.");
        if (banGiaoId == kyNhanId)
            return ApiResponse<bool>.Fail("Người bàn giao và người ký nhận nghiệm thu phải là hai nhân sự khác nhau.");

        if (lenh.PhanCongKtvs.Count > 0
            && !lenh.PhanCongKtvs.Any(p => p.KyThuatVienId == banGiaoId && p.TrangThaiPhanCong != CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen))
        {
            return ApiResponse<bool>.Fail("Kỹ thuật viên bàn giao phải là nhân sự đã được phân công thực hiện lệnh bảo trì này.");
        }

        var bg = await _repo.FindEmployeeAsync(banGiaoId);
        var kn = await _repo.FindEmployeeAsync(kyNhanId);
        if (bg == null || bg.TrangThai != CmmsConstants.TrangThaiNhanVien.DangLamViec
            || kn == null || kn.TrangThai != CmmsConstants.TrangThaiNhanVien.DangLamViec)
            return ApiResponse<bool>.Fail("Kỹ thuật viên bàn giao hoặc người dùng ký nhận không tồn tại hoặc đã ngừng công tác.");

        lenh.AcceptHandover(banGiaoId, kyNhanId, req.TinhTrangSauBaoTri, req.NhanXetNghiemThu, LocalNow);
        await _uow.SaveChangesAsync();
        return ApiResponse<bool>.Ok(true, "Đã lập biên bản nghiệm thu bàn giao thiết bị.");
    }

    public async Task<ApiResponse<bool>> DongLenhAsync(string lenhBaoTriId, string nguoiDuyetDongId, int actorTaiKhoanId = 0)
    {
        var lenh = await _repo.GetWithEquipmentAsync(lenhBaoTriId);
        if (lenh == null) return ApiResponse<bool>.Fail("Không tìm thấy lệnh bảo trì.");

        try
        {
            _stateRegistry.Resolve(lenh.TrangThaiLenh).EnsureCanClose(lenh);
        }
        catch (InvalidStateTransitionException)
        {
            return ApiResponse<bool>.Fail("Chỉ được duyệt đóng lệnh khi đã có Biên bản nghiệm thu bàn giao (DaNghiemThu).");
        }

        if (await _khoPort.HasPendingOrUnconfirmedMaterialSlipAsync(lenhBaoTriId))
            return ApiResponse<bool>.Fail("Lệnh vẫn còn phiếu vật tư chưa được xác nhận xuất trừ tồn kho; vui lòng chốt phiếu vật tư trước khi đóng lệnh.");

        var now = LocalNow;
        await _uow.BeginTransactionAsync();
        try
        {
            lenh.Close(nguoiDuyetDongId);
            await _uow.SaveChangesAsync();

            await _eventBus.PublishAsync(new WorkOrderClosedEvent(
                lenh.LenhBaoTriId,
                lenh.ThietBiId,
                lenh.LoaiLenh,
                lenh.TinhTrangSauBaoTri ?? CmmsConstants.TinhTrangSauBaoTri.DatChuan,
                lenh.YeuCauId,
                lenh.KeHoachId,
                lenh.ThoiDiemThucTeKetThuc ?? now));

            await _uow.SaveChangesAsync();
            await _audit.WriteAsync(
                actorTaiKhoanId > 0 ? actorTaiKhoanId : null,
                CmmsConstants.LoaiThaoTacLog.DuyetDongLenh,
                lenhBaoTriId,
                $"Duyệt đóng lệnh bảo trì {lenhBaoTriId} ({lenh.LoaiLenh}).");

            await _uow.CommitAsync();
            return ApiResponse<bool>.Ok(true, "Đã duyệt đóng lệnh bảo trì; thiết bị đã khôi phục trạng thái Đang hoạt động.");
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<bool>.Fail($"Lỗi đóng lệnh bảo trì: {ex.Message}");
        }
    }

    public async Task<ApiResponse<bool>> HuyLenhAsync(string lenhBaoTriId, HuyLenhReq req, int actorTaiKhoanId = 0)
    {
        var lenh = await _repo.GetWithAssignmentsAsync(lenhBaoTriId);
        if (lenh == null) return ApiResponse<bool>.Fail("Không tìm thấy lệnh bảo trì.");

        try
        {
            _stateRegistry.Resolve(lenh.TrangThaiLenh).EnsureCanCancel(lenh);
        }
        catch (InvalidStateTransitionException)
        {
            return ApiResponse<bool>.Fail("Không thể hủy lệnh đã đóng hoặc đã hủy.");
        }

        if (string.IsNullOrWhiteSpace(req.LyDoHuy))
            return ApiResponse<bool>.Fail("Bắt buộc nhập lý do hủy lệnh bảo trì.");

        if (await _khoPort.HasConfirmedMaterialSlipAsync(lenhBaoTriId))
            return ApiResponse<bool>.Fail("Không thể hủy lệnh bảo trì đã có phiếu xuất dùng xác nhận trừ tồn kho vật lý (DaXacNhanTruTon).");

        var affectedKtvIds = lenh.PhanCongKtvs.Select(p => p.KyThuatVienId).Distinct().ToList();
        var now = LocalNow;

        await _uow.BeginTransactionAsync();
        try
        {
            lenh.Cancel(req.LyDoHuy);
            await _uow.SaveChangesAsync();

            await _eventBus.PublishAsync(new WorkOrderCancelledEvent(
                lenh.LenhBaoTriId,
                lenh.ThietBiId,
                lenh.YeuCauId,
                now));

            await _repo.RefreshTechnicianReadinessAsync(affectedKtvIds);
            await _uow.SaveChangesAsync();

            await _audit.WriteAsync(
                actorTaiKhoanId > 0 ? actorTaiKhoanId : null,
                CmmsConstants.LoaiThaoTacLog.HuyLenhBaoTri,
                lenhBaoTriId,
                $"Hủy lệnh bảo trì {lenhBaoTriId}. Lý do: {req.LyDoHuy.Trim()}");

            await _uow.CommitAsync();
            return ApiResponse<bool>.Ok(true, "Đã hủy lệnh bảo trì và giải phóng toàn bộ giữ chỗ vật tư.");
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<bool>.Fail($"Lỗi hủy lệnh bảo trì: {ex.Message}");
        }
    }

    internal static LenhBaoTriDto MapDto(LENH_BAO_TRI l, DateTime now) => new()
    {
        LenhBaoTriId = l.LenhBaoTriId,
        ThietBiId = l.ThietBiId,
        TenThietBi = l.ThietBi?.TenThietBi ?? string.Empty,
        LoaiLenh = l.LoaiLenh,
        YeuCauId = l.YeuCauId,
        KeHoachId = l.KeHoachId,
        NoiDungCongViec = l.NoiDungCongViec,
        MucUuTienId = l.MucUuTienId,
        TenMucUuTien = l.MucUuTien?.TenMucUuTien ?? string.Empty,
        MaMauHienThi = l.MucUuTien?.MaMauHienThi ?? "#008080",
        ThoiGianDuKienBatDau = l.ThoiGianDuKienBatDau,
        ThoiGianDuKienKetThuc = l.ThoiGianDuKienKetThuc,
        ThoiDiemThucTeBatDau = l.ThoiDiemThucTeBatDau,
        ThoiDiemThucTeKetThuc = l.ThoiDiemThucTeKetThuc,
        LyDoTamDung = l.LyDoTamDung,
        TrangThaiLenh = l.TrangThaiLenh,
        TinhTrangSauBaoTri = l.TinhTrangSauBaoTri,
        NguoiBanGiaoId = l.NguoiBanGiaoId,
        TenNguoiBanGiao = l.NguoiBanGiao?.HoTen,
        NguoiKyNhanId = l.NguoiKyNhanId,
        TenNguoiKyNhan = l.NguoiKyNhan?.HoTen,
        ThoiDiemNghiemThu = l.ThoiDiemNghiemThu,
        NhanXetNghiemThu = l.NhanXetNghiemThu,
        NguoiTaoId = l.NguoiTaoId,
        NguoiDuyetDongId = l.NguoiDuyetDongId,
        IsTreHan = l.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaHuy && (
            l.ThoiDiemThucTeKetThuc.HasValue
                ? l.ThoiDiemThucTeKetThuc.Value > l.ThoiGianDuKienKetThuc
                : l.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaDong && now > l.ThoiGianDuKienKetThuc)
    };

    private static void AccumulateActiveSegmentHours(
        IEnumerable<PHAN_CONG_KTV> assignments,
        DateTime segmentStart,
        DateTime segmentEnd,
        bool includeAssignedNotStarted = false)
    {
        var delta = segmentEnd > segmentStart
            ? (decimal)Math.Round((segmentEnd - segmentStart).TotalHours, 2)
            : 0m;
        if (delta <= 0m) return;

        foreach (var pc in assignments)
        {
            if (pc.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DangLam
                || (includeAssignedNotStarted && pc.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DaGiao))
            {
                pc.AddWorkedHours(Math.Min(9999.99m - pc.SoGioCongThucTe, delta));
            }
        }
    }

    private static bool IsWithinShift(string? caLamViec, DateTime start, DateTime end)
    {
        if (end <= start)
            return false;

        return caLamViec switch
        {
            CmmsConstants.CaLamViec.Ca1 => start.TimeOfDay >= TimeSpan.FromHours(6) && start.TimeOfDay < TimeSpan.FromHours(14),
            CmmsConstants.CaLamViec.Ca2 => start.TimeOfDay >= TimeSpan.FromHours(14) && start.TimeOfDay < TimeSpan.FromHours(22),
            CmmsConstants.CaLamViec.HanhChinh => start.TimeOfDay >= TimeSpan.FromHours(8) && start.TimeOfDay < TimeSpan.FromHours(17),
            CmmsConstants.CaLamViec.Ca3 => start.TimeOfDay >= TimeSpan.FromHours(22) || start.TimeOfDay < TimeSpan.FromHours(6),
            _ => true
        };
    }

    private static DateTime GetShiftStartDateTime(string? ca, DateTime anchor)
        => ca switch
        {
            CmmsConstants.CaLamViec.Ca1 => anchor.Date.AddHours(6),
            CmmsConstants.CaLamViec.Ca2 => anchor.Date.AddHours(14),
            CmmsConstants.CaLamViec.HanhChinh => anchor.Date.AddHours(8),
            CmmsConstants.CaLamViec.Ca3 => anchor.TimeOfDay < TimeSpan.FromHours(6)
                ? anchor.Date.AddDays(-1).AddHours(22)
                : anchor.Date.AddHours(22),
            _ => anchor.Date
        };

    private static bool CanStartShiftAt(string? caLamViec, DateTime khungGioBatDau, DateTime now, out string? error)
    {
        error = null;
        if (string.IsNullOrWhiteSpace(caLamViec))
            return true;

        var assignedShiftStart = GetShiftStartDateTime(caLamViec, khungGioBatDau);
        var currentDayShiftStart = GetShiftStartDateTime(caLamViec, now);
        var effectiveShiftStart = assignedShiftStart > currentDayShiftStart
            ? assignedShiftStart
            : currentDayShiftStart;

        var earliestAllowed = effectiveShiftStart.AddMinutes(-15);
        if (now < earliestAllowed)
        {
            error = $"Chưa đến ca làm việc ({caLamViec} bắt đầu lúc {effectiveShiftStart:HH:mm dd/MM/yyyy}); chỉ được phép bấm Bắt đầu trước giờ vào ca tối đa 15 phút (từ {earliestAllowed:HH:mm dd/MM/yyyy}).";
            return false;
        }
        return true;
    }
}
