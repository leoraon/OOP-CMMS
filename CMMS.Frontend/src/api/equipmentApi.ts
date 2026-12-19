import client, { mediaHelper } from './client';
import { ApiResponse } from '../types/common';
import {
  DinhMucLinhKienDto,
  DinhMucUpsertReq,
  LichSuBaoTriThietBiDto,
  PhieuLyLichThietBiDto,
  ThietBiListDto,
  ThietBiUpsertReq,
  ThongSoThietBiDto,
  ThongSoUpsertReq,
} from '../types/equipmentMaintenance';

export const equipmentApi = {
  // 3.1.1 Tìm kiếm danh sách phẳng & Cấu trúc cây 2 cấp
  async search(params?: {
    keyword?: string;
    viTriId?: string;
    boPhanId?: string;
    nhomId?: string;
    trangThai?: string;
  }): Promise<ApiResponse<ThietBiListDto[]>> {
    const res = await client.get<ApiResponse<ThietBiListDto[]>>('/api/thietbi', {
      params,
    });
    return res.data;
  },

  async getTree(params?: {
    keyword?: string;
    viTriId?: string;
    boPhanId?: string;
    nhomId?: string;
    trangThai?: string;
  }): Promise<ApiResponse<ThietBiListDto[]>> {
    const res = await client.get<ApiResponse<ThietBiListDto[]>>('/api/thietbi/tree', {
      params,
    });
    return res.data;
  },

  async getPhieuLyLich(id: string): Promise<ApiResponse<PhieuLyLichThietBiDto>> {
    const res = await client.get<ApiResponse<PhieuLyLichThietBiDto>>(
      `/api/thietbi/${encodeURIComponent(id)}/ly-lich`
    );
    return res.data;
  },

  async exportPhieuLyLich(id: string, format: 'pdf' | 'excel' = 'pdf'): Promise<boolean> {
    const ext = format === 'pdf' ? 'pdf' : 'xlsx';
    return mediaHelper.downloadFile(
      `/api/thietbi/${encodeURIComponent(id)}/ly-lich/export?format=${format}`,
      `LyLich_${id}.${ext}`
    );
  },

  async create(req: ThietBiUpsertReq): Promise<ApiResponse<ThietBiListDto>> {
    const res = await client.post<ApiResponse<ThietBiListDto>>('/api/thietbi', req);
    return res.data;
  },

  async update(id: string, req: ThietBiUpsertReq): Promise<ApiResponse<ThietBiListDto>> {
    const res = await client.put<ApiResponse<ThietBiListDto>>(
      `/api/thietbi/${encodeURIComponent(id)}`,
      req
    );
    return res.data;
  },

  async delete(id: string): Promise<ApiResponse<boolean>> {
    const res = await client.delete<ApiResponse<boolean>>(
      `/api/thietbi/${encodeURIComponent(id)}`
    );
    return res.data;
  },

  // 3.2.1 Cập nhật trạng thái vận hành
  async updateTrangThai(
    id: string,
    trangThaiVanHanh: string
  ): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/thietbi/${encodeURIComponent(id)}/trang-thai`,
      { trangThaiVanHanh }
    );
    return res.data;
  },

  // 3.1.2 Bảng thông số kỹ thuật thiết bị
  async getThongSo(id: string): Promise<ApiResponse<ThongSoThietBiDto[]>> {
    const res = await client.get<ApiResponse<ThongSoThietBiDto[]>>(
      `/api/thietbi/${encodeURIComponent(id)}/thongso`
    );
    return res.data;
  },

  async addThongSo(
    id: string,
    req: ThongSoUpsertReq
  ): Promise<ApiResponse<ThongSoThietBiDto>> {
    const res = await client.post<ApiResponse<ThongSoThietBiDto>>(
      `/api/thietbi/${encodeURIComponent(id)}/thongso`,
      req
    );
    return res.data;
  },

  async updateThongSo(
    thongSoId: number,
    req: ThongSoUpsertReq
  ): Promise<ApiResponse<ThongSoThietBiDto>> {
    const res = await client.put<ApiResponse<ThongSoThietBiDto>>(
      `/api/thietbi/thongso/${thongSoId}`,
      req
    );
    return res.data;
  },

  async deleteThongSo(thongSoId: number): Promise<ApiResponse<boolean>> {
    const res = await client.delete<ApiResponse<boolean>>(
      `/api/thietbi/thongso/${thongSoId}`
    );
    return res.data;
  },

  // 3.1.3 Ảnh đại diện & Tài liệu PDF hướng dẫn vận hành
  async uploadAnh(id: string, file: File): Promise<ApiResponse<string>> {
    const fd = new FormData();
    fd.append('file', file);
    const res = await client.post<ApiResponse<string>>(
      `/api/thietbi/${encodeURIComponent(id)}/upload-anh`,
      fd
    );
    return res.data;
  },

  async uploadPdf(id: string, file: File): Promise<ApiResponse<string>> {
    const fd = new FormData();
    fd.append('file', file);
    const res = await client.post<ApiResponse<string>>(
      `/api/thietbi/${encodeURIComponent(id)}/upload-pdf`,
      fd
    );
    return res.data;
  },

  getAnhUrl(id: string): string {
    return `/api/thietbi/${encodeURIComponent(id)}/anh`;
  },

  getTaiLieuUrl(id: string): string {
    return `/api/thietbi/${encodeURIComponent(id)}/tai-lieu`;
  },

  // 3.1.4 Định mức linh kiện theo thiết bị
  async getDinhMuc(
    thietBiId: string,
    chiThayTheDinhKy = false
  ): Promise<ApiResponse<DinhMucLinhKienDto[]>> {
    const res = await client.get<ApiResponse<DinhMucLinhKienDto[]>>(
      `/api/dinhmuc/${encodeURIComponent(thietBiId)}`,
      { params: { chiThayTheDinhKy } }
    );
    return res.data;
  },

  async upsertDinhMuc(req: DinhMucUpsertReq): Promise<ApiResponse<DinhMucLinhKienDto>> {
    const res = await client.post<ApiResponse<DinhMucLinhKienDto>>('/api/dinhmuc', req);
    return res.data;
  },

  async deleteDinhMuc(dinhMucId: number): Promise<ApiResponse<boolean>> {
    const res = await client.delete<ApiResponse<boolean>>(`/api/dinhmuc/${dinhMucId}`);
    return res.data;
  },

  // 3.2.2 Lịch sử bảo trì, sửa chữa & thay thế phụ tùng
  async getLichSu(id: string): Promise<ApiResponse<LichSuBaoTriThietBiDto[]>> {
    const res = await client.get<ApiResponse<LichSuBaoTriThietBiDto[]>>(
      `/api/thietbi/${encodeURIComponent(id)}/lich-su`
    );
    return res.data;
  },
};
