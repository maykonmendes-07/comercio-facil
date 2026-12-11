import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { API_URL } from '../lib/session';
import {
  BookOpen,
  UserPlus,
  Search,
  DollarSign,
  Users,
  AlertTriangle,
  Receipt,
  RefreshCw,
  Phone,
  CheckCircle2,
} from 'lucide-react';
import { formatBRL } from '../lib/calculations';
import { CreateCustomerModal } from './CreateCustomerModal';
import { PayDebtModal } from './PayDebtModal';
import { CustomerStatementModal } from './CustomerStatementModal';

interface CustomerItem {
  id: string;
  name: string;
  phone?: string | null;
  document?: string | null;
  creditLimit: number | string;
  currentDebt: number | string;
  createdAt: string;
  updatedAt: string;
}

interface ReceivablesManagerProps {
  token: string | null;
}

export const ReceivablesManager: React.FC<ReceivablesManagerProps> = ({ token }) => {
  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'IN_DEBT' | 'SETTLED'>('ALL');

  // Modais
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [payingCustomer, setPayingCustomer] = useState<CustomerItem | null>(null);
  const [statementCustomerId, setStatementCustomerId] = useState<string | null>(null);

  const fetchCustomers = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${API_URL}/receivables/customers`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Erro ao carregar clientes do fiado.');
      const data = await res.json();
      setCustomers(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  // Cálculos consolidados
  const totalDebtSum = useMemo(() => {
    return customers.reduce((acc, c) => acc + parseFloat(String(c.currentDebt || 0)), 0);
  }, [customers]);

  const customersInDebtCount = useMemo(() => {
    return customers.filter((c) => parseFloat(String(c.currentDebt || 0)) > 0).length;
  }, [customers]);

  // Filtros
  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      const debt = parseFloat(String(c.currentDebt || 0));
      if (statusFilter === 'IN_DEBT' && debt <= 0) return false;
      if (statusFilter === 'SETTLED' && debt > 0) return false;

      if (!searchTerm.trim()) return true;
      const term = searchTerm.toLowerCase();
      return (
        c.name.toLowerCase().includes(term) ||
        (c.phone && c.phone.toLowerCase().includes(term)) ||
        (c.document && c.document.toLowerCase().includes(term))
      );
    });
  }, [customers, statusFilter, searchTerm]);

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* KPIs Rápidos do Fiado */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Total Fiado a Receber */}
        <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl p-4 flex items-center space-x-3.5 shadow-sm transition-colors">
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400">
            <DollarSign className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
              Total Fiado a Receber
            </p>
            <p className="text-xl font-black text-amber-600 dark:text-amber-400 font-mono tracking-tight">
              {formatBRL(totalDebtSum)}
            </p>
            <p className="text-[10px] text-slate-500 font-medium">
              Em haver de clientes na loja
            </p>
          </div>
        </div>

        {/* Clientes em Débito */}
        <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl p-4 flex items-center space-x-3.5 shadow-sm transition-colors">
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
              Clientes em Débito
            </p>
            <p className="text-xl font-black text-rose-600 dark:text-rose-400 font-mono tracking-tight">
              {customersInDebtCount}
            </p>
            <p className="text-[10px] text-slate-500 font-medium">
              Com saldo devedor ativo
            </p>
          </div>
        </div>

        {/* Total de Clientes Cadastrados */}
        <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl p-4 flex items-center space-x-3.5 shadow-sm transition-colors">
          <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-400/30 text-sky-600 dark:text-sky-400">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
              Clientes no Caderno
            </p>
            <p className="text-xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
              {customers.length}
            </p>
            <p className="text-[10px] text-slate-500 font-medium">
              Clientes aptos para compras a prazo
            </p>
          </div>
        </div>
      </div>

      {/* Barra de Ações: Busca, Filtros e Novo Cliente */}
      <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-sm transition-colors">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por cliente, telefone ou documento..."
              className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Filtros de Status */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-300 dark:border-slate-800 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                statusFilter === 'ALL'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Todos ({customers.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('IN_DEBT')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                statusFilter === 'IN_DEBT'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Em Débito ({customersInDebtCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('SETTLED')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                statusFilter === 'SETTLED'
                  ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Em Dia ({customers.length - customersInDebtCount})
            </button>
          </div>

          <button
            type="button"
            onClick={fetchCustomers}
            disabled={loading}
            title="Atualizar lista de fiados"
            className="touch-btn min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-bold flex items-center gap-1 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="touch-btn min-h-[38px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
          >
            <UserPlus className="w-4 h-4" />
            <span>+ Novo Cliente Fiado</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 rounded-xl flex items-center gap-2 text-rose-700 dark:text-rose-300 text-xs font-semibold">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Lista de Clientes */}
      <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm transition-colors">
        <div className="p-3.5 border-b border-slate-300 dark:border-slate-800 flex items-center justify-between">
          <h4 className="text-xs font-black text-slate-900 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
            <BookOpen className="w-4 h-4 text-amber-500" />
            <span>Clientes do Caderno Digital ({filteredCustomers.length})</span>
          </h4>
          <span className="text-[11px] text-slate-500 font-medium">
            Acúmulo automático nas compras a prazo &bull; Abatimento imediato em pagamentos
          </span>
        </div>

        {loading && (
          <div className="py-12 text-center text-xs font-semibold text-slate-500">
            Carregando clientes do caderno...
          </div>
        )}

        {!loading && filteredCustomers.length === 0 && (
          <div className="py-12 text-center text-xs text-slate-500 space-y-2">
            <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="font-bold">Nenhum cliente encontrado com os filtros atuais.</p>
            <p className="text-[11px]">Clique em "+ Novo Cliente Fiado" para cadastrar.</p>
          </div>
        )}

        {!loading && filteredCustomers.length > 0 && (
          <div className="divide-y divide-slate-300 dark:divide-slate-800">
            {filteredCustomers.map((cust) => {
              const debt = parseFloat(String(cust.currentDebt || 0));
              const limit = parseFloat(String(cust.creditLimit || 0));
              const hasDebt = debt > 0;

              return (
                <div
                  key={cust.id}
                  className="p-3.5 sm:p-4 hover:bg-slate-100 dark:hover:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center font-black text-sm border shadow-sm ${
                        hasDebt
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400'
                          : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {cust.name.slice(0, 2).toUpperCase()}
                    </div>

                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-black text-slate-900 dark:text-white">
                          {cust.name}
                        </span>
                        {hasDebt ? (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60">
                            Em Débito: {formatBRL(debt)}
                          </span>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            <span>Em Dia</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1 flex-wrap">
                        {cust.phone ? (
                          <span className="flex items-center gap-1">
                            <Phone className="w-3 h-3 text-slate-400" />
                            <span>{cust.phone}</span>
                          </span>
                        ) : (
                          <span className="italic text-[11px]">Sem telefone</span>
                        )}

                        {cust.document && (
                          <span>Doc: {cust.document}</span>
                        )}

                        {limit > 0 && (
                          <span className="font-mono text-[11px]">
                            Limite: {formatBRL(limit)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Ações do Cliente */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStatementCustomerId(cust.id)}
                      className="touch-btn min-h-[34px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                      title="Ver histórico detalhado do que o cliente comprou e pagou"
                    >
                      <Receipt className="w-3.5 h-3.5 text-amber-500" />
                      <span>Extrato / Compras</span>
                    </button>

                    {hasDebt && (
                      <button
                        type="button"
                        onClick={() => setPayingCustomer(cust)}
                        className="touch-btn min-h-[34px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md shadow-emerald-600/20 active:scale-95 transition-all"
                        title="Receber pagamento total ou parcial do fiado"
                      >
                        <DollarSign className="w-3.5 h-3.5" />
                        <span>Receber Pagamento</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modais Integrados */}
      <CreateCustomerModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        token={token}
        onCustomerCreated={() => {
          fetchCustomers();
        }}
      />

      <PayDebtModal
        isOpen={Boolean(payingCustomer)}
        onClose={() => setPayingCustomer(null)}
        token={token}
        customer={payingCustomer}
        onPaymentSuccess={() => {
          fetchCustomers();
        }}
      />

      <CustomerStatementModal
        isOpen={Boolean(statementCustomerId)}
        onClose={() => setStatementCustomerId(null)}
        token={token}
        customerId={statementCustomerId}
        onPayClick={(customer) => {
          setPayingCustomer(customer);
        }}
      />
    </div>
  );
};
