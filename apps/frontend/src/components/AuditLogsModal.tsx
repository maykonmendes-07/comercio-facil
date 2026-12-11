import React, { useState, useEffect } from 'react';
import { API_URL } from '../lib/session';
import {
  ShieldAlert,
  ShieldCheck,
  X,
  RefreshCw,
  Search,
  Filter,
  Calendar,
  User,
  Activity,
  AlertTriangle,
} from 'lucide-react';

export interface AuditLogsModalProps {
  isOpen: boolean;
  onClose: () => void;
  token?: string;
  initialTargetId?: string;
  storeNameFilter?: string;
}

interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  targetName?: string;
  details?: string;
  status: string;
  createdAt: string;
}

export const AuditLogsModal: React.FC<AuditLogsModalProps> = ({
  isOpen,
  onClose,
  token,
  initialTargetId,
  storeNameFilter,
}) => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionFilter, setActionFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const fetchLogs = () => {
    if (!token) return;
    setLoading(true);
    setError(null);

    let url = `${API_URL}/audit?limit=100`;
    if (initialTargetId) {
      url += `&targetId=${encodeURIComponent(initialTargetId)}`;
    }

    fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Erro ao buscar histórico de auditoria.');
        return res.json();
      })
      .then((data) => {
        setLogs(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message || 'Falha ao carregar auditoria.');
        setLoading(false);
      });
  };

  useEffect(() => {
    if (isOpen) {
      fetchLogs();
    }
  }, [isOpen, initialTargetId, token]);

  if (!isOpen) return null;

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleString('pt-BR');
    } catch {
      return dateStr;
    }
  };

  const getActionBadge = (action: string) => {
    switch (action) {
      case 'TENANT_BLOCK':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
            Bloqueio de Comércio
          </span>
        );
      case 'TENANT_UNBLOCK':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
            Reativação de Comércio
          </span>
        );
      case 'USER_DEACTIVATE':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
            Desativação de Usuário
          </span>
        );
      case 'USER_ACTIVATE':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
            Reativação de Usuário
          </span>
        );
      case 'PASSWORD_RESET':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
            Redefinição de Senha
          </span>
        );
      case 'SUPPORT_DATA_ACCESS':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-800">
            Acesso de Suporte
          </span>
        );
      case 'TENANT_DELETE':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800">
            Exclusão de Comércio
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
            {action}
          </span>
        );
    }
  };

  const filteredLogs = logs.filter((log) => {
    if (actionFilter !== 'ALL' && log.action !== actionFilter) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      const matchActor = log.actorName.toLowerCase().includes(q);
      const matchTarget = (log.targetName || '').toLowerCase().includes(q) || log.targetId.toLowerCase().includes(q);
      const matchDetails = (log.details || '').toLowerCase().includes(q);
      const matchAction = log.action.toLowerCase().includes(q);
      return matchActor || matchTarget || matchDetails || matchAction;
    }
    return true;
  });

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn select-none">
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden transition-colors duration-200">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-300 dark:border-slate-800 bg-slate-200/50 dark:bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-600 dark:text-purple-400">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Histórico de Ações Administrativas (Auditoria DEV)</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800 font-mono">
                  {filteredLogs.length} eventos
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {storeNameFilter ? `Filtrado para: ${storeNameFilter}` : 'Registro cronológico e imutável de operações críticas'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchLogs}
              title="Recarregar logs"
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Barra de Filtros */}
        <div className="p-3 bg-slate-200/80 dark:bg-slate-950/60 border-b border-slate-300 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          {/* Busca por texto */}
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por ator, alvo ou detalhes..."
              className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-purple-500"
            />
          </div>

          {/* Filtro por tipo de operação */}
          <div className="flex items-center gap-1.5 flex-wrap text-xs">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-purple-500"
            >
              <option value="ALL">Todas as Ações</option>
              <option value="TENANT_BLOCK">Bloqueio de Comércio</option>
              <option value="TENANT_UNBLOCK">Reativação de Comércio</option>
              <option value="USER_DEACTIVATE">Desativação de Usuário</option>
              <option value="USER_ACTIVATE">Reativação de Usuário</option>
              <option value="PASSWORD_RESET">Redefinição de Senha</option>
              <option value="SUPPORT_DATA_ACCESS">Acesso de Suporte</option>
              <option value="TENANT_DELETE">Exclusão de Comércio</option>
            </select>
          </div>
        </div>

        {/* Tabela de Eventos de Auditoria */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-2.5 flex-1">
          {loading ? (
            <div className="py-16 text-center text-xs text-slate-500">
              Carregando registros de auditoria...
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-rose-100 dark:bg-rose-950/80 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-500 space-y-1">
              <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="font-semibold text-slate-700 dark:text-slate-300">
                Nenhum evento de auditoria encontrado com os filtros atuais.
              </p>
              <p className="text-[11px]">Todas as operações críticas executadas são arquivadas aqui.</p>
            </div>
          ) : (
            filteredLogs.map((log) => (
              <div
                key={log.id}
                className="p-3.5 rounded-xl bg-slate-200/70 dark:bg-slate-950/60 border border-slate-300 dark:border-slate-800 transition-colors space-y-2 text-xs"
              >
                {/* Linha Superior: Operação, Status e Timestamp */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {getActionBadge(log.action)}
                    <span
                      className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase ${
                        log.status === 'SUCCESS'
                          ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                          : 'bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                      }`}
                    >
                      {log.status === 'SUCCESS' ? 'Sucesso' : 'Falha'}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-slate-400" />
                    {formatDate(log.createdAt)}
                  </span>
                </div>

                {/* Linha Central: Ator e Alvo */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs py-1">
                  <div className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                    <span className="text-slate-500">Ator:</span>
                    <strong className="text-slate-900 dark:text-white font-semibold">
                      {log.actorName}
                    </strong>
                    <span className="text-[10px] text-purple-600 dark:text-purple-400 font-mono">
                      ({log.actorRole})
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="text-slate-500">Alvo:</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-300 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {log.targetType}
                    </span>
                    <strong className="text-slate-900 dark:text-white">
                      {log.targetName || log.targetId}
                    </strong>
                  </div>
                </div>

                {/* Detalhes da Ação */}
                {log.details && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 pt-1 border-t border-slate-300/80 dark:border-slate-800/80 leading-relaxed font-mono">
                    {log.details}
                  </p>
                )}
              </div>
            ))
          )}
        </div>

        {/* Rodapé */}
        <div className="p-4 border-t border-slate-300 dark:border-slate-800 bg-slate-200/50 dark:bg-slate-950/40 flex justify-between items-center text-[11px] text-slate-500">
          <span>Registros armazenados permanentemente para auditoria de segurança.</span>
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
