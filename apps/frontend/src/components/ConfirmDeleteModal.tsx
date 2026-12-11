import React from 'react';
import { Trash2, X } from 'lucide-react';

export interface ConfirmDeleteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  itemName?: string;
  itemType?: string; // Ex: "Comércio", "Gerenciador", "Operador de Caixa", "Produto"
  description?: string;
  isDeleting?: boolean;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  itemName,
  itemType,
  description,
  isDeleting = false,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-md glass-panel rounded-2xl p-6 shadow-2xl border border-slate-700/60 text-white transition-all">
        {/* Cabeçalho do Card com Ícone de Alerta */}
        <div className="flex items-start justify-between">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-400 shrink-0 shadow-lg shadow-rose-500/10">
            <Trash2 className="w-6 h-6" />
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Informações da Exclusão */}
        <div className="mt-4 space-y-2">
          <h3 className="text-base font-bold text-white flex items-center gap-1.5">
            <span>{title}</span>
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            {description || (
              <>
                Tem certeza que deseja excluir permanentemente {itemType ? `o(a) ${itemType.toLowerCase()}` : 'este item'}{' '}
                {itemName && <strong className="text-rose-400 font-bold">"{itemName}"</strong>}?
                Esta ação atualizará o banco de dados imediatamente e removerá todos os registros associados.
              </>
            )}
          </p>
        </div>

        {/* Rodapé com Ações no Padrão do Sistema */}
        <div className="mt-6 flex items-center justify-end gap-2.5 pt-3 border-t border-slate-700/60">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="touch-btn px-4 py-2 rounded-xl btn-charcoal text-xs font-semibold transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="touch-btn px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-rose-600/30 active:scale-95 transition-all"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isDeleting ? 'Excluindo...' : 'Confirmar Exclusão'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
