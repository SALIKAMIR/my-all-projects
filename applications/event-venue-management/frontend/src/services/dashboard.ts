import type { ActivityRecord, Client, EventRecord, NotificationRecord, Task } from '../types';
import { api } from './api';

export type UpcomingEvent = EventRecord & {
  venue?: { name: string } | null;
  client?: { name: string } | null;
};

export type DashboardData = {
  currency: string;
  currencySymbol: string;
  organizationName: string;
  metrics: {
    totalEvents: number;
    upcomingEvents: number;
    inProgressEvents: number;
    completedEvents: number;
    totalVenues: number;
    venuesInMaintenance: number;
    openTasks: number;
    pendingInquiries: number;
    confirmedBookings: number;
    totalBookings: number;
    revenue: number;
    revenueThisMonth: number;
    pendingPayments: number;
    outstanding: number;
    overdueInvoices: number;
  };
  bookingStatusOverview: Record<string, number>;
  eventStatusOverview: Record<string, number>;
  revenueSeries: { month: string; revenue: number }[];
  upcomingEvents: UpcomingEvent[];
  deadlines: (Task & { assignee?: { name: string } | null; event?: { id: string; title: string } | null })[];
  followUps: { id: string; note: string; dueAt: string; client: { id: string; name: string } }[];
  recentActivity: (ActivityRecord & { user?: { name: string; avatarUrl?: string | null } | null })[];
  recentClients: (Client & { _count?: { events: number } })[];
  notifications: NotificationRecord[];
  unreadNotifications: number;
  venueUtilization: { id: string; name: string; type: string; capacity: number; status: string; utilization: number }[];
  eventPerformance: { id: string; title: string; code: string; budget: number; revenue: number }[];
};

export const dashboardApi = {
  get: () => api.get<DashboardData>('/dashboard'),
};

export const reportsApi = {
  get: (params: { from?: string; to?: string }) => api.get<ReportData>('/reports', params),
};

export type ReportData = {
  currency: string;
  currencySymbol: string;
  range: { from: string; to: string };
  totals: {
    events: number;
    bookings: number;
    revenue: number;
    expenses: number;
    profit: number;
    invoiced: number;
    collected: number;
    outstanding: number;
    conversionRate: number;
    collectionRate: number;
    tasksCompleted: number;
    tasksTotal: number;
  };
  trends: { label: string; revenue: number; expenses: number; bookings: number }[];
  eventCategories: { category: string; count: number }[];
  eventPerformance: {
    id: string;
    code: string;
    title: string;
    status: string;
    startAt: string;
    budget: number;
    revenue: number;
    cost: number;
    profit: number;
    venue?: string | null;
    client?: string | null;
  }[];
  venuePerformance: {
    id: string;
    name: string;
    type: string;
    capacity: number;
    status: string;
    bookings: number;
    confirmedBookings: number;
    revenue: number;
    utilization: number;
  }[];
  clientPerformance: { id: string; name: string; category: string; events: number; bookings: number; businessValue: number }[];
  vendorPerformance: { id: string; name: string; category: string; spend: number; transactions: number; rating: number }[];
  bookingConversion: { converted: number; pending: number; lost: number; inquiry: number };
};
