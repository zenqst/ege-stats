import { useEffect, useState } from 'react';

let globalToast: ((msg: string) => void) | null = null;

export function toast(msg: string) {
  globalToast?.(msg);
}

export function ToastContainer() {
  const [msg, setMsg] = useState<string | null>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    globalToast = (m: string) => {
      setMsg(m);
      setShow(true);
    };
    return () => {
      globalToast = null;
    };
  }, []);

  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => setShow(false), 5200);
    return () => clearTimeout(t);
  }, [show, msg]);

  return (
    <div
      className={[
        'fixed bottom-7 left-1/2 -translate-x-1/2 z-50',
        'bg-[var(--ink)] text-white text-sm font-semibold px-5 py-3 rounded-xl',
        'transition-all duration-300 max-w-[90vw] text-center',
        show ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5 pointer-events-none',
      ].join(' ')}
    >
      {msg}
    </div>
  );
}
