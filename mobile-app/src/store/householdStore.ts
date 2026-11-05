import { create } from 'zustand';
import { authApi } from '../services/api';

interface Member {
  id: string;
  name: string;
  phone: string;
  avatar?: string;
  ageGroup: string;
  role: string;
}

interface HouseholdState {
  members: Member[];
  loading: boolean;
  fetchMembers: () => Promise<void>;
}

export const useHouseholdStore = create<HouseholdState>((set) => ({
  members: [],
  loading: false,
  fetchMembers: async () => {
    set({ loading: true });
    try {
      const res = await authApi.getMembers();
      set({ members: res.data, loading: false });
    } catch {
      set({ loading: false });
    }
  },
}));
