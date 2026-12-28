import { PhuTungDto } from './catalog';
import {
  KeHoachBaoTriDto,
  PhieuDuTruXuatDto,
  ThietBiListDto,
  YeuCauBaoTriDto,
} from './equipmentMaintenance';

// ============================================================================
// PHÂN HỆ 5.0: QUẢN LÝ KHO PHỤ TÙNG VÀ VẬT TƯ
// ============================================================================

export interface ChiTietCapNhatTonKhoDto {
  chiTietCapNhatId: number;
  phuTungId: string;
  tenPhuTung: string;
  donViTinh: string;
  soLuongThayDoi: number;
  ghiChu?: string | null;
}

export interface PhieuCapNhatTonKhoDto {
  phieuCapNhatId: string;
  loaiCapNhat: 'BoSungTuKhoNgoai' | 'DieuChinhKiemKe' | string;
  maPhieuKhoNgoai?: string | null;
  thoiDiemLap: string;
  nguoiLapId: string;
  tenNguoiLap: string;
  nguoiXacNhanId?: string | null;
  tenNguoiXacNhan?: string | null;
  thoiDiemXacNhan?: string | null;
  trangThaiPhieu: 'ChoXacNhan' | 'DaXacNhan' | 'TuChoi' | string;
  ghiChu?: string | null;
  chiTiet: ChiTietCapNhatTonKhoDto[];
}

export interface ChiTietCapNhatItemReq {
  phuTungId: string;
  soLuongThayDoi: number;
  ghiChu?: string | null;
}

export interface TaoPhieuCapNhatTonKhoReq {
  loaiCapNhat: 'BoSungTuKhoNgoai' | 'DieuChinhKiemKe' | string;
  maPhieuKhoNgoai?: string | null;
  ghiChu?: string | null;
  chiTiet: ChiTietCapNhatItemReq[];
}

export interface DuyetVuotDuTruReq {
  laPheDuyet: boolean;
  ghiChu?: string | null;
}

// ============================================================================
// PHÂN HỆ 6.0: QUẢN LÝ BÁO CÁO VÀ THỐNG KÊ (DASHBOARD & BC1-BC7)
// ============================================================================

export interface TrangThaiCountDto {
  trangThai: string;
  soLuong: number;
}

export interface DashboardSummaryDto {
  soMayDaBaoTriTrongThang: number;
  soMayChuaBaoTriTrongThang: number;
  soMayQuaHanPM: number;
  tongSoThietBi: number;
  tongPhuTung: number;
  soPhuTungDuoiToiThieu: number;
  tongGioDungMayTrongThang: number;
  soBaoCaoChuaPhanLoai?: number;
  coCauLenhTheoTrangThai: TrangThaiCountDto[];

  // 4 bảng cảnh báo nguy cấp (6.1.2)
  mayDangDungSuCo: ThietBiListDto[];
  yeuCauQuaHanPhanHoi: YeuCauBaoTriDto[];
  keHoachQuaHan: KeHoachBaoTriDto[];
  phuTungDuoiToiThieu: PhuTungDto[];
}

export interface ReportFilterReq {
  tuNgay?: string;
  denNgay?: string;
  viTriLapDatId?: string;
  boPhanQuanLyId?: string;
  nhomThietBiId?: string;
  trangThaiVanHanh?: string;
  chiDuoiToiThieu?: boolean;
}

export interface Bc1TongHopDto {
  tuNgay: string;
  denNgay: string;
  thietBiTheoTrangThai: TrangThaiCountDto[];
  yeuCauTheoTrangThai: TrangThaiCountDto[];
  lenhTheoLoai: TrangThaiCountDto[];
  lenhTheoTrangThai: TrangThaiCountDto[];
  soKeHoachPmDungHan: number;
  soKeHoachPmTreHan: number;
  tyLePmDungHanPhanTram: number;
  tongGioCongKtv: number;
  tongGioDungMaySuCo: number;
  tongSoLuongPhuTungXuat: number;
}

export interface Bc3TienDoPmItemDto {
  keHoachId: string;
  tenKeHoach: string;
  thietBiId: string;
  tenThietBi: string;
  ngayDenHanTiepTheo: string;
  lenhBaoTriId?: string | null;
  nhomKetQua:
    | 'HoanThanhDungHan'
    | 'HoanThanhTreHan'
    | 'ChuaThucHien'
    | 'DangQuaHan'
    | string;
  thoiDiemHoanThanh?: string | null;
}

export interface Bc4SuCoMaLoiDto {
  maLoiId: string;
  tenLoaiSuCo: string;
  soLanXayRa: number;
  tongGioDungMay: number;
  danhSachNguyenNhanGoc: string[];
}

export interface Bc5KtvItemDto {
  nhanVienId: string;
  hoTen: string;
  tenDonVi: string;
  soLenhThamGia: number;
  tongGioCong: number;
}

export interface Bc5BoPhanItemDto {
  donViId: string;
  tenDonVi: string;
  soLuotThamGia: number;
  tongGioCong: number;
}

export interface Bc5KhoiLuongKtvDto {
  theoKyThuatVien: Bc5KtvItemDto[];
  theoBoPhan: Bc5BoPhanItemDto[];
}

export interface Bc7BienDongPhuTungDto {
  phuTungId: string;
  tenPhuTung: string;
  donViTinh: string;
  tongBoSung: number;
  tongXuatDung: number;
  tonCuoiKyHienCo: number;
}

export interface Bc7DoiChieuLenhDto {
  phieuXuatId: string;
  lenhBaoTriId: string;
  phuTungId: string;
  tenPhuTung: string;
  nguoiKhaiBaoId?: string | null;
  tenNguoiKhaiBao?: string | null;
  soLuongDuTru: number;
  soLuongThucDung: number;
  chenhLech: number;
  ghiChuGiaiTrinh?: string | null;
}

export interface Bc7XuatTonDoiChieuDto {
  bienDongTheoPhuTung: Bc7BienDongPhuTungDto[];
  doiChieuDuTruThucDung: Bc7DoiChieuLenhDto[];
}

export type ReportCodeType = 'BC1' | 'BC2' | 'BC3' | 'BC4' | 'BC5' | 'BC6' | 'BC7';
export type ExportFormatType = 'excel' | 'pdf';

export { type PhuTungDto, type PhieuDuTruXuatDto, type ThietBiListDto };
