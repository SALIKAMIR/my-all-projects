import { api } from '../../api';
import type { DashboardData } from '../../types';
import type { CategoryPoint, HealthSlice, RevenuePoint } from '../../lib/chart-utils';

export type TabId = 'overview' | 'inventory' | 'sales' | 'procurement' | 'warehouse';

type SalesList = Awaited<ReturnType<typeof api.sales>>;
type ReturnsList = Awaited<ReturnType<typeof api.returns>>;
type SuppliersList = Awaited<ReturnType<typeof api.suppliers>>;
type PurchasesList = Awaited<ReturnType<typeof api.purchases>>;
type WarehousesList = Awaited<ReturnType<typeof api.warehouses>>;
type TransfersList = Awaited<ReturnType<typeof api.transfers>>;
type ReconList = Awaited<ReturnType<typeof api.reconciliationSessions>>;

export type SalesExtras = { kind: 'sales'; sales: SalesList; returns: ReturnsList };
export type ProcurementExtras = { kind: 'procurement'; suppliers: SuppliersList };
export type WarehouseExtras = { kind: 'warehouse'; warehouses: WarehousesList; transfers: TransfersList; recon: ReconList };
export type Extras = SalesExtras | ProcurementExtras | WarehouseExtras;

export type DashboardModel = {
  data: DashboardData;
  kpis: DashboardData['kpis'];
  period: string;
  categoryPoints: CategoryPoint[];
  categoryTotalValue: number;
  healthPoints: CategoryPoint[];
  healthSlices: HealthSlice[];
  healthyPct: number;
  revenuePoints: RevenuePoint[];
  revenueGrowth: number | null;
  spark: number[];

  salesExtras: SalesExtras | null;
  salesReturns: ReturnsList | undefined;
  salesReturnValue: number;
  salesReturnCount: number;

  purchaseData: PurchasesList | null | undefined;
  purchaseSummary: PurchasesList['summary'] | null | undefined;
  pendingPoCount: number;
  pendingPoValue: number;
  receivedPoValue: number;
  procurementBars: Array<{ label: string; value: number }>;
  procurementExtras: ProcurementExtras | null;
  supplierRows: SuppliersList['items'];

  warehouseExtras: WarehouseExtras | null;
  warehouseRows: WarehousesList['items'];
  transfers: TransfersList['items'];
  reconciliations: ReconList['items'];
  transfersInTransit: number;
  reconVariance: number;
  extrasError: string | null;

  navigate: (path: string) => void;
  setTab: (tab: TabId) => void;
};
