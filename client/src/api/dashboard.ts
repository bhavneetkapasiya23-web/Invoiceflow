import { DashboardSummary, RevenueMonthPoint, TopClient } from '../types';
import { http } from './http';

export interface DashboardRange {
  from?: string;
  to?: string;
}

export async function getDashboardSummaryApi(range: DashboardRange): Promise<DashboardSummary> {
  const { data } = await http.get<DashboardSummary>('/dashboard/summary', { params: range });
  return data;
}

export async function getRevenueByMonthApi(range: DashboardRange): Promise<RevenueMonthPoint[]> {
  const { data } = await http.get<{ series: RevenueMonthPoint[] }>(
    '/dashboard/revenue-by-month',
    { params: range },
  );
  return data.series;
}

export async function getTopClientsApi(range: DashboardRange): Promise<TopClient[]> {
  const { data } = await http.get<{ clients: TopClient[] }>('/dashboard/top-clients', {
    params: range,
  });
  return data.clients;
}
