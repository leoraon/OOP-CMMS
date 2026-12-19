export interface LoginRequest {
  tenDangNhap: string;
  matKhau: string;
}

export interface LoginResponse {
  token: string;
  expiresAt: string;
  taiKhoanId: number;
  nhanVienId: string;
  tenDangNhap: string;
  hoTen: string;
  chucVu?: string;
  donViId?: string;
  tenDonVi?: string;
  vaiTroId: number;
  tenVaiTro: string;
  permissions: string[];
}

export interface ChangePasswordRequest {
  matKhauCu: string;
  matKhauMoi: string;
}

export interface UpdateProfileRequest {
  hoTen: string;
  soDienThoai: string;
  email: string;
}

export interface CurrentUserDto {
  taiKhoanId: number;
  nhanVienId: string;
  tenDangNhap: string;
  hoTen: string;
  soDienThoai: string;
  email: string;
  chucVu: string;
  donViId: string;
  tenDonVi: string;
  vaiTroId: number;
  tenVaiTro: string;
  permissions: string[];
}
