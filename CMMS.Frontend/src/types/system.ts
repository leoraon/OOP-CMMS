export interface NhanVienDto {
  nhanVienId: string;
  hoTen: string;
  soDienThoai: string;
  email: string;
  donViId: string;
  tenDonVi: string;
  chucVu: string;
  chuyenNganh?: string | null;
  bacTho?: string | null;
  caLamViec?: string | null;
  trangThaiSanSang?: string | null;
  trangThai: string;
  coTaiKhoan: boolean;
}

export interface TaiKhoanDto {
  taiKhoanId: number;
  nhanVienId: string;
  hoTenNhanVien: string;
  tenDangNhap: string;
  vaiTroId: number;
  tenVaiTro: string;
  trangThaiTaiKhoan: 'ChoDuyet' | 'DangHoatDong' | 'TuChoi' | 'DangKhoa' | string;
  soLanDangNhapSai: number;
  thoiDiemMoKhoaTam?: string | null;
  ngayTao: string;
  nguoiDuyetId?: string | null;
  tenNguoiDuyet?: string | null;
}

export interface DeXuatTaiKhoanReq {
  nhanVienId: string;
  tenDangNhap: string;
  matKhauKhoiTao: string;
  vaiTroId: number;
}

export interface PheDuyetTaiKhoanReq {
  pheDuyet: boolean;
  ghiChu?: string;
}

export interface KhoaMoTaiKhoanReq {
  khoa: boolean;
  lyDo?: string;
}

export interface VaiTroDto {
  vaiTroId: number;
  tenVaiTro: string;
  moTa?: string | null;
  danhSachQuyen: string[];
}

export interface VaiTroUpsertReq {
  vaiTroId: number;
  tenVaiTro: string;
  moTa?: string | null;
}

export interface QuyenInfoDto {
  code: string;
  tenHienThi: string;
  nhomChucNang: string;
}

export interface CapNhatQuyenVaiTroReq {
  danhSachQuyen: string[];
}

export interface GanVaiTroReq {
  vaiTroId: number;
}

export interface NhatKyDto {
  nhatKyId: number;
  taiKhoanId?: number | null;
  tenDangNhap?: string | null;
  hoTenNhanVien?: string | null;
  thoiDiem: string;
  diaChiIP?: string | null;
  nguonTruyCap: 'LAN' | 'Internet' | string;
  loaiThaoTac: string;
  doiTuongTacDong?: string | null;
  moTaChiTiet: string;
}

export interface NhatKyFilterReq {
  taiKhoanId?: number;
  loaiThaoTac?: string;
  nguonTruyCap?: string;
  diaChiIP?: string;
  tuNgay?: string;
  denNgay?: string;
  keyword?: string;
}

export interface NhatKySummaryDto {
  tongSoBanGhi: number;
  soTruyCapLan: number;
  soTruyCapInternet: number;
  soThaoTacInternet24h: number;
  soDangNhapThatBai24h: number;
  nguonHienTai: 'LAN' | 'Internet';
  diaChiIPHienTai?: string | null;
}

export interface BieuMauDto {
  bieuMauId: string;
  tenBieuMau: string;
  loaiBieuMau: string;
  dinhDangTep: string;
  duongDanTep: string;
  moTa?: string | null;
}
