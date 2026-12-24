using CMMS.Backend.Entities;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.Extensions.DependencyInjection;

namespace CMMS.Backend.Services.Implementations;

public class ChecklistService : IChecklistService
{
    private readonly IChecklistRepository _repo;
    private readonly IUnitOfWork _uow;

    [ActivatorUtilitiesConstructor]
    public ChecklistService(IChecklistRepository repo, IUnitOfWork uow)
    {
        _repo = repo;
        _uow = uow;
    }

    internal ChecklistService(CmmsDbContext db)
        : this(new EfChecklistRepository(db), new EfUnitOfWork(db)) { }

    public async Task<ApiResponse<List<MauChecklistDto>>> GetAllAsync(string? nhomThietBiId, string? trangThaiHieuLuc)
    {
        var items = await _repo.QueryTemplatesAsync(nhomThietBiId, trangThaiHieuLuc);
        var usedByPlan = await _repo.GetTemplateIdsUsedByPlansAsync();
        var usedByResult = await _repo.GetTemplateIdsUsedByResultsAsync();

        var result = items
            .Select(m => MapDto(m, usedByPlan.Contains(m.MauChecklistId) || usedByResult.Contains(m.MauChecklistId)))
            .ToList();
        return ApiResponse<List<MauChecklistDto>>.Ok(result);
    }

    public async Task<ApiResponse<MauChecklistDto>> GetByIdAsync(string mauChecklistId)
    {
        var entity = await _repo.GetTemplateWithDetailsAsync(mauChecklistId);
        if (entity == null) return ApiResponse<MauChecklistDto>.Fail("Không tìm thấy mẫu checklist.");

        bool locked = await _repo.IsTemplateLockedAsync(mauChecklistId);
        return ApiResponse<MauChecklistDto>.Ok(MapDto(entity, locked));
    }

    public async Task<ApiResponse<MauChecklistDto>> CreateAsync(MauChecklistUpsertReq req)
    {
        if (string.IsNullOrWhiteSpace(req.MauChecklistId) || string.IsNullOrWhiteSpace(req.TenMau))
            return ApiResponse<MauChecklistDto>.Fail("Mã và tên mẫu checklist không được trống.");
        if (await _repo.TemplateExistsAsync(req.MauChecklistId.Trim()))
            return ApiResponse<MauChecklistDto>.Fail($"Mã mẫu checklist '{req.MauChecklistId}' đã tồn tại.");
        if (!await _repo.EquipmentGroupExistsAsync(req.NhomThietBiId))
            return ApiResponse<MauChecklistDto>.Fail("Nhóm thiết bị không tồn tại.");

        var itemErr = ValidateHangMucs(req.HangMuc);
        if (itemErr != null) return ApiResponse<MauChecklistDto>.Fail(itemErr);

        var id = req.MauChecklistId.Trim();
        var items = req.HangMuc.Select(h => HANG_MUC_CHECKLIST.Create(
            id,
            h.NhomBoPhan,
            h.NoiDungCongViec,
            h.KieuKetQua,
            h.TieuChuanYeuCau,
            h.KieuKetQua == CmmsConstants.KieuKetQua.NhapSoDo ? h.GiaTriMin : null,
            h.KieuKetQua == CmmsConstants.KieuKetQua.NhapSoDo ? h.GiaTriMax : null,
            h.DonViDo,
            h.ThuTuThucHien));

        var entity = MAU_CHECKLIST.Create(id, req.TenMau, req.NhomThietBiId, req.MoTaTieuChuan, items);
        await _repo.AddTemplateAsync(entity);
        await _uow.SaveChangesAsync();
        return await GetByIdAsync(entity.MauChecklistId);
    }

    public async Task<ApiResponse<MauChecklistDto>> UpdateAsync(string mauChecklistId, MauChecklistUpsertReq req)
    {
        var entity = await _repo.FindTemplateAsync(mauChecklistId);
        if (entity == null) return ApiResponse<MauChecklistDto>.Fail("Không tìm thấy mẫu checklist.");
        if (entity.TrangThaiHieuLuc == CmmsConstants.TrangThaiHieuLuc.NgungApDung)
            return ApiResponse<MauChecklistDto>.Fail("Mẫu checklist đã ngừng áp dụng, không thể chỉnh sửa.");

        if (await _repo.IsTemplateLockedAsync(mauChecklistId))
            return ApiResponse<MauChecklistDto>.Fail("Mẫu checklist đã được đưa vào áp dụng nên bị khóa chỉnh sửa tiêu chuẩn và ngưỡng đo. Hãy ngừng áp dụng mẫu cũ và tạo mẫu mới.");

        if (string.IsNullOrWhiteSpace(req.TenMau))
            return ApiResponse<MauChecklistDto>.Fail("Tên mẫu checklist không được trống.");
        if (!await _repo.EquipmentGroupExistsAsync(req.NhomThietBiId))
            return ApiResponse<MauChecklistDto>.Fail("Nhóm thiết bị không tồn tại.");

        var itemErr = ValidateHangMucs(req.HangMuc);
        if (itemErr != null) return ApiResponse<MauChecklistDto>.Fail(itemErr);

        await _uow.BeginTransactionAsync();
        try
        {
            entity.UpdateHeader(req.TenMau, req.NhomThietBiId, req.MoTaTieuChuan);
            var newItems = req.HangMuc.Select(h => HANG_MUC_CHECKLIST.Create(
                mauChecklistId,
                h.NhomBoPhan,
                h.NoiDungCongViec,
                h.KieuKetQua,
                h.TieuChuanYeuCau,
                h.KieuKetQua == CmmsConstants.KieuKetQua.NhapSoDo ? h.GiaTriMin : null,
                h.KieuKetQua == CmmsConstants.KieuKetQua.NhapSoDo ? h.GiaTriMax : null,
                h.DonViDo,
                h.ThuTuThucHien));

            _repo.ReplaceTemplateItems(entity, newItems);
            await _uow.SaveChangesAsync();
            await _uow.CommitAsync();
            return await GetByIdAsync(mauChecklistId);
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<MauChecklistDto>.Fail($"Lỗi cập nhật mẫu checklist: {ex.Message}");
        }
    }

    public async Task<ApiResponse<bool>> NgungApDungAsync(string mauChecklistId)
    {
        var entity = await _repo.FindTemplateAsync(mauChecklistId);
        if (entity == null) return ApiResponse<bool>.Fail("Không tìm thấy mẫu checklist.");

        int activePlans = await _repo.CountActivePlansUsingTemplateAsync(mauChecklistId);

        if (entity.TrangThaiHieuLuc != CmmsConstants.TrangThaiHieuLuc.NgungApDung)
            entity.ToggleStatus();

        await _uow.SaveChangesAsync();

        var warnings = activePlans > 0
            ? new List<string> { $"Cảnh báo: Có {activePlans} kế hoạch bảo trì đang áp dụng vẫn gắn mẫu checklist này. Vui lòng chuyển các kế hoạch sang mẫu mới." }
            : [];
        return ApiResponse<bool>.Ok(true, "Đã chuyển mẫu checklist sang trạng thái NgungApDung.", warnings);
    }

    public async Task<ApiResponse<bool>> DeleteAsync(string mauChecklistId)
    {
        var entity = await _repo.FindTemplateAsync(mauChecklistId);
        if (entity == null) return ApiResponse<bool>.Fail("Không tìm thấy mẫu checklist.");

        if (await _repo.IsTemplateLockedAsync(mauChecklistId))
            return ApiResponse<bool>.Fail("Không thể xóa mẫu checklist đã từng được áp dụng. Vui lòng chuyển sang NgungApDung.");

        _repo.RemoveTemplate(entity);
        await _uow.SaveChangesAsync();
        return ApiResponse<bool>.Ok(true, "Đã xóa mẫu checklist.");
    }

    private static string? ValidateHangMucs(List<HangMucChecklistReq> items)
    {
        if (items.Count == 0) return "Mẫu checklist phải có ít nhất 1 hạng mục kiểm tra.";
        foreach (var h in items)
        {
            if (string.IsNullOrWhiteSpace(h.NhomBoPhan) || string.IsNullOrWhiteSpace(h.NoiDungCongViec) || string.IsNullOrWhiteSpace(h.TieuChuanYeuCau))
                return "Mỗi hạng mục checklist phải có nhóm bộ phận, nội dung công việc và tiêu chuẩn yêu cầu.";
            if (h.ThuTuThucHien <= 0)
                return $"Hạng mục '{h.NoiDungCongViec}': Thứ tự thực hiện phải > 0.";
            if (h.KieuKetQua is not (CmmsConstants.KieuKetQua.DatKhongDat or CmmsConstants.KieuKetQua.NhapSoDo))
                return $"Kiểu kết quả '{h.KieuKetQua}' không hợp lệ.";
            if (h.KieuKetQua == CmmsConstants.KieuKetQua.NhapSoDo)
            {
                if (!h.GiaTriMin.HasValue && !h.GiaTriMax.HasValue)
                    return $"Hạng mục '{h.NoiDungCongViec}': Kiểu NhapSoDo bắt buộc phải nhập ít nhất ngưỡng Min hoặc ngưỡng Max.";
                if (h.GiaTriMin.HasValue && h.GiaTriMax.HasValue && h.GiaTriMin > h.GiaTriMax)
                    return $"Hạng mục '{h.NoiDungCongViec}': Ngưỡng Min ({h.GiaTriMin}) không được lớn hơn Max ({h.GiaTriMax}).";
            }
        }
        return null;
    }

    private static MauChecklistDto MapDto(MAU_CHECKLIST m, bool locked) => new()
    {
        MauChecklistId = m.MauChecklistId,
        TenMau = m.TenMau,
        NhomThietBiId = m.NhomThietBiId,
        TenNhomThietBi = m.NhomThietBi.TenNhom,
        MoTaTieuChuan = m.MoTaTieuChuan,
        TrangThaiHieuLuc = m.TrangThaiHieuLuc,
        DaKhoaChinhSua = locked,
        HangMuc = m.HangMucs.OrderBy(h => h.ThuTuThucHien).Select(h => new HangMucChecklistDto
        {
            HangMucId = h.HangMucId,
            MauChecklistId = h.MauChecklistId,
            NhomBoPhan = h.NhomBoPhan,
            NoiDungCongViec = h.NoiDungCongViec,
            KieuKetQua = h.KieuKetQua,
            TieuChuanYeuCau = h.TieuChuanYeuCau,
            GiaTriMin = h.GiaTriMin,
            GiaTriMax = h.GiaTriMax,
            DonViDo = h.DonViDo,
            ThuTuThucHien = h.ThuTuThucHien
        }).ToList()
    };
}
