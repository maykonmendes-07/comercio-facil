import React, { useState, useEffect } from 'react';
import { API_URL } from '../lib/session';
import { User, Save, X, Check, AlertCircle, Power, Trash2 } from 'lucide-react';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';

interface EditManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenantName: string;
  manager: {
    id: string;
    name: string;
    email: string;
    isActive: boolean;
  } | null;
  onManagerUpdated: (updated: any) => void;
  onManagerDeleted?: (id: string) => void;
  token?: string;
}

export const EditManagerModal: React.FC<EditManagerModalProps> = ({
  isOpen,
  onClose,
  tenantName,
  manager,
  onManagerUpdated,
  onManagerDeleted,
  token,
}) => {
  const [name, setName] = useState(manager?.name || '');
  const [email, setEmail] = useState(manager?.email || '');
  const [newPassword, setNewPassword] = useState('');
  const [isActive, setIsActive] = useState(manager?.isActive ?? true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (manager) {
      setName(manager.name);
      setEmail(manager.email);
      setNewPassword('');
      setIsActive(manager.isActive);
      setError(null);
      setSuccess(null);
    }
  }, [manager]);

  if (!isOpen || !manager) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!name.trim() || !email.trim()) {
      setError('Nome e e-mail são obrigatórios.');
      return;
    }

    if (newPassword && newPassword.length < 6) {
      setError('A nova senha deve conter no mínimo 6 caracteres.');
      return;
    }

    setLoading(true);

    try {
      const payload: any = {
        name: name.trim(),
        email: email.trim().toLowerCase(),
      };
      if (newPassword.trim()) {
        payload.password = newPassword.trim();
      }

      if (token) {
        const res = await fetch(`${API_URL}/users/${manager.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.message || 'Erro ao atualizar dados do Gerenciador.');
        }

        const data = await res.json();
        onManagerUpdated({ ...manager, ...data, isActive });
      } else {
        onManagerUpdated({ ...manager, ...payload, isActive });
      }

      setSuccess('Dados do Gerenciador atualizados com sucesso!');
      setTimeout(() => {
        onClose();
      }, 800);
    } catch (err: any) {
      setError(err.message || 'Falha ao atualizar dados.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async () => {
    try {
      if (token) {
        await fetch(`${API_URL}/users/${manager.id}/toggle-status`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
      setIsActive(!isActive);
      onManagerUpdated({ ...manager, isActive: !isActive });
      setSuccess(`Usuário ${!isActive ? 'ativado' : 'desativado'} com sucesso!`);
    } catch {
      setError('Erro ao alternar status do usuário.');
    }
  };

  const handleDelete = () => {
    setIsConfirmDeleteOpen(true);
  };

  const handleConfirmDelete = async () => {
    setIsDeleting(true);
    try {
      if (token) {
        const res = await fetch(`${API_URL}/users/${manager.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Erro ao excluir usuário no banco de dados.');
      }
      if (onManagerDeleted) onManagerDeleted(manager.id);
      setIsConfirmDeleteOpen(false);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Falha ao excluir usuário no banco de dados.');
      setIsConfirmDeleteOpen(false);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-5 sm:p-7 shadow-2xl transition-colors duration-200">
        <div className="flex items-center justify-between pb-4 border-b border-slate-300 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Editar Gerenciador</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Loja: <strong className="text-slate-700 dark:text-slate-300">{tenantName}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="mt-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {/* Status atual e botão de alternar */}
        <div className="mt-4 p-3 rounded-xl bg-slate-200/80 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-700 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`}
            />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Status da Conta: <strong>{isActive ? 'Ativo' : 'Desativado'}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={handleToggleStatus}
            className={`touch-btn px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
              isActive
                ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-400 hover:bg-rose-200'
                : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-200'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>{isActive ? 'Desativar' : 'Ativar'}</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
              Nome Completo
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-200/80 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
              E-mail de Acesso
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-slate-200/80 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
              Redefinir Senha (Deixe em branco para não alterar)
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Digite a nova senha se desejar alterar"
              className="w-full bg-slate-200/80 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="pt-3 border-t border-slate-300 dark:border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={handleDelete}
              className="touch-btn min-h-[40px] px-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-400 border border-rose-300 dark:border-rose-800 text-xs font-bold flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Excluir Gerente</span>
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="touch-btn min-h-[40px] px-4 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loading}
                className="touch-btn min-h-[40px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-2 shadow"
              >
                <Save className="w-4 h-4" />
                <span>{loading ? 'Salvando...' : 'Salvar'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      <ConfirmDeleteModal
        isOpen={isConfirmDeleteOpen}
        onClose={() => setIsConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Confirmar Exclusão de Gerenciador"
        itemName={manager.name}
        itemType="Gerenciador"
        isDeleting={isDeleting}
      />
    </div>
  );
};
