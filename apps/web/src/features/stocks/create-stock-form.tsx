'use client';

import { createContext, useActionState, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createStockAction, updateStockAction } from './actions';
import type { Stock } from './api';

interface Notice { message: string; kind: 'success' | 'error'; }
const EditorContext = createContext<{ openEditor: (stock: Stock | undefined, trigger: HTMLButtonElement) => void } | null>(null);

function StockNotification({ notice }: { notice: Notice | null }) {
  if (!notice) return null;
  return <div className={`stock-toast stock-toast-${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'} aria-atomic="true">
    <span aria-hidden="true">{notice.kind === 'success' ? '✓' : '!'}</span>
    <span>{notice.message}</span>
  </div>;
}

export function EditStockForm({ stock }: { stock: Stock }) {
  const editor = useContext(EditorContext);
  return <div className="stock-create"><button className="stock-edit-button" type="button" aria-haspopup="dialog"
    aria-label={`ویرایش ${stock.name}`} onClick={event => editor?.openEditor(stock, event.currentTarget)}>ویرایش</button></div>;
}

export function CreateStockForm() {
  const editor = useContext(EditorContext);
  return <div className="stock-create"><button className="primary" type="button" aria-haspopup="dialog" data-create-stock-trigger
    onClick={event => editor?.openEditor(undefined, event.currentTarget)}>＋ افزودن سهم</button></div>;
}

// Keep the editor outside individual rows: a saved stock can move to another
// page or leave the search results without unmounting its success notification.
export function StockFormProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [stock, setStock] = useState<Stock | undefined>();
  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  const trigger = useRef<HTMLButtonElement>(null);
  const dismiss = useCallback(() => {
    setOpen(false);
    if (trigger.current?.isConnected) trigger.current.focus();
    else document.querySelector<HTMLButtonElement>('[data-create-stock-trigger]')?.focus();
  }, []);
  const success = useCallback((message: string) => {
    setNotice({ message, kind: 'success' });
    dismiss();
  }, [dismiss]);
  const failure = useCallback((message: string) => setNotice({ message, kind: 'error' }), []);
  const openEditor = useCallback((selected: Stock | undefined, element: HTMLButtonElement) => {
    trigger.current = element;
    setStock(selected);
    setNotice(null);
    setOpen(true);
  }, []);

  return <EditorContext.Provider value={{ openEditor }}>
    {children}
    {!open && <StockNotification notice={notice} />}
    {open && <StockDialog stock={stock} onDismiss={dismiss} onSuccess={success} onFailure={failure} notice={notice} />}
  </EditorContext.Provider>;
}

function StockDialog({ onDismiss, onSuccess, onFailure, notice, stock }: {
  onDismiss: () => void; onSuccess: (message: string) => void;
  onFailure: (message: string) => void; notice: Notice | null; stock?: Stock;
}) {
  const submit = stock ? updateStockAction.bind(null, stock.id) : createStockAction;
  const [state, action, pending] = useActionState(submit, { error: '', success: '' });
  const dialog = useRef<HTMLDialogElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element?.showModal();
    nameInput.current?.focus();
    return () => {
      element?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    if (state.success) {
      dialog.current?.close();
      onSuccess(state.success);
    } else if (state.error) onFailure(state.error);
  }, [state, onSuccess, onFailure]);

  return <dialog ref={dialog} className="stock-modal" aria-labelledby={titleId} aria-describedby={descriptionId}
    onClose={event => {
      // Strict Mode cleanup queues a close event before the effect reopens the
      // dialog. Ignore that stale event while the dialog is open again.
      if (!event.currentTarget.open) onDismiss();
    }} onCancel={event => { if (pending) event.preventDefault(); }}
    onClick={event => {
      if (pending || event.target !== event.currentTarget) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
        event.currentTarget.close();
      }
    }}>
    <div className="create-stock-panel">
      <div className="stock-modal-heading"><h2 id={titleId}>{stock ? 'ویرایش سهم' : 'افزودن سهم جدید'}</h2>
        <button className="stock-modal-close" type="button" disabled={pending} aria-label="بستن پنجره" onClick={() => dialog.current?.close()}>×</button>
      </div>
      <p id={descriptionId}>نام، کد و محدوده‌ حباب سهم را وارد کنید. مقادیر حباب به درصد هستند.</p>
      <form action={action} aria-busy={pending}>
        <div className="create-stock-fields">
          <div><label htmlFor="new-stock-name">نام سهم</label><input ref={nameInput} id="new-stock-name" name="name" className="field" defaultValue={stock?.name} required maxLength={200} placeholder="مثلاً فولاد مبارکه اصفهان" /></div>
          <div><label htmlFor="new-stock-code">کد سهم</label><input id="new-stock-code" name="code" className="field" defaultValue={stock?.code} required maxLength={100} placeholder="مثلاً IRO1FOLD0001" autoCapitalize="none" spellCheck={false} /></div>
          <div><label htmlFor="new-stock-min">حداقل حباب (%)</label><input id="new-stock-min" name="minBubbleRange" className="field" defaultValue={stock?.minBubbleRange} required maxLength={32} inputMode="decimal" dir="ltr" placeholder="-3" /></div>
          <div><label htmlFor="new-stock-max">حداکثر حباب (%)</label><input id="new-stock-max" name="maxBubbleRange" className="field" defaultValue={stock?.maxBubbleRange} required maxLength={32} inputMode="decimal" dir="ltr" placeholder="3" /></div>
        </div>
        <label className="stock-active-toggle" htmlFor="stock-is-active">
          <input id="stock-is-active" name="isActive" type="checkbox" role="switch" defaultChecked={stock?.isActive ?? true} />
          <span className="stock-switch-track" aria-hidden="true" /><span>سهم فعال باشد</span>
        </label>
        <div className="stock-modal-actions">
          <button className="primary" type="submit" disabled={pending}>{pending ? 'در حال ذخیره…' : stock ? 'ذخیره‌ تغییرات' : 'ثبت سهم'}</button>
          <button className="secondary" type="button" disabled={pending} onClick={() => dialog.current?.close()}>انصراف</button>
        </div>
      </form>
    </div>
    <StockNotification notice={notice} />
  </dialog>;
}
