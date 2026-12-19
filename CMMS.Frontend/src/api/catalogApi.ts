import client from './client';
import { ApiResponse } from '../types/common';
import {
  CapNhatChuyenMonKtvReq,
  ChuyenMonKtvDto,
  DonViDto,
  DonViUpsertReq,
  MaLoiDto,
  MauChecklistDto,
  MauChecklistUpsertReq,
  MucUuTienDto,
  NhanVienCatalogDto,
  NhanVienUpsertReq,
  NhomThietBiDto,
  PhuTungDto,
  PhuTungUpsertReq,
} from '../types/catalog';

export const catalogApi = {
  // 1. Phân xưởng & Bộ phận (/api/donvi)
  async getDonVis(params?: {
    loaiDonVi?: string;
    keyword?: string;
  }): Promise<ApiResponse<DonViDto[]>> {
    const res = await client.get<ApiResponse<DonViDto[]>>('/api/donvi', { params });
    return res.data;
  },

  async getDonViTree(): Promise<ApiResponse<DonViDto[]>> {
    const res = await client.get<ApiResponse<DonViDto[]>>('/api/donvi/tree');
    return res.data;
  },

  async createDonVi(req: DonViUpsertReq): Promise<ApiResponse<DonViDto>> {
    const res = await client.post<ApiResponse<DonViDto>>('/api/donvi', req);
    return res.data;
  },

  async updateDonVi(id: string, req: DonViUpsertReq): Promise<ApiResponse<DonViDto>> {
    const res = await client.put<ApiResponse<DonViDto>>(
      `/api/donvi/${encodeURIComponent(id)}`,
      req
    );
    return res.data;
  },

  async deleteDonVi(id: string): Promise<ApiResponse<boolean>> {
    const res = await client.delete<ApiResponse<boolean>>(
      `/api/donvi/${encodeURIComponent(id)}`
    );
    return res.data;
  },

  // 2. Hồ sơ Nhân viên & Năng lực KTV (/api/nhanvien, /api/lenh/ho-so-ktv)
  async getNhanViens(params?: {
    keyword?: string;
    donViId?: string;
    trangThai?: string;
  }): Promise<ApiResponse<NhanVienCatalogDto[]>> {
    const res = await client.get<ApiResponse<NhanVienCatalogDto[]>>('/api/nhanvien', {
      params,
    });
    return res.data;
  },

  async createNhanVien(req: NhanVienUpsertReq): Promise<ApiResponse<NhanVienCatalogDto>> {
    const res = await client.post<ApiResponse<NhanVienCatalogDto>>('/api/nhanvien', req);
    return res.data;
  },

  async updateNhanVien(
    id: string,
    req: NhanVienUpsertReq
  ): Promise<ApiResponse<NhanVienCatalogDto>> {
    const res = await client.put<ApiResponse<NhanVienCatalogDto>>(
      `/api/nhanvien/${encodeURIComponent(id)}`,
      req
    );
    return res.data;
  },

  async ngungCongTacNhanVien(id: string): Promise<ApiResponse<boolean>> {
    const res = await client.delete<ApiResponse<boolean>>(
      `/api/nhanvien/${encodeURIComponent(id)}`
    );
    return res.data;
  },

  async getHoSoKtv(params?: {
    thietBiId?: string;
    tuGio?: string;
    denGio?: string;
  }): Promise<ApiResponse<ChuyenMonKtvDto[]>> {
    const res = await client.get<ApiResponse<ChuyenMonKtvDto[]>>('/api/lenh/ho-so-ktv', {
      params,
    });
    return res.data;
  },

  async capNhatChuyenMonKtv(
    nhanVienId: string,
    req: CapNhatChuyenMonKtvReq
  ): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/lenh/ktv/${encodeURIComponent(nhanVienId)}/chuyen-mon`,
      req
    );
    return res.data;
  },

  // 3. Nhóm Thiết bị, Mã lỗi Sự cố & Cấu hình Mức ưu tiên SLA
  async getNhomThietBis(keyword?: string): Promise<ApiResponse<NhomThietBiDto[]>> {
    const res = await client.get<ApiResponse<NhomThietBiDto[]>>('/api/nhomthietbi', {
      params: keyword ? { keyword } : undefined,
    });
    return res.data;
  },

  async createNhomThietBi(req: NhomThietBiDto): Promise<ApiResponse<NhomThietBiDto>> {
    const res = await client.post<ApiResponse<NhomThietBiDto>>('/api/nhomthietbi', req);
    return res.data;
  },

  async updateNhomThietBi(
    id: string,
    req: NhomThietBiDto
  ): Promise<ApiResponse<NhomThietBiDto>> {
    const res = await client.put<ApiResponse<NhomThietBiDto>>(
      `/api/nhomthietbi/${encodeURIComponent(id)}`,
      req
    );
    return res.data;
  },

  async deleteNhomThietBi(id: string): Promise<ApiResponse<boolean>> {
    const res = await client.delete<ApiResponse<boolean>>(
      `/api/nhomthietbi/${encodeURIComponent(id)}`
    );
    return res.data;
  },

  async getMaLois(keyword?: string): Promise<ApiResponse<MaLoiDto[]>> {
    const res = await client.get<ApiResponse<MaLoiDto[]>>('/api/maloi', {
      params: keyword ? { keyword } : undefined,
    });
    return res.data;
  },

  async createMaLoi(req: MaLoiDto): Promise<ApiResponse<MaLoiDto>> {
    const res = await client.post<ApiResponse<MaLoiDto>>('/api/maloi', req);
    return res.data;
  },

  async updateMaLoi(id: string, req: MaLoiDto): Promise<ApiResponse<MaLoiDto>> {
    const res = await client.put<ApiResponse<MaLoiDto>>(
      `/api/maloi/${encodeURIComponent(id)}`,
      req
    );
    return res.data;
  },

  async deleteMaLoi(id: string): Promise<ApiResponse<boolean>> {
    const res = await client.delete<ApiResponse<boolean>>(
      `/api/maloi/${encodeURIComponent(id)}`
    );
    return res.data;
  },

  async getMucUuTiens(): Promise<ApiResponse<MucUuTienDto[]>> {
    const res = await client.get<ApiResponse<MucUuTienDto[]>>('/api/mucuutien');
    return res.data;
  },

  async updateMucUuTien(id: number, req: MucUuTienDto): Promise<ApiResponse<MucUuTienDto>> {
    const res = await client.put<ApiResponse<MucUuTienDto>>(`/api/mucuutien/${id}`, req);
    return res.data;
  },

  // 4. Mẫu Checklist Bảo trì (/api/mauchecklist)
  async getMauChecklists(params?: {
    nhomThietBiId?: string;
    trangThaiHieuLuc?: string;
  }): Promise<ApiResponse<MauChecklistDto[]>> {
    const res = await client.get<ApiResponse<MauChecklistDto[]>>('/api/mauchecklist', {
      params,
    });
    return res.data;
  },

  async getMauChecklistById(id: string): Promise<ApiResponse<MauChecklistDto>> {
    const res = await client.get<ApiResponse<MauChecklistDto>>(
      `/api/mauchecklist/${encodeURIComponent(id)}`
    );
    return res.data;
  },

  async createMauChecklist(
    req: MauChecklistUpsertReq
  ): Promise<ApiResponse<MauChecklistDto>> {
    const res = await client.post<ApiResponse<MauChecklistDto>>('/api/mauchecklist', req);
    return res.data;
  },

  async updateMauChecklist(
    id: string,
    req: MauChecklistUpsertReq
  ): Promise<ApiResponse<MauChecklistDto>> {
    const res = await client.put<ApiResponse<MauChecklistDto>>(
      `/api/mauchecklist/${encodeURIComponent(id)}`,
      req
    );
    return res.data;
  },

  async ngungApDungMauChecklist(id: string): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/mauchecklist/${encodeURIComponent(id)}/ngung-ap-dung`
    );
    return res.data;
  },

  async deleteMauChecklist(id: string): Promise<ApiResponse<boolean>> {
    const res = await client.delete<ApiResponse<boolean>>(
      `/api/mauchecklist/${encodeURIComponent(id)}`
    );
    return res.data;
  },

  // 5. Danh mục Phụ tùng & Mức tồn tối thiểu (/api/phutung)
  async getPhuTungs(params?: {
    keyword?: string;
    loai?: string;
    chiDuoiToiThieu?: boolean;
  }): Promise<ApiResponse<PhuTungDto[]>> {
    const res = await client.get<ApiResponse<PhuTungDto[]>>('/api/phutung', { params });
    return res.data;
  },

  async createPhuTung(req: PhuTungUpsertReq): Promise<ApiResponse<PhuTungDto>> {
    const res = await client.post<ApiResponse<PhuTungDto>>('/api/phutung', req);
    return res.data;
  },

  async updatePhuTung(id: string, req: PhuTungUpsertReq): Promise<ApiResponse<PhuTungDto>> {
    const res = await client.put<ApiResponse<PhuTungDto>>(
      `/api/phutung/${encodeURIComponent(id)}`,
      req
    );
    return res.data;
  },

  async deletePhuTung(id: string): Promise<ApiResponse<boolean>> {
    const res = await client.delete<ApiResponse<boolean>>(
      `/api/phutung/${encodeURIComponent(id)}`
    );
    return res.data;
  },
};
