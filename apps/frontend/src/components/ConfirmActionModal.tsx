import React from 'react';
import { AlertTriangle, ShieldAlert, CheckCircle2, X } from 'lucide-react';

export interface ConfirmActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'success';
  isLoading?: boolean;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancelar',
  variant = 'warning',
  isLoading = false,
}) => {
  if (!isOpen) return null;

  const getVariantStyles = () => {
    switch (variant) {
      case 'danger':
        return {
          icon: <ShieldAlert className="w-6 h-6" />,
          iconBg: 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400',
          btnBg: 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/30',
        };
      case 'success':
        return {
          icon: <CheckCircle2 className="w-6 h-6" />,
          iconBg: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400',
          btnBg: 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/30',
        };
      case 'warning':
      default:
        return {
          icon: <AlertTriangle className="w-6 h-6" />,
          iconBg: 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400',
          btnBg: 'bg-amber-600 hover:bg-amber-500 shadow-amber-600/30',
        };
    }
  };

  const styles = getVariantStyles();

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn select-none">
      <div className="relative w-full max-w-md bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-6 shadow-2xl transition-colors duration-200">
        {/* Cabeçalho do Card */}
        <div className="flex items-start justify-between">
          <div
            className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${styles.iconBg}`}
          >
            {styles.icon}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Informações da Operação Crítica */}
        <div className="mt-4 space-y-2">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {title}
          </h3>
          <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed space-y-2">
            {description}
          </div>
        </div>

        {/* Rodapé com Ações no Padrão do Sistema */}
        <div className="mt-6 flex items-center justify-end gap-2.5 pt-3 border-t border-slate-300/80 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="touch-btn px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-semibold transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`touch-btn px-4 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 shadow-lg active:scale-95 transition-all ${styles.btnBg}`}
          >
            <span>{isLoading ? 'Processando...' : confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
