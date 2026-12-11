import React, { useState, useEffect, useMemo } from 'react';
import { API_URL } from '../lib/session';
import {
  Store,
  DollarSign,
  TrendingUp,
  Users,
  Package,
  Receipt,
  PlusCircle,
  Search,
  Power,
  Trash2,
  Edit,
  ShoppingCart,
  UserCheck,
  CheckCircle2,
  AlertTriangle,
  LifeBuoy,
  ShieldAlert,
  UserCog,
} from 'lucide-react';
import { CreateTenantModal } from './CreateTenantModal';
import { EditTenantModal } from './EditTenantModal';
import { EditManagerModal } from './EditManagerModal';
import { ManageTenantProductsModal } from './ManageTenantProductsModal';
import { ManageTenantCashiersModal } from './ManageTenantCashiersModal';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { ConfirmActionModal } from './ConfirmActionModal';
import { SupportInfoModal } from './SupportInfoModal';
import { TenantMembersModal } from './TenantMembersModal';
import { AuditLogsModal } from './AuditLogsModal';
import { useRealtimeSync } from '../lib/realtime';

interface TenantOverview {
  id: string;
  name: string;
  tradeName: string;
  slug: string;
  document?: string;
  isActive: boolean;
  status?: string;
  createdAt: string | Date;
  manager: {
    id: string;
    name: string;
    email: string;
    isActive: boolean;
  } | null;
  cashiersCount: number;
  productsCount: number;
  salesCount: number;
  revenueToday: string;
  revenueMonth: string;
  pendingDebt: string;
}

interface DevDashboardProps {
  token?: string;
}

export const DevDashboard: React.FC<DevDashboardProps> = ({ token }) => {
  const [tenants, setTenants] = useState<TenantOverview[]>([
    {
      id: 'de809b51-efab-460e-bd3f-fe0a5c9cd355',
      name: 'Hortifruti & Mercearia São José',
      tradeName: 'Hortifruti São José',
      slug: 'hortifruti-sao-jose',
      document: '12.345.678/0001-90',
      isActive: true,
      status: 'ACTIVE',
      createdAt: new Date(),
      manager: {
        id: 'mgr-1',
        name: 'Seu José (Gerenciador)',
        email: 'dono@comerciofacil.com',
        isActive: true,
      },
      cashiersCount: 1,
      productsCount: 1,
      salesCount: 1,
      revenueToday: '18.78',
      revenueMonth: '18.78',
      pendingDebt: '50.00',
    },
    {
      id: 'f91823ab-3321-44aa-9901-abce11223344',
      name: 'Padaria & Confeitaria Estrela do Bairro LTDA',
      tradeName: 'Padaria Estrela do Bairro',
      slug: 'padaria-estrela',
      document: '98.765.432/0001-10',
      isActive: true,
      status: 'ACTIVE',
      createdAt: new Date(),
      manager: {
        id: 'mgr-2',
        name: 'Maria Padaria (Gerenciadora)',
        email: 'maria@padariaestrela.com',
        isActive: true,
      },
      cashiersCount: 0,
      productsCount: 0,
      salesCount: 0,
      revenueToday: '0,00',
      revenueMonth: '0,00',
      pendingDebt: '0.00',
    },
    {
      id: 'cc991122-8877-4411-bba0-887766554433',
      name: 'Açougue e Boutique de Carnes Boi Gordo LTDA',
      tradeName: 'Açougue Boi Gordo',
      slug: 'acougue-boi-gordo',
      document: '45.123.789/0001-55',
      isActive: true,
      status: 'ACTIVE',
      createdAt: new Date(),
      manager: {
        id: 'mgr-3',
        name: 'Marcos Carneiro (Gerenciador)',
        email: 'marcos@boigordo.com',
        isActive: true,
      },
      cashiersCount: 0,
      productsCount: 0,
      salesCount: 0,
      revenueToday: '0,00',
      revenueMonth: '0,00',
      pendingDebt: '0.00',
    },
  ]);

  const [kpis, setKpis] = useState({
    totalTenants: 3,
    activeTenants: 3,
    suspendedTenants: 0,
    deactivatedTenants: 0,
    inactiveTenants: 0,
    revenueToday: '18,78',
    revenueMonth: '18,78',
    totalSalesMonthCount: 1,
    totalUsers: 4,
    devsCount: 1,
    managersCount: 3,
    cashiersCount: 1,
    totalProducts: 1,
    totalPendingDebt: '50.00',
  });

  // Cálculo reativo e instantâneo dos indicadores para refletir edições imediatamente
  const displayKpis = useMemo(() => {
    const totalTenants = tenants.length;
    const activeTenants = tenants.filter((t) => t.isActive).length;
    const suspendedTenants = tenants.filter(
      (t) => t.status === 'SUSPENDED' || (!t.isActive && t.status !== 'DEACTIVATED'),
    ).length;
    const deactivatedTenants = tenants.filter((t) => t.status === 'DEACTIVATED').length;
    const inactiveTenants = totalTenants - activeTenants;

    // Contagem de usuários sincronizada e exata com cada alteração de gerente e caixa
    const devsCount = kpis.devsCount || 1;
    const managersCount = tenants.filter((t) => t.manager && t.manager.isActive).length;
    const cashiersCount = tenants.reduce((acc, t) => acc + (t.cashiersCount || 0), 0);
    const totalUsers = devsCount + managersCount + cashiersCount;

    // Catálogo total de produtos sincronizado com cada edição
    const computedProducts = tenants.reduce((acc, t) => acc + (t.productsCount || 0), 0);
    const totalProducts = tenants.length > 0 ? computedProducts : (kpis.totalProducts || 0);

    // Contagem de vendas
    const computedSales = tenants.reduce((acc, t) => acc + (t.salesCount || 0), 0);
    const totalSalesMonthCount = tenants.length > 0 ? computedSales : (kpis.totalSalesMonthCount || 0);

    // Faturamento consolidado
    const computedRevToday = tenants.reduce((acc, t) => {
      const v = parseFloat(String(t.revenueToday || '0').replace(/\./g, '').replace(',', '.'));
      return acc + (isNaN(v) ? 0 : v);
    }, 0);
    const revenueToday =
      computedRevToday > 0
        ? computedRevToday.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : kpis.revenueToday;

    const computedRevMonth = tenants.reduce((acc, t) => {
      const v = parseFloat(String(t.revenueMonth || '0').replace(/\./g, '').replace(',', '.'));
      return acc + (isNaN(v) ? 0 : v);
    }, 0);
    const revenueMonth =
      computedRevMonth > 0
        ? computedRevMonth.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : kpis.revenueMonth;

    const computedDebt = tenants.reduce((acc, t) => {
      const v = parseFloat(String(t.pendingDebt || '0').replace(/\./g, '').replace(',', '.'));
      return acc + (isNaN(v) ? 0 : v);
    }, 0);
    const totalPendingDebt =
      computedDebt > 0
        ? computedDebt.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : kpis.totalPendingDebt;

    return {
      totalTenants,
      activeTenants,
      suspendedTenants,
      deactivatedTenants,
      inactiveTenants,
      revenueToday,
      revenueMonth,
      totalSalesMonthCount,
      totalUsers,
      devsCount,
      managersCount,
      cashiersCount,
      totalProducts,
      totalPendingDebt,
    };
  }, [tenants, kpis]);

  // Filtros persistidos na sessão do navegador (mantidos ao recarregar a página)
  const [searchTerm, setSearchTerm] = useState(
    () => sessionStorage.getItem('cf_dev_search') || '',
  );
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED' | 'INACTIVE'>(() => {
    const saved = sessionStorage.getItem('cf_dev_status');
    return saved === 'ACTIVE' || saved === 'SUSPENDED' || saved === 'INACTIVE' ? saved : 'ALL';
  });

  useEffect(() => {
    sessionStorage.setItem('cf_dev_search', searchTerm);
    sessionStorage.setItem('cf_dev_status', statusFilter);
  }, [searchTerm, statusFilter]);

  // Modais de Controle do DEV
  const [isCreateTenantOpen, setIsCreateTenantOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState<TenantOverview | null>(null);
  const [managingProductsTenant, setManagingProductsTenant] = useState<TenantOverview | null>(null);
  const [managingCashiersTenant, setManagingCashiersTenant] = useState<TenantOverview | null>(null);
  const [editingManagerTenant, setEditingManagerTenant] = useState<TenantOverview | null>(null);

  // Novos Modais da Etapa PROMPT 04
  const [supportModalTenant, setSupportModalTenant] = useState<TenantOverview | null>(null);
  const [membersModalTenant, setMembersModalTenant] = useState<TenantOverview | null>(null);
  const [isAuditLogsOpen, setIsAuditLogsOpen] = useState(false);
  const [auditStoreFilter, setAuditStoreFilter] = useState<{ id: string; name: string } | null>(null);

  // Confirmação Crítica para Bloqueio / Reativação
  const [tenantToToggleStatus, setTenantToToggleStatus] = useState<TenantOverview | null>(null);
  const [isTogglingStatus, setIsTogglingStatus] = useState(false);

  // Confirmação de Exclusão
  const [tenantToDelete, setTenantToDelete] = useState<{ id: string; name: string } | null>(null);
  const [isDeletingTenant, setIsDeletingTenant] = useState(false);

  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const loadData = () => {
    if (token) {
      fetch(`${API_URL}/dashboard/dev-overview`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data) {
            if (data.tenants) setTenants(data.tenants);
            if (data.kpis) setKpis(data.kpis);
          }
        })
        .catch(() => {});
    }
  };

  useEffect(() => {
    loadData();
  }, [token]);

  // Sincronização em tempo real (PROMPT 08)
  useRealtimeSync(token, {
    onTenantSuspended: () => loadData(),
    onTenantReactivated: () => loadData(),
    onTenantCreated: () => loadData(),
    onTenantUpdated: () => loadData(),
    onTenantDeleted: () => loadData(),
    onUserCreated: () => loadData(),
    onUserDeactivated: () => loadData(),
    onUserDeleted: () => loadData(),
    onSaleCreated: () => loadData(),
    onSaleCancelled: () => loadData(),
    onPaymentCreated: () => loadData(),
    onStockUpdated: () => loadData(),
    onProductCreated: () => loadData(),
    onProductUpdated: () => loadData(),
    onProductDeleted: () => loadData(),
    onCashOpened: () => loadData(),
    onCashClosed: () => loadData(),
    onReconnect: () => loadData(),
  });

  // Execução de Bloqueio ou Reativação com Auditoria
  const handleConfirmToggleStoreStatus = async () => {
    if (!tenantToToggleStatus) return;
    setIsTogglingStatus(true);

    try {
      if (token) {
        const res = await fetch(`${API_URL}/tenants/${tenantToToggleStatus.id}/toggle-status`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Falha ao alterar status no servidor.');
      }

      const nextIsActive = !tenantToToggleStatus.isActive;
      const nextStatus = nextIsActive ? 'ACTIVE' : 'SUSPENDED';

      setTenants((prev) =>
        prev.map((t) =>
          t.id === tenantToToggleStatus.id ? { ...t, isActive: nextIsActive, status: nextStatus } : t,
        ),
      );

      setFeedbackMessage(
        `Estabelecimento "${tenantToToggleStatus.name}" ${
          nextIsActive ? 'reativado' : 'suspenso/bloqueado'
        } com sucesso! Operação registrada na auditoria.`,
      );
      setTimeout(() => setFeedbackMessage(null), 4000);
      setTenantToToggleStatus(null);
      loadData();
    } catch {
      setFeedbackMessage('Erro ao alterar status do estabelecimento no banco de dados.');
      setTimeout(() => setFeedbackMessage(null), 4000);
    } finally {
      setIsTogglingStatus(false);
    }
  };

  const handleDeleteTenant = (tenantId: string, name: string) => {
    setTenantToDelete({ id: tenantId, name });
  };

  const handleConfirmDeleteTenant = async () => {
    if (!tenantToDelete) return;
    setIsDeletingTenant(true);

    try {
      if (token) {
        const res = await fetch(`${API_URL}/tenants/${tenantToDelete.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Erro ao excluir comércio no banco de dados.');
      }
      setTenants((prev) => prev.filter((t) => t.id !== tenantToDelete.id));
      setFeedbackMessage(`Comércio "${tenantToDelete.name}" e seus registros excluídos com sucesso no banco de dados.`);
      setTimeout(() => setFeedbackMessage(null), 4000);
      setTenantToDelete(null);
      loadData();
    } catch {
      setFeedbackMessage('Erro ao excluir comércio no banco de dados.');
      setTimeout(() => setFeedbackMessage(null), 4000);
    } finally {
      setIsDeletingTenant(false);
    }
  };

  const handleTenantCreated = (newTenant: any) => {
    setTenants((prev) => [newTenant, ...prev]);
    loadData();
  };

  const handleTenantUpdated = (updated: any) => {
    setTenants((prev) =>
      prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)),
    );
    loadData();
  };

  const handleManagerUpdated = (tenantId: string, updatedManager: any) => {
    setTenants((prev) =>
      prev.map((t) =>
        t.id === tenantId ? { ...t, manager: { ...t.manager, ...updatedManager } } : t,
      ),
    );
    loadData();
  };

  const handleManagerDeleted = (tenantId: string) => {
    setTenants((prev) =>
      prev.map((t) => (t.id === tenantId ? { ...t, manager: null } : t)),
    );
    loadData();
  };

  const handleTenantProductsUpdated = (tenantId: string, newCount?: number) => {
    if (typeof newCount === 'number') {
      setTenants((prev) =>
        prev.map((t) => (t.id === tenantId ? { ...t, productsCount: newCount } : t)),
      );
    }
    loadData();
  };

  const handleTenantCashiersUpdated = (tenantId: string, newCount?: number) => {
    if (typeof newCount === 'number') {
      setTenants((prev) =>
        prev.map((t) => (t.id === tenantId ? { ...t, cashiersCount: newCount } : t)),
      );
    }
    loadData();
  };

  // Filtragem dos estabelecimentos
  const filteredTenants = tenants.filter((t) => {
    const matchesSearch =
      t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.slug.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.tradeName && t.tradeName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (t.manager && t.manager.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (t.document && t.document.includes(searchTerm));

    if (!matchesSearch) return false;

    if (statusFilter === 'ACTIVE') return t.isActive;
    if (statusFilter === 'SUSPENDED') {
      return t.status === 'SUSPENDED' || (!t.isActive && t.status !== 'DEACTIVATED');
    }
    if (statusFilter === 'INACTIVE') return !t.isActive;
    return true;
  });

  return (
    <div className="space-y-5 animate-fadeIn select-none">
      {/* Mensagem de Feedback Flutuante */}
      {feedbackMessage && (
        <div className="p-3.5 rounded-xl bg-purple-100 dark:bg-purple-950/80 border border-purple-300 dark:border-purple-800 text-purple-800 dark:text-purple-300 text-xs font-bold flex items-center justify-between shadow-md">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <span>{feedbackMessage}</span>
          </div>
          <button type="button" onClick={() => setFeedbackMessage(null)} className="text-xs">
            Fechar
          </button>
        </div>
      )}

      {/* PAINEL MACRO: INDICADORES GLOBAIS DE TODOS OS COMÉRCIOS */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Total Comércios */}
        <div className="glass-card rounded-2xl p-4 shadow-lg border border-slate-200 dark:border-slate-700/40 hover:border-sky-400/40 transition-all">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Comércios
            </span>
            <div className="p-1.5 rounded-lg bg-sky-500/10 border border-sky-400/20 text-sky-600 dark:text-sky-400">
              <Store className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="text-xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
            {displayKpis.totalTenants}
          </p>
          <p className="text-[10px] text-sky-700 dark:text-sky-300 font-semibold mt-0.5">
            {displayKpis.activeTenants} Ativos &bull; {displayKpis.suspendedTenants || 0} Suspensos
          </p>
        </div>

        {/* Faturamento Mês Global */}
        <div className="glass-card rounded-2xl p-4 shadow-lg border border-slate-200 dark:border-slate-700/40 hover:border-sky-400/40 transition-all">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Faturamento Mês
            </span>
            <div className="p-1.5 rounded-lg bg-sky-500/10 border border-sky-400/20 text-sky-600 dark:text-sky-400">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="text-xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
            R$ {displayKpis.revenueMonth}
          </p>
          <p className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5 font-medium">
            Hoje: <span className="font-bold text-sky-700 dark:text-sky-300">R$ {displayKpis.revenueToday}</span>
          </p>
        </div>

        {/* Total de Vendas */}
        <div className="glass-card rounded-2xl p-4 shadow-lg border border-slate-200 dark:border-slate-700/40 hover:border-sky-400/40 transition-all">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Total Vendas
            </span>
            <div className="p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-400/20 text-emerald-600 dark:text-emerald-400">
              <Receipt className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono tracking-tight">
            {displayKpis.totalSalesMonthCount}
          </p>
          <p className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5 font-mono font-medium">Pedidos no Mês</p>
        </div>

        {/* Total Usuários */}
        <div className="glass-card rounded-2xl p-4 shadow-lg border border-slate-200 dark:border-slate-700/40 hover:border-sky-400/40 transition-all">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Total Usuários
            </span>
            <div className="p-1.5 rounded-lg bg-sky-500/10 border border-sky-400/20 text-sky-600 dark:text-sky-400">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="text-xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
            {displayKpis.totalUsers}
          </p>
          <p className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5 font-medium">
            {displayKpis.devsCount ? `${displayKpis.devsCount} Dev • ` : ''}{displayKpis.managersCount} Gerentes &bull; {displayKpis.cashiersCount} Caixas
          </p>
        </div>

        {/* Catálogo Geral */}
        <div className="glass-card rounded-2xl p-4 shadow-lg border border-slate-200 dark:border-slate-700/40 hover:border-sky-400/40 transition-all">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Produtos Totais
            </span>
            <div className="p-1.5 rounded-lg bg-slate-500/10 border border-slate-300 dark:border-slate-400/20 text-slate-600 dark:text-slate-300">
              <Package className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="text-xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
            {displayKpis.totalProducts}
          </p>
          <p className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5 font-medium">Em todas as lojas</p>
        </div>

        {/* Fiado Geral a Receber */}
        <div className="glass-card rounded-2xl p-4 shadow-lg border border-slate-200 dark:border-slate-700/40 hover:border-sky-400/40 transition-all">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Total Fiado Geral
            </span>
            <div className="p-1.5 rounded-lg bg-amber-500/10 border border-amber-400/20 text-amber-600 dark:text-amber-400">
              <DollarSign className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="text-xl font-black text-amber-600 dark:text-amber-400 font-mono tracking-tight">
            R$ {displayKpis.totalPendingDebt}
          </p>
          <p className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5 font-medium">A receber na plataforma</p>
        </div>
      </div>

      {/* BARRA DE AÇÕES DO DEV: CRIAR NOVO COMÉRCIO, AUDITORIA, BUSCA E FILTROS */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl glass-panel shadow-lg border border-slate-200 dark:border-slate-700/40">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por loja, slug, documento ou gerente..."
              className="w-full bg-slate-100 dark:bg-[#070d19]/90 border border-slate-300 dark:border-slate-700/60 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-sky-500 transition-colors"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Filtro de Estado da Conta */}
          <div className="flex items-center bg-slate-100 dark:bg-[#070d19]/90 p-1 rounded-xl border border-slate-300 dark:border-slate-700/60 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                statusFilter === 'ALL'
                  ? 'btn-steel'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold'
              }`}
            >
              Todos ({tenants.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('ACTIVE')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                statusFilter === 'ACTIVE'
                  ? 'bg-sky-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold'
              }`}
            >
              Ativos
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('SUSPENDED')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                statusFilter === 'SUSPENDED'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold'
              }`}
            >
              Suspensos
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('INACTIVE')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                statusFilter === 'INACTIVE'
                  ? 'bg-rose-500 text-white font-bold shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold'
              }`}
            >
              Inativos
            </button>
          </div>

          {/* Botão em Destaque: Novo Comércio & Gerenciador */}
          <button
            type="button"
            onClick={() => setIsCreateTenantOpen(true)}
            className="touch-btn min-h-[40px] px-4 rounded-xl btn-steel text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-sky-500/20 active:scale-95 transition-all"
          >
            <PlusCircle className="w-4 h-4" />
            <span>+ Novo Comércio & Gerenciador</span>
          </button>
        </div>
      </div>

      {/* LISTA GERAL DE COMÉRCIOS CADASTRADOS NA PLATAFORMA */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-black text-slate-900 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
            <Store className="w-4 h-4 text-sky-500 dark:text-sky-400" />
            <span>Estabelecimentos Gerenciados ({filteredTenants.length})</span>
          </h3>
          <span className="text-[11px] text-slate-600 dark:text-slate-400 font-medium">
            Painel DEV Global &bull; Controle administrativo, bloqueio e auditoria de suporte
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {filteredTenants.map((t) => {
            const isSuspended = t.status === 'SUSPENDED' || (!t.isActive && t.status !== 'DEACTIVATED');

            return (
              <div
                key={t.id}
                className={`glass-card rounded-2xl p-4 sm:p-5 border transition-all ${
                  t.isActive
                    ? 'border-slate-200 dark:border-slate-700/40 hover:border-sky-400/40 shadow-lg'
                    : isSuspended
                    ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800/60'
                    : 'bg-rose-50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800/60'
                }`}
              >
                {/* Banner Destacado se a Conta Estiver Suspensa */}
                {isSuspended && (
                  <div className="mb-3.5 p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>
                        <strong>CONTA SUSPENSA:</strong> O acesso operacional dos operadores e caixas está bloqueado.
                      </span>
                    </div>
                    <span className="text-[10px] font-mono font-bold bg-amber-500/20 px-2 py-0.5 rounded text-amber-800 dark:text-amber-300">
                      VENDAS E DADOS PRESERVADOS
                    </span>
                  </div>
                )}

                {/* Topo do Card do Comércio */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-700/60">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-sm shadow-md ${
                        t.isActive
                          ? 'bg-gradient-to-br from-sky-400/20 to-blue-600/30 text-sky-700 dark:text-sky-300 border border-sky-400/40'
                          : isSuspended
                          ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40'
                          : 'bg-rose-500/20 text-rose-800 dark:text-rose-300 border border-rose-500/40'
                      }`}
                    >
                      CF
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-black text-slate-900 dark:text-white">{t.name}</h4>
                        {/* Badges Claros de Estado da Conta */}
                        {t.isActive ? (
                          <span className="text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            <span>Ativo</span>
                          </span>
                        ) : isSuspended ? (
                          <span className="text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                            <span>Suspenso</span>
                          </span>
                        ) : (
                          <span className="text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-700/60">
                            Desativado
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 font-mono mt-0.5 font-medium">
                        Slug: <span className="text-sky-700 dark:text-sky-300 font-bold">{t.slug}</span>
                        {t.document && <> &bull; Doc: {t.document}</>}
                      </p>
                    </div>
                  </div>

                  {/* Métricas Financeiras e Operacionais da Loja */}
                  <div className="flex items-center flex-wrap gap-4 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-wider font-semibold block">Faturamento Mês</span>
                      <span className="font-black text-slate-900 dark:text-white font-mono">R$ {t.revenueMonth}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-wider font-semibold block">Vendas Hoje</span>
                      <span className="font-black text-emerald-600 dark:text-emerald-400 font-mono">R$ {t.revenueToday}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-wider font-semibold block">Total Fiado</span>
                      <span className="font-black text-amber-600 dark:text-amber-400 font-mono">R$ {t.pendingDebt}</span>
                    </div>
                  </div>
                </div>

                {/* Corpo: Dados do Gerenciador e Estatísticas da Loja */}
                <div className="py-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {/* Usuário Gerenciador Responsável */}
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#070d19]/80 border border-slate-200 dark:border-slate-700/50 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-sky-500/10 border border-sky-400/30 text-sky-600 dark:text-sky-400 flex items-center justify-center font-bold text-xs">
                        GR
                      </div>
                      <div>
                        {t.manager ? (
                          <>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-900 dark:text-white">{t.manager.name}</span>
                              <span
                                className={`text-[9px] px-1.5 py-0.2 rounded font-semibold ${
                                  t.manager.isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                ({t.manager.isActive ? 'Ativo' : 'Inativo'})
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono font-medium">{t.manager.email}</p>
                          </>
                        ) : (
                          <p className="text-rose-600 dark:text-rose-400 font-semibold">Sem Gerenciador Vinculado</p>
                        )}
                      </div>
                    </div>

                    {t.manager && (
                      <button
                        type="button"
                        onClick={() => setEditingManagerTenant(t)}
                        className="touch-btn px-2.5 py-1 rounded-lg btn-charcoal text-slate-800 dark:text-slate-100 hover:text-sky-600 dark:hover:text-white font-bold text-[11px] flex items-center gap-1"
                      >
                        <UserCheck className="w-3 h-3 text-sky-500 dark:text-sky-400" />
                        <span>Editar Gerente</span>
                      </button>
                    )}
                  </div>

                  {/* Contadores da Loja (Produtos & Caixas) */}
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#070d19]/80 border border-slate-200 dark:border-slate-700/50 flex items-center justify-around text-center">
                    <div>
                      <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono uppercase font-semibold block">Produtos</span>
                      <span className="text-sm font-black text-slate-900 dark:text-white font-mono">{t.productsCount}</span>
                    </div>
                    <div className="w-px h-6 bg-slate-200 dark:bg-slate-700/60" />
                    <div>
                      <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono uppercase font-semibold block">Caixas</span>
                      <span className="text-sm font-black text-slate-900 dark:text-white font-mono">{t.cashiersCount}</span>
                    </div>
                    <div className="w-px h-6 bg-slate-200 dark:bg-slate-700/60" />
                    <div>
                      <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono uppercase font-semibold block">Total Pedidos</span>
                      <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 font-mono">{t.salesCount}</span>
                    </div>
                  </div>
                </div>

                {/* Rodapé do Card: Barra de Ações do DEV para este Comércio */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {/* Visualizar Equipe / Membros do Comércio */}
                    <button
                      type="button"
                      onClick={() => setMembersModalTenant(t)}
                      className="touch-btn min-h-[34px] px-3 rounded-xl btn-charcoal text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white font-bold flex items-center gap-1.5 transition-all shadow-sm"
                      title="Consultar e gerenciar usuários vinculados"
                    >
                      <UserCog className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />
                      <span>Usuários ({t.cashiersCount + (t.manager ? 1 : 0)})</span>
                    </button>

                    {/* Informações Administrativas de Suporte (Auditado) */}
                    <button
                      type="button"
                      onClick={() => setSupportModalTenant(t)}
                      className="touch-btn min-h-[34px] px-3 rounded-xl btn-charcoal text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white font-bold flex items-center gap-1.5 transition-all shadow-sm"
                      title="Visualizar dados administrativos para suporte"
                    >
                      <LifeBuoy className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />
                      <span>Suporte DEV</span>
                    </button>

                    {/* Auditoria da Loja */}
                    <button
                      type="button"
                      onClick={() => {
                        setAuditStoreFilter({ id: t.id, name: t.name });
                        setIsAuditLogsOpen(true);
                      }}
                      className="touch-btn min-h-[34px] px-3 rounded-xl btn-charcoal text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white font-bold flex items-center gap-1.5 transition-all shadow-sm"
                      title="Histórico de auditoria específico deste comércio"
                    >
                      <ShieldAlert className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />
                      <span>Auditoria</span>
                    </button>

                    {/* Gerenciar Produtos da Loja */}
                    <button
                      type="button"
                      onClick={() => setManagingProductsTenant(t)}
                      className="touch-btn min-h-[34px] px-3 rounded-xl btn-charcoal text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white font-bold flex items-center gap-1.5 transition-all shadow-sm"
                    >
                      <Package className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                      <span>Produtos ({t.productsCount})</span>
                    </button>

                    {/* Gerenciar Caixas da Loja */}
                    <button
                      type="button"
                      onClick={() => setManagingCashiersTenant(t)}
                      className="touch-btn min-h-[34px] px-3 rounded-xl btn-charcoal text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white font-bold flex items-center gap-1.5 transition-all shadow-sm"
                    >
                      <ShoppingCart className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Caixas ({t.cashiersCount})</span>
                    </button>

                    {/* Editar Loja */}
                    <button
                      type="button"
                      onClick={() => setEditingTenant(t)}
                      className="touch-btn min-h-[34px] px-3 rounded-xl btn-charcoal text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white font-bold flex items-center gap-1.5 transition-all shadow-sm"
                    >
                      <Edit className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                      <span>Editar</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {/* Bloquear / Reativar Estabelecimento com Confirmação */}
                    <button
                      type="button"
                      onClick={() => setTenantToToggleStatus(t)}
                      className={`touch-btn min-h-[34px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm ${
                        t.isActive
                          ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:hover:bg-amber-900/60 dark:text-amber-300 dark:border-amber-800/60'
                          : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border-emerald-300 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 dark:text-emerald-300 dark:border-emerald-800/60'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{t.isActive ? 'Bloquear / Suspender' : 'Reativar Estabelecimento'}</span>
                    </button>

                    {/* Excluir Loja */}
                    <button
                      type="button"
                      onClick={() => handleDeleteTenant(t.id, t.name)}
                      className="touch-btn min-h-[34px] px-3 rounded-xl bg-rose-100 hover:bg-rose-200 border border-rose-300 text-rose-900 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 dark:border-rose-800/60 dark:text-rose-300 font-bold flex items-center gap-1.5 transition-all shadow-sm"
                      title="Excluir comércio definitivamente"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Excluir</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {filteredTenants.length === 0 && (
            <div className="p-8 rounded-2xl bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-center space-y-2">
              <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Nenhum comércio encontrado com os filtros atuais.
              </p>
              <p className="text-xs text-slate-500">
                Ajuste os filtros de busca ou clique em "+ Novo Comércio & Gerenciador" para criar um novo estabelecimento.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* MODAIS DO DEV */}
      <CreateTenantModal
        isOpen={isCreateTenantOpen}
        onClose={() => setIsCreateTenantOpen(false)}
        onTenantCreated={handleTenantCreated}
        token={token}
      />

      <EditTenantModal
        isOpen={Boolean(editingTenant)}
        onClose={() => setEditingTenant(null)}
        tenant={editingTenant}
        onTenantUpdated={handleTenantUpdated}
        token={token}
      />

      {managingProductsTenant && (
        <ManageTenantProductsModal
          isOpen={Boolean(managingProductsTenant)}
          onClose={() => setManagingProductsTenant(null)}
          tenantId={managingProductsTenant.id}
          tenantName={managingProductsTenant.name}
          onUpdated={(count) => handleTenantProductsUpdated(managingProductsTenant.id, count)}
          token={token}
        />
      )}

      {managingCashiersTenant && (
        <ManageTenantCashiersModal
          isOpen={Boolean(managingCashiersTenant)}
          onClose={() => setManagingCashiersTenant(null)}
          tenantId={managingCashiersTenant.id}
          tenantName={managingCashiersTenant.name}
          onUpdated={(count) => handleTenantCashiersUpdated(managingCashiersTenant.id, count)}
          token={token}
        />
      )}

      {editingManagerTenant && (
        <EditManagerModal
          isOpen={Boolean(editingManagerTenant)}
          onClose={() => setEditingManagerTenant(null)}
          tenantName={editingManagerTenant.name}
          manager={editingManagerTenant.manager}
          onManagerUpdated={(mgr) => {
            handleManagerUpdated(editingManagerTenant.id, mgr);
            loadData();
          }}
          onManagerDeleted={() => {
            handleManagerDeleted(editingManagerTenant.id);
            loadData();
          }}
          token={token}
        />
      )}

      {/* Modal de Suporte & Diagnóstico Administrativo (Auditado) */}
      {supportModalTenant && (
        <SupportInfoModal
          isOpen={Boolean(supportModalTenant)}
          onClose={() => setSupportModalTenant(null)}
          tenantId={supportModalTenant.id}
          tenantName={supportModalTenant.name}
          token={token}
        />
      )}

      {/* Modal de Gestão de Usuários Vinculados */}
      {membersModalTenant && (
        <TenantMembersModal
          isOpen={Boolean(membersModalTenant)}
          onClose={() => setMembersModalTenant(null)}
          tenantId={membersModalTenant.id}
          tenantName={membersModalTenant.name}
          token={token}
          onUpdated={loadData}
        />
      )}

      {/* Modal de Histórico de Auditoria */}
      <AuditLogsModal
        isOpen={isAuditLogsOpen}
        onClose={() => setIsAuditLogsOpen(false)}
        token={token}
        initialTargetId={auditStoreFilter?.id}
        storeNameFilter={auditStoreFilter?.name}
      />

      {/* Confirmação de Operação Crítica: Bloqueio ou Reativação */}
      {tenantToToggleStatus && (
        <ConfirmActionModal
          isOpen={Boolean(tenantToToggleStatus)}
          onClose={() => setTenantToToggleStatus(null)}
          onConfirm={handleConfirmToggleStoreStatus}
          title={
            tenantToToggleStatus.isActive
              ? `Bloquear e Suspender Estabelecimento "${tenantToToggleStatus.name}"?`
              : `Reativar Estabelecimento "${tenantToToggleStatus.name}"?`
          }
          variant={tenantToToggleStatus.isActive ? 'warning' : 'success'}
          confirmLabel={
            tenantToToggleStatus.isActive ? 'Confirmar Bloqueio' : 'Confirmar Reativação'
          }
          isLoading={isTogglingStatus}
          description={
            tenantToToggleStatus.isActive ? (
              <>
                <p>
                  Ao bloquear este estabelecimento, <strong>o acesso operacional de todos os seus operadores de caixa e gerenciadores será interrompido imediatamente</strong>.
                </p>
                <p className="text-emerald-700 dark:text-emerald-300 font-semibold">
                  O bloqueio <strong>não apaga</strong> vendas, pagamentos, estoque ou histórico financeiro. Todos os dados permanecem preservados no banco de dados.
                </p>
                <p className="text-[11px] text-slate-500">
                  Esta ação é registrada no log de auditoria global com identificação do DEV responsável.
                </p>
              </>
            ) : (
              <p>
                Ao reativar este estabelecimento, seus gerenciadores e operadores de caixa ativos poderão acessar o sistema e operar vendas normalmente.
              </p>
            )
          }
        />
      )}

      {/* Confirmação de Exclusão no padrão do sistema */}
      <ConfirmDeleteModal
        isOpen={Boolean(tenantToDelete)}
        onClose={() => setTenantToDelete(null)}
        onConfirm={handleConfirmDeleteTenant}
        title="Confirmar Exclusão de Comércio"
        itemName={tenantToDelete?.name}
        itemType="Comércio"
        isDeleting={isDeletingTenant}
      />
    </div>
  );
};
