import { create } from 'zustand';
import { CurrentUserDto, LoginResponse } from '../types/auth';

interface AuthState {
  token: string | null;
  user: (CurrentUserDto | LoginResponse) | null;
  networkSource: 'LAN' | 'Internet';
  clientIp: string | null;
  setSession: (token: string, user: CurrentUserDto | LoginResponse) => void;
  updateUser: (user: Partial<CurrentUserDto>) => void;
  setNetworkSource: (source: 'LAN' | 'Internet', ip?: string | null) => void;
  clearSession: () => void;
  hasPermission: (...codes: string[]) => boolean;
}

const TOKEN_KEY = 'cmms_jwt_token';
const USER_KEY = 'cmms_auth_user';

const initialToken = localStorage.getItem(TOKEN_KEY);
let initialUser: (CurrentUserDto | LoginResponse) | null = null;
try {
  const raw = localStorage.getItem(USER_KEY);
  if (raw) initialUser = JSON.parse(raw);
} catch {
  initialUser = null;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: initialToken,
  user: initialUser,
  networkSource: 'LAN',
  clientIp: null,

  setSession: (token, user) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    set({ token, user });
  },

  updateUser: (partialUser) => {
    const current = get().user;
    if (!current) return;
    const updated = { ...current, ...partialUser };
    localStorage.setItem(USER_KEY, JSON.stringify(updated));
    set({ user: updated as any });
  },

  setNetworkSource: (source, ip) => {
    set((state) => ({
      networkSource: source,
      clientIp: ip !== undefined ? ip : state.clientIp,
    }));
  },

  clearSession: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    set({ token: null, user: null });
  },

  hasPermission: (...codes: string[]) => {
    const user = get().user;
    if (!user || !user.permissions) return false;
    return codes.some((c) => user.permissions.includes(c));
  },
}));
