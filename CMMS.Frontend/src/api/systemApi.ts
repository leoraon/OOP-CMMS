import client, { mediaHelper } from './client';
import { ApiResponse } from '../types/common';
import {
  BieuMauDto,
  CapNhatQuyenVaiTroReq,
  DeXuatTaiKhoanReq,
  GanVaiTroReq,
  KhoaMoTaiKhoanReq,
  NhanVienDto,
  NhatKyDto,
  NhatKyFilterReq,
  NhatKySummaryDto,
  PheDuyetTaiKhoanReq,
  QuyenInfoDto,
  TaiKhoanDto,
  VaiTroDto,
  VaiTroUpsertReq,
} from '../types/system';

export const systemApi = {
  // 1.1 Quản lý người dùng & tài khoản
  async getTaiKhoans(trangThai?: string): Promise<ApiResponse<TaiKhoanDto[]>> {
    const res = await client.get<ApiResponse<TaiKhoanDto[]>>('/api/taikhoan', {
      params: trangThai ? { trangThai } : undefined,
    });
    return res.data;
  },

  async getNhanViens(params?: {
    keyword?: string;
    donViId?: string;
    trangThai?: string;
  }): Promise<ApiResponse<NhanVienDto[]>> {
    const res = await client.get<ApiResponse<NhanVienDto[]>>('/api/nhanvien', {
      params,
    });
    return res.data;
  },

  async deXuatTaiKhoan(req: DeXuatTaiKhoanReq): Promise<ApiResponse<TaiKhoanDto>> {
    const res = await client.post<ApiResponse<TaiKhoanDto>>('/api/taikhoan/de-xuat', req);
    return res.data;
  },

  async pheDuyetTaiKhoan(
    taiKhoanId: number,
    req: PheDuyetTaiKhoanReq
  ): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/taikhoan/${taiKhoanId}/phe-duyet`,
      req
    );
    return res.data;
  },

  async khoaMoTaiKhoan(
    taiKhoanId: number,
    req: KhoaMoTaiKhoanReq
  ): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/taikhoan/${taiKhoanId}/khoa-mo`,
      req
    );
    return res.data;
  },

  async ganVaiTroTaiKhoan(
    taiKhoanId: number,
    req: GanVaiTroReq
  ): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/taikhoan/${taiKhoanId}/vai-tro`,
      req
    );
    return res.data;
  },

  // 1.2 Quản lý vai trò & phân quyền
  async getVaiTros(): Promise<ApiResponse<VaiTroDto[]>> {
    const res = await client.get<ApiResponse<VaiTroDto[]>>('/api/vaitro');
    return res.data;
  },

  async getQuyenCatalog(): Promise<ApiResponse<QuyenInfoDto[]>> {
    const res = await client.get<ApiResponse<QuyenInfoDto[]>>('/api/vaitro/quyen-catalog');
    return res.data;
  },

  async updateVaiTro(vaiTroId: number, req: VaiTroUpsertReq): Promise<ApiResponse<VaiTroDto>> {
    const res = await client.put<ApiResponse<VaiTroDto>>(`/api/vaitro/${vaiTroId}`, req);
    return res.data;
  },

  async capNhatQuyenVaiTro(
    vaiTroId: number,
    req: CapNhatQuyenVaiTroReq
  ): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/vaitro/${vaiTroId}/quyen`,
      req
    );
    return res.data;
  },

  // 1.3 Nhật ký hệ thống (Audit Trail)
  async getNhatKySummary(): Promise<ApiResponse<NhatKySummaryDto>> {
    const res = await client.get<ApiResponse<NhatKySummaryDto>>('/api/nhatky/summary');
    return res.data;
  },

  async searchNhatKy(filter: NhatKyFilterReq): Promise<ApiResponse<NhatKyDto[]>> {
    const res = await client.get<ApiResponse<NhatKyDto[]>>('/api/nhatky', {
      params: filter,
    });
    return res.data;
  },

  // 1.4 Thư viện biểu mẫu chuẩn (BM-01 đến BM-06)
  async getBieuMaus(): Promise<ApiResponse<BieuMauDto[]>> {
    const res = await client.get<ApiResponse<BieuMauDto[]>>('/api/bieumau');
    return res.data;
  },

  getBieuMauUrl(bieuMauId: string): string {
    return `/api/bieumau/${encodeURIComponent(bieuMauId)}/download`;
  },

  async downloadBieuMau(bieuMauId: string, ext: string): Promise<boolean> {
    return mediaHelper.downloadFile(
      `/api/bieumau/${encodeURIComponent(bieuMauId)}/download`,
      `${bieuMauId}.${ext.toLowerCase()}`
    );
  },
};
