import React, { useState, useEffect } from 'react';
import { API_URL } from '../lib/session';
import {
  Users,
  X,
  Power,
  KeyRound,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { ConfirmActionModal } from './ConfirmActionModal';
import { ResetPasswordModal } from './ResetPasswordModal';

export interface TenantMembersModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenantId: string;
  tenantName: string;
  token?: string;
  onUpdated?: () => void;
}

interface Member {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt: string;
}

export const TenantMembersModal: React.FC<TenantMembersModalProps> = ({
  isOpen,
  onClose,
  tenantId,
  tenantName,
  token,
  onUpdated,
}) => {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Controle de Confirmação para Desativação/Ativação
  const [userToToggle, setUserToToggle] = useState<Member | null>(null);
  const [isToggling, setIsToggling] = useState(false);

  // Controle de Modal para Redefinição de Senha
  const [userToResetPassword, setUserToResetPassword] = useState<Member | null>(null);

  const fetchMembers = () => {
    if (!token || !tenantId) return;
    setLoading(true);
    fetch(`${API_URL}/tenants/${tenantId}/members`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Erro ao listar usuários vinculados ao comércio.');
        return res.json();
      })
      .then((data) => {
        setMembers(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  };

  useEffect(() => {
    if (isOpen) {
      fetchMembers();
    }
  }, [isOpen, tenantId, token]);

  if (!isOpen) return null;

  const handleConfirmToggle = async () => {
    if (!userToToggle || !token) return;
    setIsToggling(true);

    try {
      const res = await fetch(`${API_URL}/users/${userToToggle.id}/toggle-status`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || 'Erro ao alterar status do usuário.');
      }

      setFeedback(
        `Conta de "${userToToggle.name}" ${
          userToToggle.isActive ? 'desativada e sessões invalidadas' : 'reativada'
        } com sucesso!`,
      );
      setTimeout(() => setFeedback(null), 4000);
      setUserToToggle(null);
      fetchMembers();
      if (onUpdated) onUpdated();
    } catch (err: any) {
      setError(err.message);
      setTimeout(() => setError(null), 4000);
    } finally {
      setIsToggling(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn select-none">
      <div className="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden transition-colors duration-200">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-300 dark:border-slate-800 bg-slate-200/50 dark:bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Usuários & Equipe do Comércio
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                {tenantName} &bull; Gerenciadores e Operadores de Caixa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Feedback Flutuante */}
        {feedback && (
          <div className="mx-4 mt-3 p-3 rounded-xl bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{feedback}</span>
          </div>
        )}

        {error && (
          <div className="mx-4 mt-3 p-3 rounded-xl bg-rose-100 dark:bg-rose-950/80 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Lista de Membros */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-3 flex-1">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Carregando membros da equipe...
            </div>
          ) : members.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Nenhum usuário vinculado a este comércio.
            </div>
          ) : (
            members.map((member) => (
              <div
                key={member.id}
                className={`p-3.5 rounded-xl border transition-all flex flex-wrap items-center justify-between gap-3 ${
                  member.isActive
                    ? 'bg-slate-200/70 dark:bg-slate-950/60 border-slate-300 dark:border-slate-800'
                    : 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900/60'
                }`}
              >
                {/* Dados do Usuário */}
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs ${
                      member.role === 'GERENCIADOR'
                        ? 'bg-amber-500/10 text-amber-600 border border-amber-500/30'
                        : 'bg-indigo-500/10 text-indigo-600 border border-indigo-500/30'
                    }`}
                  >
                    {member.role === 'GERENCIADOR' ? 'GR' : 'CX'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white text-xs">
                        {member.name}
                      </span>
                      <span
                        className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                          member.role === 'GERENCIADOR'
                            ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                            : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800'
                        }`}
                      >
                        {member.role}
                      </span>
                      <span
                        className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase ${
                          member.isActive
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                            : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                        }`}
                      >
                        {member.isActive ? 'Ativo' : 'Desativado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                      {member.email}
                    </p>
                  </div>
                </div>

                {/* Ações Administrativas para o Usuário */}
                <div className="flex items-center gap-1.5">
                  {/* Redefinir Senha */}
                  <button
                    type="button"
                    onClick={() => setUserToResetPassword(member)}
                    className="touch-btn px-2.5 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-950/70 hover:bg-amber-200 dark:hover:bg-amber-900 text-amber-800 dark:text-amber-300 font-semibold text-[11px] flex items-center gap-1 border border-amber-300 dark:border-amber-800/80 transition-all"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Redefinir Senha</span>
                  </button>

                  {/* Desativar ou Reativar Conta */}
                  <button
                    type="button"
                    onClick={() => setUserToToggle(member)}
                    className={`touch-btn px-2.5 py-1.5 rounded-lg font-semibold text-[11px] flex items-center gap-1 border transition-all ${
                      member.isActive
                        ? 'bg-rose-100 dark:bg-rose-950/70 hover:bg-rose-200 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                        : 'bg-emerald-100 dark:bg-emerald-950/70 hover:bg-emerald-200 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                    }`}
                  >
                    <Power className="w-3 h-3" />
                    <span>{member.isActive ? 'Desativar Conta' : 'Reativar Conta'}</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Rodapé */}
        <div className="p-4 border-t border-slate-300 dark:border-slate-800 bg-slate-200/50 dark:bg-slate-950/40 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="touch-btn px-4 py-2 rounded-xl bg-slate-300 dark:bg-slate-800 hover:bg-slate-400 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>

      {/* Confirmação de Desativação / Reativação */}
      {userToToggle && (
        <ConfirmActionModal
          isOpen={Boolean(userToToggle)}
          onClose={() => setUserToToggle(null)}
          onConfirm={handleConfirmToggle}
          title={
            userToToggle.isActive
              ? `Desativar Usuário "${userToToggle.name}"?`
              : `Reativar Usuário "${userToToggle.name}"?`
          }
          variant={userToToggle.isActive ? 'danger' : 'success'}
          confirmLabel={
            userToToggle.isActive ? 'Confirmar Desativação' : 'Confirmar Reativação'
          }
          isLoading={isToggling}
          description={
            userToToggle.isActive ? (
              <>
                <p>
                  Ao desativar este usuário, <strong>suas sessões ativas serão invalidadas imediatamente</strong> e ele não conseguirá mais realizar vendas ou acessar o sistema.
                </p>
                <p className="text-[11px] text-slate-500">
                  Esta ação é registrada no log de auditoria global com identificação do DEV responsável.
                </p>
              </>
            ) : (
              <p>
                Ao reativar este usuário, suas permissões operacionais serão restauradas e ele poderá efetuar login normalmente.
              </p>
            )
          }
        />
      )}

      {/* Modal de Redefinição de Senha */}
      {userToResetPassword && (
        <ResetPasswordModal
          isOpen={Boolean(userToResetPassword)}
          onClose={() => setUserToResetPassword(null)}
          userId={userToResetPassword.id}
          userName={userToResetPassword.name}
          userEmail={userToResetPassword.email}
          token={token}
          onSuccess={(msg) => {
            setFeedback(msg);
            setTimeout(() => setFeedback(null), 4000);
          }}
        />
      )}
    </div>
  );
};
