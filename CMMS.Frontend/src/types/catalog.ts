// 1. Phân xưởng & Bộ phận
export type LoaiDonViType = 'PhanXuong' | 'DayChuyen' | 'BoPhanQuanLy';

export interface DonViDto {
  donViId: string;
  tenDonVi: string;
  donViChaId?: string | null;
  tenDonViCha?: string | null;
  loaiDonVi: LoaiDonViType | string;
  nguoiPhuTrachId?: string | null;
  tenNguoiPhuTrach?: string | null;
  moTa?: string | null;
  donViCon?: DonViDto[];
}

export interface DonViUpsertReq {
  donViId: string;
  tenDonVi: string;
  donViChaId?: string | null;
  loaiDonVi: string;
  nguoiPhuTrachId?: string | null;
  moTa?: string | null;
}

// 2. Hồ sơ Nhân viên & Năng lực Kỹ thuật viên
export interface NhanVienCatalogDto {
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
  laKyThuatVien?: boolean;
  vaiTroId?: number | null;
  tenVaiTro?: string | null;
}

export interface NhanVienUpsertReq {
  nhanVienId: string;
  hoTen: string;
  soDienThoai: string;
  email: string;
  donViId: string;
  chucVu: string;
  chuyenNganh?: string | null;
  bacTho?: string | null;
  caLamViec?: string | null;
  trangThaiSanSang?: string | null;
  trangThai: string;
}

export interface NhomKtvItemDto {
  nhomThietBiId: string;
  tenNhom: string;
  ghiChu?: string | null;
}

export interface ChuyenMonKtvDto {
  nhanVienId: string;
  hoTen: string;
  chuyenNganh?: string | null;
  bacTho?: string | null;
  caLamViec?: string | null;
  trangThaiSanSang?: string | null;
  nhomThietBi: NhomKtvItemDto[];
}

export interface NhomKtvItemReq {
  nhomThietBiId: string;
  ghiChu?: string | null;
}

export interface CapNhatChuyenMonKtvReq {
  danhSachNhom: NhomKtvItemReq[];
}

// 3. Nhóm Thiết bị, Mã lỗi Sự cố & Cấu hình Mức ưu tiên SLA
export interface NhomThietBiDto {
  nhomThietBiId: string;
  tenNhom: string;
  laCumChiTiet: boolean;
  moTa?: string | null;
}

export interface MaLoiDto {
  maLoiId: string;
  tenLoaiSuCo: string;
  moTaDauHieu: string;
}

export interface MucUuTienDto {
  mucUuTienId: number;
  tenMucUuTien: string;
  thuTuUuTien: number;
  maMauHienThi: string;
  thoiHanPhanHoiPhut: number;
}

// 4. Mẫu Checklist Bảo trì & Hạng mục Kiểm tra [Min, Max]
export interface HangMucChecklistDto {
  hangMucId: number;
  mauChecklistId: string;
  nhomBoPhan: string;
  noiDungCongViec: string;
  kieuKetQua: 'Dat_KhongDat' | 'NhapSoDo' | string;
  tieuChuanYeuCau: string;
  giaTriMin?: number | null;
  giaTriMax?: number | null;
  donViDo?: string | null;
  thuTuThucHien: number;
}

export interface HangMucChecklistReq {
  nhomBoPhan: string;
  noiDungCongViec: string;
  kieuKetQua: string;
  tieuChuanYeuCau: string;
  giaTriMin?: number | null;
  giaTriMax?: number | null;
  donViDo?: string | null;
  thuTuThucHien: number;
}

export interface MauChecklistDto {
  mauChecklistId: string;
  tenMau: string;
  nhomThietBiId: string;
  tenNhomThietBi: string;
  moTaTieuChuan?: string | null;
  trangThaiHieuLuc: 'DangApDung' | 'NgungApDung' | string;
  daKhoaChinhSua: boolean;
  hangMuc: HangMucChecklistDto[];
}

export interface MauChecklistUpsertReq {
  mauChecklistId: string;
  tenMau: string;
  nhomThietBiId: string;
  moTaTieuChuan?: string | null;
  hangMuc: HangMucChecklistReq[];
}

// 5. Danh mục Phụ tùng & Mức tồn tối thiểu
export interface PhuTungDto {
  phuTungId: string;
  tenPhuTung: string;
  loaiPhuTung: 'CoKhi' | 'Dien' | 'TieuHao' | 'DungCu' | string;
  quyCach: string;
  donViTinh: string;
  soLuongTonHienCo: number;
  soLuongDangDuTru: number;
  tonKhoKhaDung: number;
  mucTonToiThieu: number;
  isDuoiMucToiThieu: boolean;
  moTa?: string | null;
}

export interface PhuTungUpsertReq {
  phuTungId: string;
  tenPhuTung: string;
  loaiPhuTung: string;
  quyCach: string;
  donViTinh: string;
  soLuongTonHienCo: number;
  mucTonToiThieu: number;
  moTa?: string | null;
}
