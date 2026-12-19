import client from './client';
import { ApiResponse } from '../types/common';
import {
  ChangePasswordRequest,
  CurrentUserDto,
  LoginRequest,
  LoginResponse,
  UpdateProfileRequest,
} from '../types/auth';

export const authApi = {
  async login(req: LoginRequest): Promise<ApiResponse<LoginResponse>> {
    const res = await client.post<ApiResponse<LoginResponse>>('/api/auth/login', req);
    return res.data;
  },

  async logout(): Promise<ApiResponse<object>> {
    const res = await client.post<ApiResponse<object>>('/api/auth/logout');
    return res.data;
  },

  async getMe(): Promise<ApiResponse<CurrentUserDto>> {
    const res = await client.get<ApiResponse<CurrentUserDto>>('/api/auth/me');
    return res.data;
  },

  async changePassword(req: ChangePasswordRequest): Promise<ApiResponse<object>> {
    const res = await client.post<ApiResponse<object>>('/api/auth/change-password', req);
    return res.data;
  },

  async updateProfile(req: UpdateProfileRequest): Promise<ApiResponse<object>> {
    const res = await client.put<ApiResponse<object>>('/api/auth/profile', req);
    return res.data;
  },
};
