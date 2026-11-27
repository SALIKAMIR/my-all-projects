import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { Tone } from '../lib/format';

type ToastKind = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  message: string;
  kind: ToastKind;
}

const ToastContext = createContext<{
  push: (message: string, kind?: ToastKind) => void;
  show: (message: string, kind?: any) => void;
}>({
  push: () => {},
  show: () => {},
});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const push = useCallback((message: string, kind: ToastKind = 'success') => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, message, kind }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const show = useCallback((message: string, kind: any = 'success') => {
    const mapped: ToastKind = kind === 'emerald' || kind === 'success' ? 'success' : kind === 'rose' || kind === 'error' || kind === 'danger' ? 'error' : 'info';
    push(message, mapped);
  }, [push]);

  const value = useMemo(() => ({ push, show }), [push, show]);
  const toneFor = (kind: ToastKind): Tone => (kind === 'success' ? 'emerald' : kind === 'error' ? 'rose' : 'cyan');

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite" aria-atomic="false">
        {items.map((item) => (
          <div key={item.id} className={`toast tone-${toneFor(item.kind)}`}>
            {item.kind === 'success' ? (
              <CheckCircle2 size={17} />
            ) : item.kind === 'error' ? (
              <AlertTriangle size={17} />
            ) : (
              <Info size={17} />
            )}
            <span style={{ flex: 1 }}>{item.message}</span>
            <button
              className="btn icon sm ghost"
              style={{ border: 'none', background: 'transparent' }}
              onClick={() => setItems((prev) => prev.filter((t) => t.id !== item.id))}
              aria-label="Dismiss"
            >
              <X size={13} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
