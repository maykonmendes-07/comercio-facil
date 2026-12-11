import React, { useState, useEffect, useCallback } from 'react';
import {
  DollarSign,
  TrendingUp,
  Receipt,
  Users,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  BarChart3,
  Boxes,
} from 'lucide-react';
import { API_URL } from '../lib/session';
import { formatBRL } from '../lib/calculations';
import { useRealtimeSync } from '../lib/realtime';

export interface MetricsBarProps {
  token?: string;
}

interface MetricsData {
  todayRevenue: string;
  monthRevenue: string;
  averageTicket: string;
  totalReceivables: string;
  topSellingProducts: {
    productId: string;
    name: string;
    unit: string;
    totalQuantity: string;
    totalRevenue: string;
  }[];
  lowStockAlerts: {
    id: string;
    name: string;
    unit: string;
    currentStock: string;
    minStock: string;
    isOutOfStock: boolean;
  }[];
}

const INITIAL_METRICS: MetricsData = {
  todayRevenue: '0.00',
  monthRevenue: '0.00',
  averageTicket: '0.00',
  totalReceivables: '0.00',
  topSellingProducts: [],
  lowStockAlerts: [],
};

export const MetricsBar: React.FC<MetricsBarProps> = ({ token }) => {
  const [showDetails, setShowDetails] = useState(false);
  const [metrics, setMetrics] = useState<MetricsData>(INITIAL_METRICS);

  const loadMetrics = useCallback(() => {
    if (!token) return;
    fetch(`${API_URL}/dashboard/summary`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        setMetrics({
          todayRevenue: data.today?.revenue || '0.00',
          monthRevenue: data.month?.revenue || '0.00',
          averageTicket: data.today?.averageTicket || '0.00',
          totalReceivables: data.receivables?.totalPending || '0.00',
          topSellingProducts: Array.isArray(data.topSellingProducts) ? data.topSellingProducts : [],
          lowStockAlerts: Array.isArray(data.lowStockAlerts) ? data.lowStockAlerts : [],
        });
      })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  // Sincronização em tempo real (atualiza os cards a cada nova venda, cancelamento ou alteração de produtos)
  useRealtimeSync(token, {
    onSaleCreated: () => loadMetrics(),
    onSaleCancelled: () => loadMetrics(),
    onStockUpdated: () => loadMetrics(),
    onProductCreated: () => loadMetrics(),
    onProductUpdated: () => loadMetrics(),
    onProductDeleted: () => loadMetrics(),
    onPaymentCreated: () => loadMetrics(),
    onReconnect: () => loadMetrics(),
  });

  return (
    <div className="space-y-2.5 select-none">
      {/* Grade Principal dos 4 Indicadores Rápidos */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {/* Card Vendas Hoje */}
        <div className="glass-card rounded-2xl p-3.5 flex items-center space-x-3.5 shadow-md border border-slate-200 dark:border-slate-700/40 hover:border-emerald-400/50 transition-all">
          <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-emerald-500 dark:text-emerald-400 shadow-sm">
            <DollarSign className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-300 uppercase tracking-wider">Vendas Hoje</p>
            <p className="text-lg font-black text-emerald-600 dark:text-emerald-400 font-mono tracking-tight">
              {formatBRL(metrics.todayRevenue)}
            </p>
          </div>
        </div>

        {/* Card Faturamento Mês */}
        <div className="glass-card rounded-2xl p-3.5 flex items-center space-x-3.5 shadow-md border border-slate-200 dark:border-slate-700/40 hover:border-sky-400/40 transition-all">
          <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-400/30 text-sky-500 dark:text-sky-400 shadow-sm">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-300 uppercase tracking-wider">Faturamento Mês</p>
            <p className="text-lg font-black text-slate-900 dark:text-white font-mono tracking-tight">
              {formatBRL(metrics.monthRevenue)}
            </p>
          </div>
        </div>

        {/* Card Ticket Médio */}
        <div className="glass-card rounded-2xl p-3.5 flex items-center space-x-3.5 shadow-md border border-slate-200 dark:border-slate-700/40 hover:border-sky-400/40 transition-all">
          <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-400/30 text-sky-500 dark:text-sky-300 shadow-sm">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-300 uppercase tracking-wider">Ticket Médio</p>
            <p className="text-lg font-black text-sky-600 dark:text-sky-300 font-mono tracking-tight">
              {formatBRL(metrics.averageTicket)}
            </p>
          </div>
        </div>

        {/* Card Total em Fiado */}
        <div className="glass-card rounded-2xl p-3.5 flex items-center space-x-3.5 shadow-md border border-slate-200 dark:border-slate-700/40 hover:border-amber-400/40 transition-all">
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-amber-500 dark:text-amber-400 shadow-sm">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-300 uppercase tracking-wider">Total em Fiado</p>
            <p className="text-lg font-black text-amber-600 dark:text-amber-400 font-mono tracking-tight">
              {formatBRL(metrics.totalReceivables)}
            </p>
          </div>
        </div>
      </div>

      {/* Botão de Alternância de Detalhes Gerenciais */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setShowDetails(!showDetails)}
          className="touch-btn min-h-[36px] px-3.5 py-1 rounded-xl btn-charcoal text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-sky-600 dark:hover:text-white flex items-center gap-1.5 transition-all shadow-sm"
        >
          <BarChart3 className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />
          <span>{showDetails ? 'Ocultar Detalhes Gerenciais' : 'Ver Curva de Vendas & Alertas de Estoque'}</span>
          {showDetails ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
        </button>
      </div>

      {/* Painel Expansível de Detalhes Gerenciais */}
      {showDetails && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 animate-fadeIn">
          {/* Top 5 Produtos Mais Vendidos */}
          <div className="glass-card rounded-2xl p-4 shadow-lg border border-slate-200 dark:border-slate-700/40">
            <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-slate-200 dark:border-slate-700/60">
              <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                <Boxes className="w-4 h-4 text-sky-500 dark:text-sky-400" />
                <span>Curva de Saída (Top 5 no Mês)</span>
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">Volume Faturado</span>
            </div>

            {metrics.topSellingProducts.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 dark:text-slate-500 font-mono">
                Nenhuma venda registrada neste mês.
              </div>
            ) : (
              <div className="space-y-1.5">
                {metrics.topSellingProducts.map((prod, idx) => (
                  <div
                    key={prod.productId || prod.name}
                    className="flex items-center justify-between text-xs bg-slate-50 dark:bg-[#070d19]/80 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700/50"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-4 h-4 rounded-full bg-slate-200 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-300 flex items-center justify-center font-mono">
                        {idx + 1}
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-white">{prod.name}</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">({prod.totalQuantity} {prod.unit?.toLowerCase()})</span>
                    </div>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{formatBRL(prod.totalRevenue)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Alertas de Ruptura e Estoque Crítico */}
          <div className="glass-card rounded-2xl p-4 shadow-lg border border-slate-200 dark:border-slate-700/40">
            <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-slate-200 dark:border-slate-700/60">
              <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                <span>Alertas de Estoque Mínimo</span>
              </span>
              <span className="text-[10px] text-rose-600 dark:text-rose-400 font-bold font-mono">Atenção Compras</span>
            </div>

            {metrics.lowStockAlerts.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 dark:text-slate-500 font-mono">
                Nenhum produto com estoque crítico ou esgotado.
              </div>
            ) : (
              <div className="space-y-1.5">
                {metrics.lowStockAlerts.map((item) => (
                  <div
                    key={item.id || item.name}
                    className="flex items-center justify-between text-xs bg-slate-50 dark:bg-[#070d19]/80 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700/50"
                  >
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-white">{item.name}</span>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                        Atual: <span className="text-rose-600 dark:text-rose-400 font-bold">{item.currentStock} {item.unit?.toLowerCase()}</span> / Mín: {item.minStock} {item.unit?.toLowerCase()}
                      </div>
                    </div>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                        item.isOutOfStock
                          ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                          : 'bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                      }`}
                    >
                      {item.isOutOfStock ? 'Esgotado' : 'Estoque Baixo'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
