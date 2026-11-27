import type { Package, PackageItem, Service } from '../types';
import { api } from './api';

export type ServiceInput = {
  name: string;
  category: string;
  description?: string | null;
  unitPrice: number;
  unit: string;
  taxRate: number;
  active: boolean;
};

export type PackageInput = {
  name: string;
  description?: string | null;
  price: number;
  taxRate: number;
  active: boolean;
  items: { serviceId?: string | null; label: string; quantity: number; unitPrice: number }[];
};

export const catalogApi = {
  services: (params: { q?: string; category?: string; active?: string; page?: number; pageSize?: number }) =>
    api.get<{ items: Service[]; total: number; page: number; pageSize: number }>('/services', params),
  createService: (body: ServiceInput) => api.post<{ service: Service }>('/services', body),
  updateService: (id: string, body: Partial<ServiceInput>) => api.patch<{ service: Service }>(`/services/${id}`, body),
  archiveService: (id: string) => api.delete<{ ok: true }>(`/services/${id}`),
  packages: (params?: { q?: string }) => api.get<{ items: Package[]; total: number }>('/packages', params),
  createPackage: (body: PackageInput) => api.post<{ package: Package }>('/packages', body),
  updatePackage: (id: string, body: Partial<PackageInput>) => api.patch<{ package: Package }>(`/packages/${id}`, body),
  deletePackage: (id: string) => api.delete<{ ok: true; archived?: boolean }>(`/packages/${id}`),
};

export type { PackageItem };
