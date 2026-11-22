import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AUTH_API_URL, SESSION_COOKIE } from '../auth/session';

export interface Stock {
  id: string; name: string; code: string;
  isActive: boolean;
  minBubbleRange: string; maxBubbleRange: string;
  lastPrice: string | null; lastBubble: string | null;
}
export interface StockList {
  items: Stock[]; page: number; pageSize: number; total: number; totalPages: number;
}

export interface StockObservation {
  id: string; createdAt: string; updated: number; failed: number; skipped: number; messages: string[];
}
export interface ObservationList {
  items: StockObservation[]; page: number; pageSize: number; total: number; totalPages: number;
}

export async function getObservations(page: number): Promise<ObservationList> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect('/login');
  const response = await fetch(`${AUTH_API_URL}/stocks/observations?page=${page}`, {
    headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(8000),
  });
  if (response.status === 401) redirect('/login');
  if (!response.ok) throw new Error('Observation history unavailable');
  return response.json() as Promise<ObservationList>;
}

export async function getStocks(page: number, search: string): Promise<StockList> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect('/login');
  const query = new URLSearchParams({ page: String(page) });
  if (search) query.set('search', search);
  const response = await fetch(`${AUTH_API_URL}/stocks?${query}`, {
    headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(8000),
  });
  if (response.status === 401) redirect('/login');
  if (!response.ok) throw new Error('Stock list unavailable');
  return response.json() as Promise<StockList>;
}
