import { create } from 'zustand';

interface User {
  id: string;
  email: string;
  fullName: string;
  role: string;
}

interface Organization {
  id: string;
  name: string;
  slug: string;
  currency: string;
}

interface AuthState {
  token: string | null;
  user: User | null;
  organization: Organization | null;
  setAuth: (token: string, user: User, organization: Organization) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: localStorage.getItem('token'),
  user: localStorage.getItem('user') ? JSON.parse(localStorage.getItem('user')!) : null,
  organization: localStorage.getItem('org') ? JSON.parse(localStorage.getItem('org')!) : null,

  setAuth: (token, user, organization) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    localStorage.setItem('org', JSON.stringify(organization));
    set({ token, user, organization });
  },

  logout: () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('org');
    set({ token: null, user: null, organization: null });
  },
}));
