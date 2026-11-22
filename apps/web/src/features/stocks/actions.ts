'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { AUTH_API_URL, SESSION_COOKIE } from '../auth/session';

export interface CreateStockState { error: string; success: string; }

export async function observeStocksAction(_state: CreateStockState, _form: FormData): Promise<CreateStockState> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect('/login');
  let response: Response;
  try {
    response = await fetch(`${AUTH_API_URL}/stocks/observe`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store', signal: AbortSignal.timeout(120_000),
    });
  } catch {
    return { error: 'پاسخی از سرور دریافت نشد؛ ممکن است به‌روزرسانی هنوز در حال اجرا باشد. فهرست را بازخوانی کنید.', success: '' };
  }
  if (response.status === 401) redirect('/login');
  if (response.status === 409) return { error: 'به‌روزرسانی سهام در حال اجراست. کمی صبر کنید و فهرست را بازخوانی کنید.', success: '' };
  if (!response.ok) return { error: 'به‌روزرسانی سهام انجام نشد. دوباره تلاش کنید.', success: '' };
  const result = await response.json() as { updated: number; failed: number; skipped: number };
  revalidatePath('/dashboard');
  revalidatePath('/dashboard/observations');
  const numbers = new Intl.NumberFormat('fa-IR');
  const message = `${numbers.format(result.updated)} سهم به‌روز شد؛ ${numbers.format(result.failed)} ناموفق؛ ${numbers.format(result.skipped)} بدون تغییر.`;
  return result.failed ? { error: message, success: '' } : { error: '', success: message };
}

function normalizeDecimal(value: string) {
  return value.trim().replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))).replace(/٫/g, '.').replace(/−/g, '-');
}

export async function createStockAction(_state: CreateStockState, form: FormData): Promise<CreateStockState> {
  return saveStock(form);
}

export async function updateStockAction(id: string, _state: CreateStockState, form: FormData): Promise<CreateStockState> {
  return saveStock(form, id);
}

async function saveStock(form: FormData, id?: string): Promise<CreateStockState> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect('/login');
  const name = String(form.get('name') ?? '').trim();
  const code = String(form.get('code') ?? '').trim();
  const minBubbleRange = normalizeDecimal(String(form.get('minBubbleRange') ?? ''));
  const maxBubbleRange = normalizeDecimal(String(form.get('maxBubbleRange') ?? ''));
  const isActive = form.get('isActive') === 'on';
  if (!name || name.length > 200 || !code || code.length > 100 ||
      [minBubbleRange, maxBubbleRange].some(value => value.length > 32 || !/^[+-]?\d+(?:\.\d+)?$/.test(value))) {
    return { error: 'نام، کد و محدوده‌ حباب معتبر وارد کنید.', success: '' };
  }
  let response: Response;
  try {
    response = await fetch(`${AUTH_API_URL}/stocks${id ? `/${encodeURIComponent(id)}` : ''}`, {
      method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name, code, minBubbleRange, maxBubbleRange, isActive }),
      cache: 'no-store', signal: AbortSignal.timeout(8000),
    });
  } catch { return { error: 'ارتباط با سرور برقرار نشد. دوباره تلاش کنید.', success: '' }; }
  if (response.status === 401) redirect('/login');
  if (response.status === 409) return { error: 'سهمی با این کد قبلاً ثبت شده است.', success: '' };
  if (response.status === 404) return { error: 'سهم موردنظر پیدا نشد. فهرست را بازخوانی کنید.', success: '' };
  if (response.status === 400) return { error: 'اطلاعات معتبر وارد کنید؛ حداقل حباب نباید بیشتر از حداکثر باشد.', success: '' };
  if (!response.ok) return { error: 'ذخیره‌ سهم انجام نشد. دوباره تلاش کنید.', success: '' };
  revalidatePath('/dashboard');
  return { error: '', success: `سهم «${name}» با موفقیت ${id ? 'ویرایش' : 'ثبت'} شد.` };
}
