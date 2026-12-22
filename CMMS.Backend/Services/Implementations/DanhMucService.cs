using CMMS.Backend.Entities;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.Extensions.DependencyInjection;

namespace CMMS.Backend.Services.Implementations;

public class DanhMucService : IDanhMucService
{
    private readonly IDanhMucRepository _repo;
    private readonly IUnitOfWork _uow;

    [ActivatorUtilitiesConstructor]
    public DanhMucService(IDanhMucRepository repo, IUnitOfWork uow)
    {
        _repo = repo;
        _uow = uow;
    }

    internal DanhMucService(CmmsDbContext db)
        : this(new EfDanhMucRepository(db), new EfUnitOfWork(db)) { }

    public async Task<ApiResponse<List<DonViDto>>> GetDonViAsync(string? loaiDonVi, string? keyword)
    {
        var list = await _repo.QueryUnitsAsync(loaiDonVi, keyword);
        return ApiResponse<List<DonViDto>>.Ok(list);
    }

    public async Task<ApiResponse<List<DonViDto>>> GetDonViTreeAsync()
    {
        var all = (await GetDonViAsync(null, null)).Data ?? [];
        var map = all.ToDictionary(d => d.DonViId);
        var roots = new List<DonViDto>();

        foreach (var node in all)
        {
            if (!string.IsNullOrEmpty(node.DonViChaId) && map.TryGetValue(node.DonViChaId, out var parent))
                parent.DonViCon.Add(node);
            else
                roots.Add(node);
        }

        return ApiResponse<List<DonViDto>>.Ok(roots);
    }

    public async Task<ApiResponse<DonViDto>> CreateDonViAsync(DonViUpsertReq req)
    {
        var err = await ValidateDonViAsync(req, isCreate: true);
        if (err != null) return ApiResponse<DonViDto>.Fail(err);

        var entity = new PHAN_XUONG_BO_PHAN
        {
            DonViId = req.DonViId.Trim(),
            TenDonVi = req.TenDonVi.Trim(),
            DonViChaId = string.IsNullOrWhiteSpace(req.DonViChaId) ? null : req.DonViChaId.Trim(),
            LoaiDonVi = req.LoaiDonVi,
            NguoiPhuTrachId = string.IsNullOrWhiteSpace(req.NguoiPhuTrachId) ? null : req.NguoiPhuTrachId.Trim(),
            MoTa = req.MoTa?.Trim()
        };
        await _repo.AddUnitAsync(entity);
        await _uow.SaveChangesAsync();
        return ApiResponse<DonViDto>.Ok(new DonViDto
        {
            DonViId = entity.DonViId,
            TenDonVi = entity.TenDonVi,
            DonViChaId = entity.DonViChaId,
            LoaiDonVi = entity.LoaiDonVi,
            NguoiPhuTrachId = entity.NguoiPhuTrachId,
            MoTa = entity.MoTa
        }, "Thêm đơn vị thành công.");
    }

    public async Task<ApiResponse<DonViDto>> UpdateDonViAsync(string donViId, DonViUpsertReq req)
    {
        var entity = await _repo.FindUnitAsync(donViId);
        if (entity == null) return ApiResponse<DonViDto>.Fail("Không tìm thấy đơn vị.");

        req.DonViId = donViId;
        var err = await ValidateDonViAsync(req, isCreate: false);
        if (err != null) return ApiResponse<DonViDto>.Fail(err);

        // Chặn vòng lặp đệ quy cha - con
        if (!string.IsNullOrWhiteSpace(req.DonViChaId))
        {
            var cur = req.DonViChaId.Trim();
            var visited = new HashSet<string> { donViId };
            while (!string.IsNullOrEmpty(cur))
            {
                if (!visited.Add(cur))
                    return ApiResponse<DonViDto>.Fail("Cấu trúc đơn vị cha-con bị tạo vòng lặp.");
                cur = await _repo.GetParentUnitIdAsync(cur);
            }
        }

        entity.TenDonVi = req.TenDonVi.Trim();
        entity.DonViChaId = string.IsNullOrWhiteSpace(req.DonViChaId) ? null : req.DonViChaId.Trim();
        entity.LoaiDonVi = req.LoaiDonVi;
        entity.NguoiPhuTrachId = string.IsNullOrWhiteSpace(req.NguoiPhuTrachId) ? null : req.NguoiPhuTrachId.Trim();
        entity.MoTa = req.MoTa?.Trim();
        await _uow.SaveChangesAsync();

        return ApiResponse<DonViDto>.Ok(new DonViDto
        {
            DonViId = entity.DonViId,
            TenDonVi = entity.TenDonVi,
            DonViChaId = entity.DonViChaId,
            LoaiDonVi = entity.LoaiDonVi,
            NguoiPhuTrachId = entity.NguoiPhuTrachId,
            MoTa = entity.MoTa
        }, "Cập nhật đơn vị thành công.");
    }

    public async Task<ApiResponse<bool>> DeleteDonViAsync(string donViId)
    {
        var entity = await _repo.FindUnitAsync(donViId);
        if (entity == null) return ApiResponse<bool>.Fail("Không tìm thấy đơn vị.");

        if (await _repo.HasChildUnitsAsync(donViId))
            return ApiResponse<bool>.Fail("Không thể xóa đơn vị khi còn dây chuyền/đơn vị con trực thuộc.");
        if (await _repo.HasUnitEmployeesAsync(donViId))
            return ApiResponse<bool>.Fail("Không thể xóa đơn vị đã có nhân viên trực thuộc.");
        if (await _repo.HasUnitEquipmentsAsync(donViId))
            return ApiResponse<bool>.Fail("Không thể xóa đơn vị đang gắn với hồ sơ thiết bị.");

        _repo.RemoveUnit(entity);
        await _uow.SaveChangesAsync();
        return ApiResponse<bool>.Ok(true, "Đã xóa đơn vị.");
    }

    public async Task<ApiResponse<List<NhomThietBiDto>>> GetNhomThietBiAsync(string? keyword)
    {
        var list = await _repo.QueryEquipmentGroupsAsync(keyword);
        return ApiResponse<List<NhomThietBiDto>>.Ok(list);
    }

    public async Task<ApiResponse<NhomThietBiDto>> CreateNhomThietBiAsync(NhomThietBiDto req)
    {
        if (string.IsNullOrWhiteSpace(req.NhomThietBiId) || string.IsNullOrWhiteSpace(req.TenNhom))
            return ApiResponse<NhomThietBiDto>.Fail("Mã và tên nhóm thiết bị không được trống.");
        if (await _repo.EquipmentGroupExistsAsync(req.NhomThietBiId.Trim()))
            return ApiResponse<NhomThietBiDto>.Fail("Mã nhóm thiết bị đã tồn tại.");

        var entity = new NHOM_THIET_BI
        {
            NhomThietBiId = req.NhomThietBiId.Trim(),
            TenNhom = req.TenNhom.Trim(),
            LaCumChiTiet = req.LaCumChiTiet,
            MoTa = req.MoTa?.Trim()
        };
        await _repo.AddEquipmentGroupAsync(entity);
        await _uow.SaveChangesAsync();
        return ApiResponse<NhomThietBiDto>.Ok(req, "Thêm nhóm thiết bị thành công.");
    }

    public async Task<ApiResponse<NhomThietBiDto>> UpdateNhomThietBiAsync(string id, NhomThietBiDto req)
    {
        var entity = await _repo.FindEquipmentGroupAsync(id);
        if (entity == null) return ApiResponse<NhomThietBiDto>.Fail("Không tìm thấy nhóm thiết bị.");
        if (string.IsNullOrWhiteSpace(req.TenNhom))
            return ApiResponse<NhomThietBiDto>.Fail("Tên nhóm thiết bị không được trống.");

        if (entity.LaCumChiTiet != req.LaCumChiTiet && await _repo.HasGroupEquipmentsAsync(id))
            return ApiResponse<NhomThietBiDto>.Fail("Không thể thay đổi phân loại (Máy chính / Cụm chi tiết) của nhóm đã có thiết bị sử dụng.");

        entity.TenNhom = req.TenNhom.Trim();
        entity.LaCumChiTiet = req.LaCumChiTiet;
        entity.MoTa = req.MoTa?.Trim();
        await _uow.SaveChangesAsync();
        req.NhomThietBiId = id;
        return ApiResponse<NhomThietBiDto>.Ok(req, "Cập nhật nhóm thiết bị thành công.");
    }

    public async Task<ApiResponse<bool>> DeleteNhomThietBiAsync(string id)
    {
        var entity = await _repo.FindEquipmentGroupAsync(id);
        if (entity == null) return ApiResponse<bool>.Fail("Không tìm thấy nhóm thiết bị.");

        if (await _repo.IsEquipmentGroupInUseAsync(id))
            return ApiResponse<bool>.Fail("Không thể xóa nhóm thiết bị đã được sử dụng trong hồ sơ máy/checklist/KTV.");

        _repo.RemoveEquipmentGroup(entity);
        await _uow.SaveChangesAsync();
        return ApiResponse<bool>.Ok(true, "Đã xóa nhóm thiết bị.");
    }

    public async Task<ApiResponse<List<MaLoiDto>>> GetMaLoiAsync(string? keyword)
    {
        var list = await _repo.QueryFaultCodesAsync(keyword);
        return ApiResponse<List<MaLoiDto>>.Ok(list);
    }

    public async Task<ApiResponse<MaLoiDto>> CreateMaLoiAsync(MaLoiDto req)
    {
        if (string.IsNullOrWhiteSpace(req.MaLoiId) || string.IsNullOrWhiteSpace(req.TenLoaiSuCo) || string.IsNullOrWhiteSpace(req.MoTaDauHieu))
            return ApiResponse<MaLoiDto>.Fail("Vui lòng nhập đầy đủ mã lỗi, tên loại sự cố và dấu hiệu nhận biết.");
        if (await _repo.FaultCodeExistsAsync(req.MaLoiId.Trim()))
            return ApiResponse<MaLoiDto>.Fail("Mã lỗi đã tồn tại.");

        await _repo.AddFaultCodeAsync(new DANH_MUC_MA_LOI
        {
            MaLoiId = req.MaLoiId.Trim(),
            TenLoaiSuCo = req.TenLoaiSuCo.Trim(),
            MoTaDauHieu = req.MoTaDauHieu.Trim()
        });
        await _uow.SaveChangesAsync();
        return ApiResponse<MaLoiDto>.Ok(req, "Thêm mã lỗi chuẩn hóa thành công.");
    }

    public async Task<ApiResponse<MaLoiDto>> UpdateMaLoiAsync(string id, MaLoiDto req)
    {
        var entity = await _repo.FindFaultCodeAsync(id);
        if (entity == null) return ApiResponse<MaLoiDto>.Fail("Không tìm thấy mã lỗi.");
        if (string.IsNullOrWhiteSpace(req.TenLoaiSuCo) || string.IsNullOrWhiteSpace(req.MoTaDauHieu))
            return ApiResponse<MaLoiDto>.Fail("Tên loại sự cố và mô tả dấu hiệu không được trống.");

        entity.TenLoaiSuCo = req.TenLoaiSuCo.Trim();
        entity.MoTaDauHieu = req.MoTaDauHieu.Trim();
        await _uow.SaveChangesAsync();
        req.MaLoiId = id;
        return ApiResponse<MaLoiDto>.Ok(req, "Cập nhật mã lỗi thành công.");
    }

    public async Task<ApiResponse<bool>> DeleteMaLoiAsync(string id)
    {
        var entity = await _repo.FindFaultCodeAsync(id);
        if (entity == null) return ApiResponse<bool>.Fail("Không tìm thấy mã lỗi.");

        if (await _repo.IsFaultCodeInUseAsync(id))
            return ApiResponse<bool>.Fail("Không thể xóa mã lỗi đã được sử dụng trong yêu cầu hoặc báo cáo sự cố.");

        _repo.RemoveFaultCode(entity);
        await _uow.SaveChangesAsync();
        return ApiResponse<bool>.Ok(true, "Đã xóa mã lỗi.");
    }

    private async Task<string?> ValidateDonViAsync(DonViUpsertReq req, bool isCreate)
    {
        if (string.IsNullOrWhiteSpace(req.DonViId) || string.IsNullOrWhiteSpace(req.TenDonVi))
            return "Mã đơn vị và tên đơn vị không được trống.";

        if (req.LoaiDonVi is not (CmmsConstants.LoaiDonVi.PhanXuong or CmmsConstants.LoaiDonVi.DayChuyen or CmmsConstants.LoaiDonVi.BoPhanQuanLy))
            return "Loại đơn vị không hợp lệ.";

        var dvId = req.DonViId.Trim();
        if (isCreate && await _repo.UnitExistsAsync(dvId))
            return $"Mã đơn vị '{dvId}' đã tồn tại.";

        if (!string.IsNullOrWhiteSpace(req.DonViChaId))
        {
            var chaId = req.DonViChaId.Trim();
            if (chaId == dvId)
                return "Đơn vị không thể tự làm đơn vị cha của chính nó.";

            var cha = await _repo.GetUnitReadOnlyAsync(chaId);
            if (cha == null)
                return "Đơn vị cha không tồn tại.";

            if (req.LoaiDonVi == CmmsConstants.LoaiDonVi.PhanXuong && cha.LoaiDonVi == CmmsConstants.LoaiDonVi.DayChuyen)
                return "Dây chuyền sản xuất không thể làm đơn vị cha của Phân xưởng.";
        }

        if (!string.IsNullOrWhiteSpace(req.NguoiPhuTrachId) && !await _repo.EmployeeExistsAsync(req.NguoiPhuTrachId.Trim()))
            return "Người phụ trách không tồn tại.";

        return null;
    }
}
