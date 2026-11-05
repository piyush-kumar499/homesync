import { create } from 'zustand';
import { setToken } from '../services/api';

interface HouseholdInfo {
  id: string;
  name: string;
  inviteCode: string;
}

interface User {
  id: string;
  phone: string;
  name: string;
  fullName?: string;
  relation?: string;
  avatar?: string;
  ageGroup: string;
  role: string;
  householdId?: string;
  household?: HouseholdInfo | null;
  pinSetBy?: string;
  createdByUser?: { id: string; fullName: string; phone: string } | null;
}

interface AuthState {
  token: string | null;
  user: User | null;
  isAuthenticated: boolean;
  forceLogoutMessage: string | null;
  setAuth: (token: string, user: User) => void;
  updateUser: (user: Partial<User>) => void;
  logout: (message?: string) => void;
  clearForceLogoutMessage: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  user: null,
  isAuthenticated: false,
  forceLogoutMessage: null,
  setAuth: (token, user) => {
    setToken(token);
    set({ token, user, isAuthenticated: true, forceLogoutMessage: null });
  },
  updateUser: (updates) => {
    set((state) => ({ user: state.user ? { ...state.user, ...updates } : null }));
  },
  logout: (message?: string) => {
    setToken(null);
    set({ token: null, user: null, isAuthenticated: false, forceLogoutMessage: message || null });
  },
  clearForceLogoutMessage: () => {
    set({ forceLogoutMessage: null });
  },
}));
