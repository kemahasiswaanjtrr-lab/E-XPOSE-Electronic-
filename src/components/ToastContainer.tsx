import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { useExam } from '../context/ExamContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useExam();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-3 max-w-md w-[calc(100%-2.5rem)] no-print"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.variant === 'success';
        const isWarning = toast.variant === 'warning';

        return (
          <div
            key={toast.id}
            role="status"
            className={`rounded-xl p-4 shadow-lg border-2 flex items-start gap-3.5 transition-all ${
              isSuccess
                ? 'bg-[#15803D] border-[#166534] text-white'
                : isWarning
                  ? 'bg-[#B45309] border-[#92400E] text-white'
                  : 'bg-[#0F172A] border-slate-700 text-white'
            }`}
          >
            {isSuccess ? (
              <CheckCircle2 className="w-7 h-7 shrink-0 text-white mt-0.5" />
            ) : isWarning ? (
              <AlertTriangle className="w-7 h-7 shrink-0 text-white mt-0.5" />
            ) : (
              <Info className="w-7 h-7 shrink-0 text-sky-300 mt-0.5" />
            )}

            <div className="flex-1 min-w-0">
              <p className="text-base font-bold leading-snug">{toast.title}</p>
              <p className="text-sm text-white/95 mt-1 leading-relaxed">{toast.description}</p>
            </div>

            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/20 hover:bg-black/30 text-xs font-bold text-white shrink-0 cursor-pointer"
              aria-label="Tutup notifikasi"
            >
              <X className="w-4 h-4" />
              <span>Tutup</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
