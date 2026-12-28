import client from './client';
import { ApiResponse } from '../types/common';
import { PhuTungDto } from '../types/catalog';
import {
  KhaiBaoThucDungReq,
  PhieuDuTruXuatDto,
  TaoPhieuDuTruReq,
} from '../types/equipmentMaintenance';
import {
  DuyetVuotDuTruReq,
  PhieuCapNhatTonKhoDto,
  TaoPhieuCapNhatTonKhoReq,
} from '../types/inventoryReport';

export const inventoryApi = {
  // 5.1 Quản lý bổ sung và kiểm kê tồn kho (/api/capnhatkho)
  async getPhieuCapNhats(trangThai?: string): Promise<ApiResponse<PhieuCapNhatTonKhoDto[]>> {
    const res = await client.get<ApiResponse<PhieuCapNhatTonKhoDto[]>>('/api/capnhatkho', {
      params: trangThai ? { trangThai } : undefined,
    });
    return res.data;
  },

  async taoPhieuCapNhat(
    req: TaoPhieuCapNhatTonKhoReq
  ): Promise<ApiResponse<PhieuCapNhatTonKhoDto>> {
    const res = await client.post<ApiResponse<PhieuCapNhatTonKhoDto>>('/api/capnhatkho', req);
    return res.data;
  },

  async xacNhanCapNhat(
    id: string,
    laXacNhan: boolean
  ): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/capnhatkho/${encodeURIComponent(id)}/xac-nhan`,
      null,
      { params: { laXacNhan } }
    );
    return res.data;
  },

  // 5.2 Quản lý xuất dùng và kiểm soát tồn kho (/api/phieuxuat & /api/phutung)
  async getPhieuXuats(params?: {
    lenhBaoTriId?: string;
    trangThai?: string;
  }): Promise<ApiResponse<PhieuDuTruXuatDto[]>> {
    const res = await client.get<ApiResponse<PhieuDuTruXuatDto[]>>('/api/phieuxuat', {
      params,
    });
    return res.data;
  },

  async taoPhieuDuTru(req: TaoPhieuDuTruReq): Promise<ApiResponse<PhieuDuTruXuatDto>> {
    const res = await client.post<ApiResponse<PhieuDuTruXuatDto>>(
      '/api/phieuxuat/du-tru',
      req
    );
    return res.data;
  },

  async huyPhieuDuTru(phieuXuatId: string): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/phieuxuat/${encodeURIComponent(phieuXuatId)}/huy`
    );
    return res.data;
  },

  async khaiBaoThucDung(
    phieuXuatId: string,
    req: KhaiBaoThucDungReq
  ): Promise<ApiResponse<PhieuDuTruXuatDto>> {
    const res = await client.put<ApiResponse<PhieuDuTruXuatDto>>(
      `/api/phieuxuat/${encodeURIComponent(phieuXuatId)}/khai-bao`,
      req
    );
    return res.data;
  },

  async duyetVuotDuTru(
    phieuXuatId: string,
    req: DuyetVuotDuTruReq
  ): Promise<ApiResponse<PhieuDuTruXuatDto>> {
    const res = await client.put<ApiResponse<PhieuDuTruXuatDto>>(
      `/api/phieuxuat/${encodeURIComponent(phieuXuatId)}/duyet-vuot`,
      req
    );
    return res.data;
  },

  async xacNhanXuatDung(
    phieuXuatId: string
  ): Promise<ApiResponse<PhieuDuTruXuatDto>> {
    const res = await client.put<ApiResponse<PhieuDuTruXuatDto>>(
      `/api/phieuxuat/${encodeURIComponent(phieuXuatId)}/xac-nhan-xuat`
    );
    return res.data;
  },

  async getPhuTungs(params?: {
    keyword?: string;
    loai?: string;
    chiDuoiToiThieu?: boolean;
  }): Promise<ApiResponse<PhuTungDto[]>> {
    const res = await client.get<ApiResponse<PhuTungDto[]>>('/api/phutung', {
      params,
    });
    return res.data;
  },
};
