using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Repositories.Adapters;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.Extensions.DependencyInjection;

namespace CMMS.Backend.Services.Implementations;

public class KeHoachService : IKeHoachService
{
    private readonly IKeHoachRepository _repo;
    private readonly IUnitOfWork _uow;
    private readonly IAuditWriter _audit;
    private readonly TimeProvider _timeProvider;
    private readonly PmSyncLock _syncLock;

    private DateTime LocalNow => _timeProvider.GetLocalNow().DateTime;

    [ActivatorUtilitiesConstructor]
    public KeHoachService(
        IKeHoachRepository repo,
        IUnitOfWork uow,
        IAuditWriter audit,
        TimeProvider? timeProvider = null,
        PmSyncLock? syncLock = null)
    {
        _repo = repo;
        _uow = uow;
        _audit = audit;
        _timeProvider = timeProvider ?? TimeProvider.System;
        _syncLock = syncLock ?? new PmSyncLock();
    }

    internal KeHoachService(
        CmmsDbContext db,
        AuditLogHelper audit,
        TimeProvider? timeProvider = null,
        PmSyncLock? syncLock = null)
        : this(new EfKeHoachRepository(db), new EfUnitOfWork(db), new AuditHelperAdapter(audit), timeProvider, syncLock) { }

    public async Task<ApiResponse<List<KeHoachBaoTriDto>>> GetAllAsync(string? thietBiId, string? trangThai, bool chiQuaHan)
    {
        var today = DateOnly.FromDateTime(LocalNow);
        var items = await _repo.QueryPlansAsync(thietBiId, null, trangThai);
        var list = items.Select(k => MapDto(k, today)).ToList();
        if (chiQuaHan)
            list = list.Where(x => x.TrangThaiHan is "QuaHan_ChuaCoLenh" or "QuaHan_DangCoLenh").ToList();
        return ApiResponse<List<KeHoachBaoTriDto>>.Ok(list);
    }

    public async Task<ApiResponse<KeHoachBaoTriDto>> GetByIdAsync(string keHoachId)
    {
        var kh = await _repo.GetPlanDetailedAsync(keHoachId);
        if (kh == null) return ApiResponse<KeHoachBaoTriDto>.Fail("Không tìm thấy kế hoạch bảo trì.");

        return ApiResponse<KeHoachBaoTriDto>.Ok(MapDto(kh, DateOnly.FromDateTime(LocalNow)));
    }

    public async Task<ApiResponse<KeHoachBaoTriDto>> CreateAsync(KeHoachUpsertReq req)
    {
        var warnings = new List<string>();
        var err = await ValidateKeHoachAsync(req, isCreate: true, existing: null, warnings);
        if (err != null) return ApiResponse<KeHoachBaoTriDto>.Fail(err);

        var nextDue = ComputeExpectedNextDue(req, null);
        var entity = KE_HOACH_BAO_TRI.Create(
            req.KeHoachId,
            req.TenKeHoach,
            req.ThietBiId,
            req.MauChecklistId,
            req.DonViChuKy,
            req.GiaTriChuKy,
            req.SoNgaySinhLenhTruoc,
            req.ThoiGianDuKienPhut,
            req.NgayBatDauApDung,
            nextDue,
            req.MoTa,
            req.TrangThaiKeHoach);

        await _repo.AddPlanAsync(entity);
        await _uow.SaveChangesAsync();

        var res = await GetByIdAsync(entity.KeHoachId);
        res.Message = "Tạo kế hoạch bảo trì định kỳ thành công.";
        res.Warnings = warnings;
        return res;
    }

    public async Task<ApiResponse<KeHoachBaoTriDto>> UpdateAsync(string keHoachId, KeHoachUpsertReq req)
    {
        var entity = await _repo.FindPlanAsync(keHoachId);
        if (entity == null) return ApiResponse<KeHoachBaoTriDto>.Fail("Không tìm thấy kế hoạch bảo trì.");
        if (!string.Equals(entity.ThietBiId, req.ThietBiId?.Trim(), StringComparison.OrdinalIgnoreCase))
            return ApiResponse<KeHoachBaoTriDto>.Fail("Không thể đổi thiết bị của kế hoạch bảo trì đã tồn tại; hãy ngừng áp dụng kế hoạch cũ và tạo kế hoạch mới cho thiết bị khác.");

        req.KeHoachId = keHoachId;
        req.ThietBiId = entity.ThietBiId;
        var warnings = new List<string>();
        var err = await ValidateKeHoachAsync(req, isCreate: false, existing: entity, warnings);
        if (err != null) return ApiResponse<KeHoachBaoTriDto>.Fail(err);

        var nextDue = ComputeExpectedNextDue(req, entity);
        entity.UpdateSchedule(
            req.TenKeHoach,
            req.MauChecklistId,
            req.DonViChuKy,
            req.GiaTriChuKy,
            req.SoNgaySinhLenhTruoc,
            req.ThoiGianDuKienPhut,
            nextDue,
            req.MoTa,
            req.NgayBatDauApDung);
        entity.ChangeStatus(req.TrangThaiKeHoach);

        await _uow.SaveChangesAsync();
        var res = await GetByIdAsync(keHoachId);
        res.Message = "Cập nhật kế hoạch bảo trì định kỳ thành công.";
        res.Warnings = warnings;
        return res;
    }

    public async Task<ApiResponse<bool>> UpdateTrangThaiAsync(string keHoachId, string trangThaiMoi)
    {
        if (trangThaiMoi is not (CmmsConstants.TrangThaiKeHoach.DangApDung or CmmsConstants.TrangThaiKeHoach.TamDung or CmmsConstants.TrangThaiKeHoach.NgungApDung))
            return ApiResponse<bool>.Fail("Trạng thái kế hoạch không hợp lệ.");

        var kh = await _repo.GetPlanWithRelationsForStatusAsync(keHoachId);
        if (kh == null) return ApiResponse<bool>.Fail("Không tìm thấy kế hoạch bảo trì.");

        if (trangThaiMoi == CmmsConstants.TrangThaiKeHoach.DangApDung)
        {
            if (kh.ThietBi.TrangThaiVanHanh == CmmsConstants.TrangThaiThietBi.NgungSuDung)
                return ApiResponse<bool>.Fail("Không thể kích hoạt kế hoạch bảo trì cho thiết bị đã ngừng sử dụng.");

            if (kh.MauChecklist.TrangThaiHieuLuc != CmmsConstants.TrangThaiHieuLuc.DangApDung)
                return ApiResponse<bool>.Fail("Mẫu checklist gắn với kế hoạch đã ngừng áp dụng, vui lòng cập nhật mẫu mới trước khi kích hoạt.");

            if (await _repo.DuplicateActivePlanExistsAsync(keHoachId, kh.ThietBiId, kh.MauChecklistId))
                return ApiResponse<bool>.Fail("Thiết bị này đã có một kế hoạch đang áp dụng khác cho cùng mẫu checklist.");
        }

        kh.ChangeStatus(trangThaiMoi);
        await _uow.SaveChangesAsync();
        return ApiResponse<bool>.Ok(true, $"Đã chuyển kế hoạch sang trạng thái {trangThaiMoi}.");
    }

    public async Task<ApiResponse<List<LichSuBaoTriThietBiDto>>> GetLichSuKyAsync(string keHoachId)
    {
        if (!await _repo.PlanExistsAsync(keHoachId))
            return ApiResponse<List<LichSuBaoTriThietBiDto>>.Fail("Không tìm thấy kế hoạch bảo trì.");

        var list = await _repo.GetClosedPlanWorkOrdersAsync(keHoachId);
        if (list.Count > 0)
        {
            var byWo = await _repo.GetUsedPartLabelsByWorkOrdersAsync(list.Select(x => x.LenhBaoTriId).ToList());
            foreach (var item in list)
            {
                if (byWo.TryGetValue(item.LenhBaoTriId, out var parts))
                    item.PhuTungDaThay = parts;
            }
        }

        return ApiResponse<List<LichSuBaoTriThietBiDto>>.Ok(list);
    }

    public async Task<ApiResponse<List<LichBaoTriDuKienItemDto>>> GetLichDuKienAsync(
        DateOnly tuNgay, DateOnly denNgay, string? thietBiId = null, string? nhomThietBiId = null)
    {
        if (tuNgay > denNgay)
            return ApiResponse<List<LichBaoTriDuKienItemDto>>.Fail("Từ ngày không được lớn hơn đến ngày.");
        if (denNgay.DayNumber - tuNgay.DayNumber > 731)
            return ApiResponse<List<LichBaoTriDuKienItemDto>>.Fail("Khoảng thời gian dự kiến lịch tối đa là 731 ngày (2 năm).");

        var plans = await _repo.GetActivePlansForProjectionAsync(thietBiId, nhomThietBiId);
        var shiftsByGroup = await _repo.LoadQualifiedShiftsByGroupAsync();
        var today = DateOnly.FromDateTime(LocalNow);
        var items = new List<LichBaoTriDuKienItemDto>();

        foreach (var kh in plans)
        {
            var openWo = kh.LenhBaoTris
                .Where(l => l.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaDong && l.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaHuy)
                .OrderByDescending(l => l.ThoiGianDuKienBatDau)
                .FirstOrDefault();

            var startTime = MaintenanceScheduleHelper.ResolveDefaultStartTime(
                shiftsByGroup.GetValueOrDefault(kh.ThietBi.NhomThietBiId, []));

            var mocKyHienTai = openWo != null
                ? DateOnly.FromDateTime(openWo.ThoiGianDuKienBatDau)
                : kh.NgayDenHanTiepTheo;
            var mocHan = openWo != null
                ? DateOnly.FromDateTime(openWo.ThoiGianDuKienKetThuc)
                : kh.NgayDenHanTiepTheo;

            bool isOverdue = today > mocHan;
            if ((mocKyHienTai >= tuNgay && mocKyHienTai <= denNgay) || (mocKyHienTai < tuNgay && isOverdue))
            {
                string trangThaiDuKien = isOverdue
                    ? "QuaHan"
                    : openWo != null
                        ? "DaCoLenh"
                        : today >= mocKyHienTai.AddDays(-kh.SoNgaySinhLenhTruoc)
                            ? "SapDenHan"
                            : "DuKienTuongLai";

                items.Add(new LichBaoTriDuKienItemDto
                {
                    KeHoachId = kh.KeHoachId,
                    TenKeHoach = kh.TenKeHoach,
                    ThietBiId = kh.ThietBiId,
                    TenThietBi = kh.ThietBi.TenThietBi,
                    NhomThietBiId = kh.ThietBi.NhomThietBiId,
                    TenNhomThietBi = kh.ThietBi.NhomThietBi.TenNhom,
                    DonViChuKy = kh.DonViChuKy,
                    GiaTriChuKy = kh.GiaTriChuKy,
                    NgayDuKien = mocKyHienTai,
                    NgaySinhLenhDuKien = mocKyHienTai.AddDays(-kh.SoNgaySinhLenhTruoc),
                    GioBatDauDuKien = openWo != null ? TimeOnly.FromDateTime(openWo.ThoiGianDuKienBatDau) : startTime,
                    ThoiGianDuKienPhut = kh.ThoiGianDuKienPhut,
                    LaKyHienTai = true,
                    LenhDangMoId = openWo?.LenhBaoTriId,
                    TrangThaiDuKien = trangThaiDuKien
                });
            }

            var cursor = mocHan < today ? today : mocHan;
            for (int iter = 0; iter < 1000; iter++)
            {
                cursor = MaintenanceScheduleHelper.AddCycle(
                    cursor, kh.DonViChuKy, kh.GiaTriChuKy, kh.NgayBatDauApDung.Day);
                if (cursor > denNgay) break;

                if (cursor >= tuNgay)
                {
                    items.Add(new LichBaoTriDuKienItemDto
                    {
                        KeHoachId = kh.KeHoachId,
                        TenKeHoach = kh.TenKeHoach,
                        ThietBiId = kh.ThietBiId,
                        TenThietBi = kh.ThietBi.TenThietBi,
                        NhomThietBiId = kh.ThietBi.NhomThietBiId,
                        TenNhomThietBi = kh.ThietBi.NhomThietBi.TenNhom,
                        DonViChuKy = kh.DonViChuKy,
                        GiaTriChuKy = kh.GiaTriChuKy,
                        NgayDuKien = cursor,
                        NgaySinhLenhDuKien = cursor.AddDays(-kh.SoNgaySinhLenhTruoc),
                        GioBatDauDuKien = startTime,
                        ThoiGianDuKienPhut = kh.ThoiGianDuKienPhut,
                        LaKyHienTai = false,
                        LenhDangMoId = null,
                        TrangThaiDuKien = "DuKienTuongLai"
                    });
                }
            }
        }

        var ordered = items
            .OrderBy(i => i.NgayDuKien)
            .ThenBy(i => i.ThietBiId)
            .ThenBy(i => i.KeHoachId)
            .ToList();
        return ApiResponse<List<LichBaoTriDuKienItemDto>>.Ok(ordered);
    }

    public async Task<ApiResponse<SyncWorkOrdersResultDto>> SyncWorkOrdersAsync(int? actorTaiKhoanId = null)
    {
        await _syncLock.Gate.WaitAsync();
        try
        {
            var now = LocalNow;
            var today = DateOnly.FromDateTime(now);

            var plans = await _repo.GetActivePlansForSyncAsync();
            var shiftsByGroup = await _repo.LoadQualifiedShiftsByGroupAsync();
            bool hasPriority2 = await _repo.PriorityExistsAsync(2);

            var head = $"WO-{now:yyyyMM}-";
            var existingCodes = await _repo.GetExistingWorkOrderCodesWithPrefixAsync(head);

            int nextSeq = 0;
            foreach (var id in existingCodes)
                if (int.TryParse(id[head.Length..], out var n) && n > nextSeq) nextSeq = n;

            var newOrders = new List<LENH_BAO_TRI>();
            var newIds = new List<string>();
            foreach (var kh in plans)
            {
                if (kh.ThietBi.TrangThaiVanHanh == CmmsConstants.TrangThaiThietBi.NgungSuDung)
                    continue;

                var ngaySinhLenh = kh.NgayDenHanTiepTheo.AddDays(-kh.SoNgaySinhLenhTruoc);
                if (today < ngaySinhLenh)
                    continue;

                bool coLenhMo = kh.LenhBaoTris.Any(l =>
                    l.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaDong
                    && l.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaHuy);
                if (coLenhMo)
                    continue;

                nextSeq++;
                var woId = $"{head}{nextSeq:D3}";
                var startTime = MaintenanceScheduleHelper.ResolveDefaultStartTime(
                    shiftsByGroup.GetValueOrDefault(kh.ThietBi.NhomThietBiId, []));
                var batDau = kh.NgayDenHanTiepTheo.ToDateTime(startTime);
                int mucUuTienId = today > kh.NgayDenHanTiepTheo && hasPriority2 ? 2 : 3;

                newOrders.Add(LENH_BAO_TRI.CreatePreventive(
                    woId,
                    kh.ThietBiId,
                    kh.KeHoachId,
                    $"Bảo trì định kỳ theo kế hoạch: {kh.TenKeHoach}",
                    mucUuTienId,
                    batDau,
                    batDau.AddMinutes(kh.ThoiGianDuKienPhut)));
                newIds.Add(woId);
            }

            if (newOrders.Count > 0)
            {
                await _uow.BeginTransactionAsync();
                try
                {
                    await _repo.AddWorkOrdersAsync(newOrders);
                    await _uow.SaveChangesAsync();
                    await _audit.WriteAsync(
                        actorTaiKhoanId is > 0 ? actorTaiKhoanId : null,
                        CmmsConstants.LoaiThaoTacLog.PhatLenhBaoTri,
                        string.Join(", ", newIds),
                        $"Đồng bộ tự động sinh {newIds.Count} lệnh bảo trì định kỳ đến hạn: {string.Join(", ", newIds)}.");
                    await _uow.CommitAsync();
                }
                catch
                {
                    await _uow.RollbackAsync();
                    throw;
                }
            }

            return ApiResponse<SyncWorkOrdersResultDto>.Ok(new SyncWorkOrdersResultDto
            {
                SoLenhMoiSinh = newIds.Count,
                DanhSachMaLenhMoi = newIds
            }, newIds.Count > 0 ? $"Đã sinh tự động {newIds.Count} lệnh bảo trì phòng ngừa." : "Không có kế hoạch nào đến hạn cần sinh lệnh.");
        }
        finally
        {
            _syncLock.Gate.Release();
        }
    }

    public async Task<ApiResponse<bool>> DeleteAsync(string keHoachId)
    {
        var entity = await _repo.FindPlanAsync(keHoachId);
        if (entity == null) return ApiResponse<bool>.Fail("Không tìm thấy kế hoạch bảo trì.");

        if (await _repo.HasAnyWorkOrderForPlanAsync(keHoachId))
            return ApiResponse<bool>.Fail("Không thể xóa kế hoạch đã có lệnh bảo trì liên kết. Vui lòng chuyển sang NgungApDung.");

        _repo.RemovePlan(entity);
        await _uow.SaveChangesAsync();
        return ApiResponse<bool>.Ok(true, "Đã xóa kế hoạch bảo trì.");
    }

    private async Task<string?> ValidateKeHoachAsync(
        KeHoachUpsertReq req, bool isCreate, KE_HOACH_BAO_TRI? existing, List<string> warnings)
    {
        if (string.IsNullOrWhiteSpace(req.KeHoachId) || string.IsNullOrWhiteSpace(req.TenKeHoach))
            return "Mã và tên kế hoạch không được để trống.";
        var khId = req.KeHoachId.Trim();
        if (isCreate && await _repo.PlanExistsAsync(khId))
            return $"Mã kế hoạch '{khId}' đã tồn tại.";

        if (req.TrangThaiKeHoach is not (CmmsConstants.TrangThaiKeHoach.DangApDung or CmmsConstants.TrangThaiKeHoach.TamDung or CmmsConstants.TrangThaiKeHoach.NgungApDung))
            return "Trạng thái kế hoạch không hợp lệ.";

        var tbInfo = await _repo.GetEquipmentPlanInfoAsync(req.ThietBiId);
        if (!tbInfo.Exists || tbInfo.TrangThaiVanHanh == CmmsConstants.TrangThaiThietBi.NgungSuDung)
            return "Thiết bị không tồn tại hoặc đã ngừng sử dụng.";

        var mau = await _repo.FindChecklistTemplateAsync(req.MauChecklistId);
        if (mau == null)
            return "Mẫu checklist không tồn tại.";
        if (mau.TrangThaiHieuLuc != CmmsConstants.TrangThaiHieuLuc.DangApDung
            && (isCreate || existing?.MauChecklistId != req.MauChecklistId || req.TrangThaiKeHoach == CmmsConstants.TrangThaiKeHoach.DangApDung))
            return "Mẫu checklist đã ngừng áp dụng, vui lòng chọn mẫu đang hiệu lực.";

        if (mau.NhomThietBiId != tbInfo.NhomThietBiId)
            return $"Mẫu checklist '{mau.TenMau}' thuộc nhóm '{mau.NhomThietBiId}', không khớp với nhóm của thiết bị ('{tbInfo.NhomThietBiId}').";

        if (req.DonViChuKy is not (CmmsConstants.DonViChuKy.Ngay or CmmsConstants.DonViChuKy.Tuan
            or CmmsConstants.DonViChuKy.Thang or CmmsConstants.DonViChuKy.Quy or CmmsConstants.DonViChuKy.Nam))
            return "Đơn vị chu kỳ không hợp lệ.";

        if (req.GiaTriChuKy <= 0 || req.SoNgaySinhLenhTruoc < 0 || req.ThoiGianDuKienPhut <= 0)
            return "Giá trị chu kỳ, thời gian dự kiến phải > 0 và số ngày sinh lệnh trước hạn >= 0.";

        if (req.NgayBatDauApDung == default)
            return "Ngày bắt đầu áp dụng kế hoạch không hợp lệ.";

        int estDays = MaintenanceScheduleHelper.EstimateCycleDays(req.DonViChuKy, req.GiaTriChuKy);
        if (req.SoNgaySinhLenhTruoc > estDays)
            return $"Số ngày sinh lệnh trước hạn ({req.SoNgaySinhLenhTruoc} ngày) không được vượt quá độ dài chu kỳ (~{estDays} ngày).";

        if (req.NgayDenHanTiepTheo.HasValue)
        {
            var expectedNextDue = ComputeExpectedNextDue(req, isCreate ? null : existing);
            if (req.NgayDenHanTiepTheo.Value != expectedNextDue)
            {
                string donViText = req.DonViChuKy switch
                {
                    CmmsConstants.DonViChuKy.Ngay => "ngày",
                    CmmsConstants.DonViChuKy.Tuan => "tuần",
                    CmmsConstants.DonViChuKy.Thang => "tháng",
                    CmmsConstants.DonViChuKy.Quy => "quý",
                    CmmsConstants.DonViChuKy.Nam => "năm",
                    _ => req.DonViChuKy
                };
                string coSo = !isCreate && existing?.NgayHoanThanhGanNhat.HasValue == true
                    ? $"ngày hoàn thành gần nhất {existing.NgayHoanThanhGanNhat.Value:dd/MM/yyyy} + chu kỳ {req.GiaTriChuKy} {donViText}"
                    : $"ngày bắt đầu áp dụng {req.NgayBatDauApDung:dd/MM/yyyy}";
                return $"Ngày đến hạn tiếp theo do hệ thống tự tính, không được nhập tùy ý. "
                    + $"Theo {coSo}, ngày đến hạn hợp lệ là {expectedNextDue:dd/MM/yyyy} "
                    + $"(bạn nhập {req.NgayDenHanTiepTheo.Value:dd/MM/yyyy}).";
            }
        }

        if (req.TrangThaiKeHoach == CmmsConstants.TrangThaiKeHoach.DangApDung
            && await _repo.DuplicateActivePlanExistsAsync(khId, req.ThietBiId, req.MauChecklistId))
        {
            return $"Thiết bị '{req.ThietBiId}' đã có một kế hoạch đang áp dụng khác sử dụng mẫu checklist '{req.MauChecklistId}'.";
        }

        if (estDays > tbInfo.ChuKyKhuyenNghiNgay)
            warnings.Add($"Cảnh báo: Chu kỳ kế hoạch (~{estDays} ngày) dài hơn chu kỳ bảo trì khuyến nghị của thiết bị ({tbInfo.ChuKyKhuyenNghiNgay} ngày).");

        return null;
    }

    internal static DateOnly ComputeExpectedNextDue(KeHoachUpsertReq req, KE_HOACH_BAO_TRI? existing)
    {
        if (existing == null) return req.NgayBatDauApDung;

        bool cycleChanged = existing.DonViChuKy != req.DonViChuKy
            || existing.GiaTriChuKy != req.GiaTriChuKy
            || existing.NgayBatDauApDung != req.NgayBatDauApDung;

        if (existing.NgayHoanThanhGanNhat.HasValue)
        {
            if (!cycleChanged) return existing.NgayDenHanTiepTheo;
            var next = MaintenanceScheduleHelper.AddCycle(
                existing.NgayHoanThanhGanNhat.Value,
                req.DonViChuKy,
                req.GiaTriChuKy,
                req.NgayBatDauApDung.Day);
            return next < req.NgayBatDauApDung ? req.NgayBatDauApDung : next;
        }

        return existing.NgayBatDauApDung != req.NgayBatDauApDung
            ? req.NgayBatDauApDung
            : existing.NgayDenHanTiepTheo;
    }

    internal static KeHoachBaoTriDto MapDto(KE_HOACH_BAO_TRI k, DateOnly today)
    {
        var openWo = k.LenhBaoTris
            .Where(l => l.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaDong && l.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaHuy)
            .OrderByDescending(l => l.ThoiGianDuKienBatDau)
            .FirstOrDefault();

        DateOnly mocHan = openWo != null
            ? DateOnly.FromDateTime(openWo.ThoiGianDuKienKetThuc)
            : k.NgayDenHanTiepTheo;

        string trangThaiHan = "BinhThuong";
        if (k.TrangThaiKeHoach == CmmsConstants.TrangThaiKeHoach.DangApDung
            && k.ThietBi.TrangThaiVanHanh != CmmsConstants.TrangThaiThietBi.NgungSuDung)
        {
            if (today > mocHan)
                trangThaiHan = openWo != null ? "QuaHan_DangCoLenh" : "QuaHan_ChuaCoLenh";
            else if (today >= mocHan.AddDays(-k.SoNgaySinhLenhTruoc))
                trangThaiHan = "SapDenHan";
        }

        return new KeHoachBaoTriDto
        {
            KeHoachId = k.KeHoachId,
            TenKeHoach = k.TenKeHoach,
            ThietBiId = k.ThietBiId,
            TenThietBi = k.ThietBi.TenThietBi,
            MauChecklistId = k.MauChecklistId,
            TenMauChecklist = k.MauChecklist.TenMau,
            DonViChuKy = k.DonViChuKy,
            GiaTriChuKy = k.GiaTriChuKy,
            SoNgaySinhLenhTruoc = k.SoNgaySinhLenhTruoc,
            ThoiGianDuKienPhut = k.ThoiGianDuKienPhut,
            NgayBatDauApDung = k.NgayBatDauApDung,
            NgayHoanThanhGanNhat = k.NgayHoanThanhGanNhat,
            NgayDenHanTiepTheo = k.NgayDenHanTiepTheo,
            TrangThaiKeHoach = k.TrangThaiKeHoach,
            MoTa = k.MoTa,
            LenhDangMoId = openWo?.LenhBaoTriId,
            MocHanMoiNhat = mocHan,
            TrangThaiHan = trangThaiHan
        };
    }
}
