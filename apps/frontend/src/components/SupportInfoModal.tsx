import React, { useState, useEffect } from 'react';
import { API_URL } from '../lib/session';
import {
  LifeBuoy,
  X,
  Store,
  Calendar,
  Users,
  Package,
  Receipt,
  Clock,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';

export interface SupportInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenantId: string;
  tenantName: string;
  token?: string;
}

interface SupportData {
  id: string;
  name: string;
  tradeName: string;
  slug: string;
  document?: string;
  status: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  stats: {
    totalProducts: number;
    totalSales: number;
    totalCashSessions: number;
    totalMembers: number;
    totalCustomers: number;
  };
  openCashSessions: Array<{
    id: string;
    operatorName: string;
    openedAt: string;
    initialFloat: string | number;
  }>;
  team: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    isActive: boolean;
    createdAt: string;
  }>;
}

export const SupportInfoModal: React.FC<SupportInfoModalProps> = ({
  isOpen,
  onClose,
  tenantId,
  tenantName,
  token,
}) => {
  const [data, setData] = useState<SupportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    setLoading(true);
    setError(null);

    fetch(`${API_URL}/tenants/${tenantId}/support`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('Falha ao carregar informações de suporte.');
        }
        return res.json();
      })
      .then((json) => {
        setData(json);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message || 'Erro ao carregar dados de suporte.');
        setLoading(false);
      });
  }, [isOpen, tenantId, token]);

  if (!isOpen) return null;

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      return d.toLocaleString('pt-BR');
    } catch {
      return dateStr;
    }
  };

  const getStatusBadge = (status?: string, isActive?: boolean) => {
    if (status === 'SUSPENDED' || (!isActive && status !== 'DEACTIVATED')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
          <AlertTriangle className="w-3 h-3" />
          <span>Conta Suspensa</span>
        </span>
      );
    }
    if (status === 'DEACTIVATED' || !isActive) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
          <span>Desativada</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
        <CheckCircle2 className="w-3 h-3" />
        <span>Conta Ativa</span>
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn select-none">
      <div className="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden transition-colors duration-200">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-300 dark:border-slate-800 bg-slate-200/50 dark:bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <LifeBuoy className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Informações de Suporte & Diagnóstico
                </h3>
                {data && getStatusBadge(data.status, data.isActive)}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                {tenantName} &bull; Acesso limitado e auditado sob conformidade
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

        {/* Conteúdo com rolagem */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
          {loading && (
            <div className="py-12 text-center text-xs text-slate-500">
              Carregando dados de suporte com registro de auditoria...
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-100 dark:bg-rose-950/80 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs font-semibold">
              {error}
            </div>
          )}

          {data && !loading && (
            <>
              {/* Aviso de Auditoria Obrigatória */}
              <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 flex items-start gap-2.5 text-xs text-blue-800 dark:text-blue-300">
                <ShieldCheck className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400 mt-0.5" />
                <span>
                  <strong>Ação Auditada:</strong> A visualização destes dados comerciais para suporte foi registrada com sucesso no histórico de auditoria global da plataforma.
                </span>
              </div>

              {/* Seção 1: Identificação Cadastral */}
              <div className="bg-slate-200/80 dark:bg-slate-950/60 border border-slate-300 dark:border-slate-800 rounded-xl p-3.5 space-y-2.5">
                <h4 className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>Identificação do Comércio</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500 block">ID do Sistema:</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200 select-all text-[11px]">
                      {data.id}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Slug / Identificador URL:</span>
                    <span className="font-mono text-purple-600 dark:text-purple-400 font-bold">
                      {data.slug}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Nome / Razão Social:</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {data.name}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Nome Fantasia:</span>
                    <span className="text-slate-800 dark:text-slate-200">
                      {data.tradeName || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Documento (CNPJ / CPF):</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      {data.document || 'Não informado'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Data de Criação:</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      {formatDate(data.createdAt)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Seção 2: Métricas Operacionais Resumidas */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-200/80 dark:bg-slate-950/60 border border-slate-300 dark:border-slate-800 text-center">
                  <div className="text-[10px] text-slate-500 uppercase flex items-center justify-center gap-1">
                    <Package className="w-3 h-3 text-teal-500" />
                    <span>Produtos</span>
                  </div>
                  <span className="text-base font-bold font-mono text-slate-900 dark:text-white">
                    {data.stats.totalProducts}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-200/80 dark:bg-slate-950/60 border border-slate-300 dark:border-slate-800 text-center">
                  <div className="text-[10px] text-slate-500 uppercase flex items-center justify-center gap-1">
                    <Receipt className="w-3 h-3 text-emerald-500" />
                    <span>Total Vendas</span>
                  </div>
                  <span className="text-base font-bold font-mono text-slate-900 dark:text-white">
                    {data.stats.totalSales}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-200/80 dark:bg-slate-950/60 border border-slate-300 dark:border-slate-800 text-center">
                  <div className="text-[10px] text-slate-500 uppercase flex items-center justify-center gap-1">
                    <Users className="w-3 h-3 text-indigo-500" />
                    <span>Equipe</span>
                  </div>
                  <span className="text-base font-bold font-mono text-slate-900 dark:text-white">
                    {data.stats.totalMembers}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-200/80 dark:bg-slate-950/60 border border-slate-300 dark:border-slate-800 text-center">
                  <div className="text-[10px] text-slate-500 uppercase flex items-center justify-center gap-1">
                    <Clock className="w-3 h-3 text-blue-500" />
                    <span>Caixas Abertos</span>
                  </div>
                  <span className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400">
                    {data.openCashSessions.length}
                  </span>
                </div>
              </div>

              {/* Seção 3: Sessões de Caixa em Aberto */}
              <div className="bg-slate-200/80 dark:bg-slate-950/60 border border-slate-300 dark:border-slate-800 rounded-xl p-3.5 space-y-2">
                <h4 className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Sessões de Caixa em Aberto ({data.openCashSessions.length})</span>
                </h4>
                {data.openCashSessions.length === 0 ? (
                  <p className="text-xs text-slate-500">Nenhum caixa está aberto no momento neste comércio.</p>
                ) : (
                  <div className="space-y-2">
                    {data.openCashSessions.map((cs) => (
                      <div
                        key={cs.id}
                        className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-300/80 dark:border-slate-800 text-xs flex items-center justify-between"
                      >
                        <div>
                          <span className="font-bold text-slate-900 dark:text-white">{cs.operatorName}</span>
                          <span className="text-[11px] text-slate-500 block font-mono">
                            Aberto em: {formatDate(cs.openedAt)}
                          </span>
                        </div>
                        <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          Fundo: R$ {Number(cs.initialFloat).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Seção 4: Membros da Equipe */}
              <div className="bg-slate-200/80 dark:bg-slate-950/60 border border-slate-300 dark:border-slate-800 rounded-xl p-3.5 space-y-2">
                <h4 className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Membros da Equipe ({data.team.length})</span>
                </h4>
                <div className="space-y-1.5">
                  {data.team.map((m) => (
                    <div
                      key={m.id}
                      className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-300/80 dark:border-slate-800 text-xs flex items-center justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white">{m.name}</span>
                          <span
                            className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase ${
                              m.role === 'GERENCIADOR'
                                ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                                : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {m.role}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 font-mono">{m.email}</span>
                      </div>
                      <span
                        className={`text-[10px] font-bold ${
                          m.isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                        }`}
                      >
                        {m.isActive ? 'Ativo' : 'Desativado'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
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
    </div>
  );
};
