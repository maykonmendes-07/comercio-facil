import React, { useState, useEffect, useCallback } from 'react';
import { API_URL } from '../lib/session';
import {
  Users,
  UserPlus,
  X,
  Check,
  Power,
  AlertCircle,
  ShieldAlert,
  Trash2,
  Edit,
  KeyRound,
  RefreshCw,
} from 'lucide-react';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { EditCashierModal } from './EditCashierModal';
import { ResetPasswordModal } from './ResetPasswordModal';

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  activeSession?: {
    id: string;
    openedAt: string;
    initialFloat: string;
    expectedCash: string;
  } | null;
}

interface TeamManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  token?: string;
}

export const TeamManagementModal: React.FC<TeamManagementModalProps> = ({
  isOpen,
  onClose,
  token,
}) => {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);

  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [memberToDelete, setMemberToDelete] = useState<{ id: string; name: string } | null>(null);
  const [isDeletingMember, setIsDeletingMember] = useState(false);
  const [cashierToEdit, setCashierToEdit] = useState<TeamMember | null>(null);
  const [cashierToReset, setCashierToReset] = useState<TeamMember | null>(null);

  const loadMembers = useCallback(async () => {
    if (!token) return;
    setLoadingMembers(true);
    try {
      const res = await fetch(`${API_URL}/users`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          const onlyCashiers = data.filter((m: any) => m.role === 'CAIXA' || m.role === 'OPERATOR');
          setMembers(onlyCashiers);
        } else {
          setMembers([]);
        }
      }
    } catch {
      // Falha silenciosa de rede
    } finally {
      setLoadingMembers(false);
    }
  }, [token]);

  useEffect(() => {
    if (isOpen) {
      loadMembers();
    }
  }, [isOpen, loadMembers]);

  if (!isOpen) return null;

  const handleCreateCashier = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!newName.trim() || !newEmail.trim() || !newPassword.trim()) {
      setError('Preencha todos os campos do operador.');
      return;
    }

    if (newPassword.length < 6) {
      setError('A senha deve ter pelo menos 6 dígitos.');
      return;
    }

    setLoading(true);

    try {
      if (token) {
        const res = await fetch(`${API_URL}/users/cashiers`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: newName.trim(),
            email: newEmail.trim().toLowerCase(),
            password: newPassword,
          }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.message || 'Erro ao cadastrar operador.');
        }

        const created = await res.json();
        setMembers((prev) => [...prev, created]);
      } else {
        // Fallback local caso token mock
        const newMember: TeamMember = {
          id: String(Date.now()),
          name: newName.trim(),
          email: newEmail.trim().toLowerCase(),
          role: 'CAIXA',
          isActive: true,
        };
        setMembers((prev) => [...prev, newMember]);
      }

      setSuccess(`Operador "${newName}" cadastrado com sucesso com perfil CAIXA!`);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setIsCreating(false);
    } catch (err: any) {
      setError(err.message || 'Falha na comunicação com o servidor.');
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
      setMembers((prev) =>
        prev.map((m) => (m.id === id ? { ...m, isActive: !currentStatus } : m)),
      );
      setSuccess(`Status do operador alterado com sucesso no banco de dados!`);
    } catch {
      setError('Erro ao alternar status do operador no banco de dados.');
    }
  };

  const handleDeleteMember = (id: string, name: string) => {
    setMemberToDelete({ id, name });
  };

  const handleConfirmDeleteMember = async () => {
    if (!memberToDelete) return;
    setIsDeletingMember(true);
    setError(null);

    try {
      if (token) {
        const res = await fetch(`${API_URL}/users/${memberToDelete.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.message || 'Erro ao excluir operador no banco de dados.');
        }
      }
      setMembers((prev) => prev.filter((m) => m.id !== memberToDelete.id));
      setSuccess(`Operador "${memberToDelete.name}" excluído com sucesso do banco de dados.`);
      setMemberToDelete(null);
    } catch (err: any) {
      setError(err.message || 'Erro ao excluir operador no banco de dados.');
      setMemberToDelete(null);
    } finally {
      setIsDeletingMember(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-5 sm:p-7 shadow-2xl transition-colors duration-200">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-300 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Gestão da Equipe & Operadores de Caixa</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Gerencie os perfis "Caixas" vinculados exclusivamente ao seu comércio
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

        {/* Mensagens de Sucesso ou Erro */}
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

        {/* Botão para abrir formulário de novo caixa */}
        <div className="mt-5 flex justify-between items-center">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            Operadores Cadastrados ({members.length})
          </span>
          {!isCreating && (
            <button
              type="button"
              onClick={() => setIsCreating(true)}
              className="touch-btn min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
            >
              <UserPlus className="w-4 h-4" />
              <span>+ Novo Caixa</span>
            </button>
          )}
        </div>

        {/* Formulário de Criação de Operador */}
        {isCreating && (
          <form
            onSubmit={handleCreateCashier}
            className="mt-4 p-4 rounded-xl bg-slate-200/80 dark:bg-slate-800/60 border border-amber-300 dark:border-amber-800/80 space-y-3"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-300 dark:border-slate-700">
              <span className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <UserPlus className="w-4 h-4" />
                <span>Cadastrar Novo Operador de Caixa</span>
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
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nome Completo
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex: João Silva"
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  E-mail de Acesso
                </label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="joao.caixa@loja.com"
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Senha Inicial
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 6 dígitos"
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                  required
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="touch-btn min-h-[36px] px-3 rounded-lg bg-slate-300 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Voltar
              </button>
              <button
                type="submit"
                disabled={loading}
                className="touch-btn min-h-[36px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow"
              >
                {loading ? 'Salvando...' : 'Salvar Novo Caixa'}
              </button>
            </div>
          </form>
        )}

        {/* Lista de Membros da Equipe */}
        <div className="mt-4 space-y-2">
          {loadingMembers ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-amber-500" />
              <span>Carregando operadores de caixa da sua loja...</span>
            </div>
          ) : members.length === 0 ? (
            <div className="py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-200/40 dark:bg-slate-800/20 border border-dashed border-slate-300 dark:border-slate-800 rounded-xl">
              Nenhum operador de caixa cadastrado neste comércio. Clique em "+ Novo Caixa" acima para cadastrar.
            </div>
          ) : (
            members.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-200/70 dark:bg-slate-800/40 border border-slate-300 dark:border-slate-700/60"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center justify-center">
                    CX
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{member.name}</p>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                        Perfil CAIXA
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">{member.email}</p>
                  </div>
                </div>

                <div className="flex items-center flex-wrap gap-2">
                  {/* Status da Conta */}
                  <span
                    className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold border ${
                      member.isActive
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                        : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/30'
                    }`}
                  >
                    {member.isActive ? 'Ativo' : 'Inativo'}
                  </span>

                  {/* Status da Sessão de Caixa */}
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border flex items-center gap-1 ${
                      member.activeSession
                        ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-500/40'
                        : 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20'
                    }`}
                  >
                    {member.activeSession && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    )}
                    <span>{member.activeSession ? 'Caixa Aberto' : 'Caixa Fechado'}</span>
                  </span>

                  {/* Editar Dados */}
                  <button
                    type="button"
                    onClick={() => setCashierToEdit(member)}
                    title="Editar dados do operador"
                    className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                  >
                    <Edit className="w-4 h-4" />
                  </button>

                  {/* Redefinir Senha */}
                  <button
                    type="button"
                    onClick={() => setCashierToReset(member)}
                    title="Redefinir senha com segurança"
                    className="p-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors"
                  >
                    <KeyRound className="w-4 h-4" />
                  </button>

                  {/* Ativar / Desativar */}
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(member.id, member.isActive)}
                    title={member.isActive ? 'Desativar operador (revoga acesso)' : 'Ativar operador'}
                    className={`p-1.5 rounded-lg border text-xs transition-colors ${
                      member.isActive
                        ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-rose-500'
                        : 'bg-emerald-100 dark:bg-emerald-950 border-emerald-300 text-emerald-600 hover:bg-emerald-200'
                    }`}
                  >
                    <Power className="w-4 h-4" />
                  </button>

                  {/* Excluir */}
                  <button
                    type="button"
                    onClick={() => handleDeleteMember(member.id, member.name)}
                    title="Excluir operador"
                    className="p-1.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Rodapé Informativo */}
        <div className="mt-5 pt-3 border-t border-slate-300 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span className="flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
            <span>Os caixas têm acesso restrito aos cards de frente de caixa.</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="touch-btn px-4 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold"
          >
            Fechar
          </button>
        </div>
      </div>

      <EditCashierModal
        isOpen={Boolean(cashierToEdit)}
        onClose={() => setCashierToEdit(null)}
        cashier={cashierToEdit}
        token={token}
        onCashierUpdated={(updated) => {
          setMembers((prev) =>
            prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m)),
          );
          setSuccess(`Dados do operador "${updated.name}" atualizados com sucesso!`);
          setCashierToEdit(null);
        }}
      />

      {cashierToReset && (
        <ResetPasswordModal
          isOpen={Boolean(cashierToReset)}
          onClose={() => setCashierToReset(null)}
          userId={cashierToReset.id}
          userName={cashierToReset.name}
          userEmail={cashierToReset.email}
          token={token}
          onSuccess={(msg) => {
            setSuccess(msg);
            setCashierToReset(null);
          }}
        />
      )}

      <ConfirmDeleteModal
        isOpen={Boolean(memberToDelete)}
        onClose={() => setMemberToDelete(null)}
        onConfirm={handleConfirmDeleteMember}
        title="Confirmar Exclusão de Operador de Caixa"
        itemName={memberToDelete?.name}
        itemType="Operador de Caixa"
        isDeleting={isDeletingMember}
      />
    </div>
  );
};
