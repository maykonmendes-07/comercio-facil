import React, { useState, useEffect } from 'react';
import { API_URL } from '../lib/session';
import { Users, UserPlus, Power, Trash2, X, Check, AlertCircle } from 'lucide-react';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';

interface CashierItem {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
}

interface ManageTenantCashiersModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenantId: string;
  tenantName: string;
  onUpdated?: (count?: number) => void;
  token?: string;
}

export const ManageTenantCashiersModal: React.FC<ManageTenantCashiersModalProps> = ({
  isOpen,
  onClose,
  tenantId,
  tenantName,
  onUpdated,
  token,
}) => {
  const [cashiers, setCashiers] = useState<CashierItem[]>([
    { id: 'c-1', name: 'Carlos Silva (Caixa 01)', email: 'caixa@comerciofacil.com', role: 'CAIXA', isActive: true },
    { id: 'c-2', name: 'Ana Souza (Caixa Tarde)', email: 'ana.caixa@hortifruti.com', role: 'CAIXA', isActive: true },
  ]);

  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [cashierToDelete, setCashierToDelete] = useState<{ id: string; name: string } | null>(null);
  const [isDeletingCashier, setIsDeletingCashier] = useState(false);

  useEffect(() => {
    if (isOpen && token && tenantId) {
      fetch(`${API_URL}/tenants/${tenantId}/cashiers`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (Array.isArray(data)) {
            const onlyCashiers = data.filter((m: any) => m.role === 'CAIXA' || m.role === 'OPERATOR');
            if (onlyCashiers.length > 0) setCashiers(onlyCashiers);
          }
        })
        .catch(() => {});
    }
  }, [isOpen, tenantId, token]);

  if (!isOpen) return null;

  const handleCreateCashier = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!name.trim() || !email.trim() || !password.trim()) {
      setError('Todos os campos são obrigatórios.');
      return;
    }

    if (password.length < 6) {
      setError('A senha deve conter no mínimo 6 dígitos.');
      return;
    }

    setLoading(true);

    try {
      let createdCashier: CashierItem = {
        id: String(Date.now()),
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role: 'CAIXA',
        isActive: true,
      };

      if (token) {
        const res = await fetch(`${API_URL}/tenants/${tenantId}/cashiers`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            password,
          }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.message || 'Erro ao cadastrar operador de caixa.');
        }

        createdCashier = await res.json();
      }

      const nextCashiers = [...cashiers, createdCashier];
      setCashiers(nextCashiers);
      setSuccess(`Operador "${name}" cadastrado com sucesso!`);
      setName('');
      setEmail('');
      setPassword('');
      setIsCreating(false);
      onUpdated?.(nextCashiers.filter((c) => c.isActive).length);
    } catch (err: any) {
      setError(err.message || 'Falha ao salvar operador.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async (id: string, currentStatus: boolean) => {
    try {
      if (token) {
        await fetch(`${API_URL}/users/${id}/toggle-status`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
      const updatedList = cashiers.map((c) => (c.id === id ? { ...c, isActive: !currentStatus } : c));
      setCashiers(updatedList);
      setSuccess('Status do operador alterado com sucesso no banco de dados!');
      onUpdated?.(updatedList.filter((c) => c.isActive).length);
    } catch {
      setError('Erro ao alternar status do operador no banco de dados.');
    }
  };

  const handleDeleteCashier = (id: string, cashierName: string) => {
    setCashierToDelete({ id, name: cashierName });
  };

  const handleConfirmDeleteCashier = async () => {
    if (!cashierToDelete) return;
    setIsDeletingCashier(true);

    try {
      if (token) {
        const res = await fetch(`${API_URL}/users/${cashierToDelete.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Erro ao excluir operador no banco de dados.');
      }
      const remaining = cashiers.filter((c) => c.id !== cashierToDelete.id);
      setCashiers(remaining);
      setSuccess(`Operador "${cashierToDelete.name}" excluído com sucesso do banco de dados.`);
      setCashierToDelete(null);
      onUpdated?.(remaining.filter((c) => c.isActive).length);
    } catch {
      setError('Erro ao excluir operador no banco de dados.');
      setCashierToDelete(null);
    } finally {
      setIsDeletingCashier(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-5 sm:p-7 shadow-2xl transition-colors duration-200">
        <div className="flex items-center justify-between pb-4 border-b border-slate-300 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Operadores de Caixa da Loja</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30 font-bold">
                  Perfil DEV
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Loja: <strong className="text-slate-700 dark:text-slate-300">{tenantName}</strong> &bull; Total: {cashiers.length} operadores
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

        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            Caixas Cadastrados
          </span>
          {!isCreating && (
            <button
              type="button"
              onClick={() => setIsCreating(true)}
              className="touch-btn min-h-[36px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow"
            >
              <UserPlus className="w-4 h-4" />
              <span>+ Novo Caixa</span>
            </button>
          )}
        </div>

        {isCreating && (
          <form
            onSubmit={handleCreateCashier}
            className="mt-4 p-4 rounded-xl bg-slate-200/80 dark:bg-slate-800/60 border border-emerald-300 dark:border-emerald-800/80 space-y-3"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-300 dark:border-slate-700">
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                Cadastrar Novo Caixa para este Comércio
              </span>
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              >
                Cancelar
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nome do Operador *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: João Silva"
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  E-mail *
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="joao.caixa@loja.com"
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Senha Inicial *
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 dígitos"
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="touch-btn min-h-[36px] px-3.5 rounded-lg bg-slate-300 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loading}
                className="touch-btn min-h-[36px] px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow"
              >
                {loading ? 'Salvando...' : 'Salvar Operador'}
              </button>
            </div>
          </form>
        )}

        <div className="mt-4 space-y-2">
          {cashiers.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between p-3 rounded-xl bg-slate-200/70 dark:bg-slate-800/40 border border-slate-300 dark:border-slate-700/60"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center justify-center">
                  CX
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{c.name}</p>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                      Perfil CAIXA
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">{c.email}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold ${
                    c.isActive
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                  }`}
                >
                  {c.isActive ? 'Ativo' : 'Desativado'}
                </span>

                <button
                  type="button"
                  onClick={() => handleToggleStatus(c.id, c.isActive)}
                  title={c.isActive ? 'Desativar caixa' : 'Ativar caixa'}
                  className={`p-1.5 rounded-lg border text-xs transition-colors ${
                    c.isActive
                      ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-rose-500'
                      : 'bg-emerald-100 dark:bg-emerald-950 border-emerald-300 text-emerald-600 hover:bg-emerald-200'
                  }`}
                >
                  <Power className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteCashier(c.id, c.name)}
                  title="Excluir caixa"
                  className="p-1.5 rounded-lg bg-rose-100 dark:bg-rose-950/70 hover:bg-rose-200 text-rose-700 dark:text-rose-400 transition-colors border border-rose-300 dark:border-rose-800"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}

          {cashiers.length === 0 && (
            <p className="text-center text-xs text-slate-500 py-6">
              Nenhum operador de caixa cadastrado para esta loja ainda.
            </p>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-300 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="touch-btn px-4 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold text-xs"
          >
            Fechar
          </button>
        </div>
      </div>

      <ConfirmDeleteModal
        isOpen={Boolean(cashierToDelete)}
        onClose={() => setCashierToDelete(null)}
        onConfirm={handleConfirmDeleteCashier}
        title="Confirmar Exclusão de Operador de Caixa"
        itemName={cashierToDelete?.name}
        itemType="Operador de Caixa"
        isDeleting={isDeletingCashier}
      />
    </div>
  );
};
