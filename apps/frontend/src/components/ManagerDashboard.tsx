import React, { useState, useEffect, useCallback } from 'react';
import { API_URL } from '../lib/session';
import {
  LayoutDashboard,
  DollarSign,
  TrendingUp,
  Receipt,
  Users,
  CreditCard,
  Banknote,
  QrCode,
  BookOpen,
  Calendar,
  Search,
  RefreshCw,
  UserPlus,
  KeyRound,
  Edit,
  Power,
  Trash2,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ShoppingCart,
  ShieldCheck,
  Eye,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  Radio,
  Package,
  BarChart3,
  Plus,
  Save,
} from 'lucide-react';
import { ResetPasswordModal } from './ResetPasswordModal';
import { EditCashierModal } from './EditCashierModal';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { ReceivablesManager } from './ReceivablesManager';
import { formatBRL } from '../lib/calculations';
import { useRealtimeSync } from '../lib/realtime';

export interface DashboardOverview {
  today: {
    revenue: string;
    salesCount: number;
    averageTicket: string;
  };
  month: {
    revenue: string;
    salesCount: number;
  };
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

interface SalesSummary {
  period: { startDate: string | null; endDate: string | null };
  totalRevenue: string;
  salesCount: number;
  averageTicket: string;
  cancelledCount: number;
  cancelledTotal: string;
  byPaymentMethod: {
    method: string;
    name: string;
    total: string;
    count: number;
    percentage: number;
  }[];
}

interface SaleItemDetail {
  id: string;
  productId: string;
  quantity: string | number;
  unitPrice: string | number;
  totalPrice: string | number;
  product?: { name: string; unit: string };
}

interface SaleRecord {
  id: string;
  saleNumber: number;
  subtotal: string | number;
  discount: string | number;
  total: string | number;
  status: 'COMPLETED' | 'CANCELLED';
  createdAt: string;
  operator?: { id: string; name: string; email: string; role?: string };
  customer?: { id: string; name: string } | null;
  payments: { id: string; method: string; amount: string | number }[];
  items: SaleItemDetail[];
}

interface CashSessionRecord {
  id: string;
  operatorId: string;
  operator: { id: string; name: string; email: string; isActive: boolean };
  status: 'OPEN' | 'CLOSED';
  openedAt: string;
  closedAt: string | null;
  initialFloat: string;
  expectedCash: string;
  countedCash: string | null;
  difference: string | null;
  notes: string | null;
  salesCount: number;
  salesTotal: string;
  movementsCount: number;
  supplyCount: number;
  bleedCount: number;
  cashMovements: {
    id: string;
    type: 'SUPPLY' | 'BLEED';
    amount: string;
    reason: string;
    createdAt: string;
  }[];
}

interface TeamCashier {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt?: string;
  activeSession?: {
    id: string;
    openedAt: string;
    initialFloat: string;
    expectedCash: string;
  } | null;
}

export interface ManagerDashboardProps {
  token?: string;
  onOpenPos?: () => void;
  onOpenTeam?: () => void;
  onOpenSettings?: () => void;
}

export interface DashboardProduct {
  id: string;
  name: string;
  code?: string;
  barcode?: string;
  unit: string;
  price: string | number;
  currentStock: string | number;
  isActive?: boolean;
}

export const ManagerDashboard: React.FC<ManagerDashboardProps> = ({
  token,
  onOpenPos,
}) => {
  // Controle de abas principais
  const [activeTab, setActiveTab] = useState<'sales' | 'cash_sessions' | 'cashiers' | 'products' | 'receivables'>('sales');

  // Filtro de período das vendas
  const [periodPreset, setPeriodPreset] = useState<'today' | '7days' | 'month' | 'custom'>('today');
  const [startDate, setStartDate] = useState<string>(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState<string>(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });

  // Estados dos dados
  const [summary, setSummary] = useState<SalesSummary | null>(null);
  const [dashboardOverview, setDashboardOverview] = useState<DashboardOverview | null>(null);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [cashSessions, setCashSessions] = useState<CashSessionRecord[]>([]);
  const [cashiers, setCashiers] = useState<TeamCashier[]>([]);

  // Vendas consolidadas por operador/caixa (Prompt 09)
  const salesByOperator = React.useMemo(() => {
    const map = new Map<string, { name: string; role?: string; total: number; count: number }>();
    sales.forEach((s) => {
      if (s.status === 'COMPLETED') {
        const opId = s.operator?.id || 'default';
        const opName = s.operator?.name || 'Operador não identificado';
        const opRole = s.operator?.role;
        const curr = map.get(opId) || { name: opName, role: opRole, total: 0, count: 0 };
        curr.total += Number(s.total || 0);
        curr.count += 1;
        if (!curr.role && opRole) curr.role = opRole;
        map.set(opId, curr);
      }
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [sales]);

  // Estados de UI e feedback
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [searchSaleTerm, setSearchSaleTerm] = useState('');
  const [expandedSaleId, setExpandedSaleId] = useState<string | null>(null);
  const [selectedSessionMovements, setSelectedSessionMovements] = useState<CashSessionRecord | null>(null);

  // Estados dos modais de gestão de caixas
  const [isCreateCashierOpen, setIsCreateCashierOpen] = useState(false);
  const [newCashierName, setNewCashierName] = useState('');
  const [newCashierEmail, setNewCashierEmail] = useState('');
  const [newCashierPassword, setNewCashierPassword] = useState('');
  const [isCreatingCashier, setIsCreatingCashier] = useState(false);

  const [cashierToEdit, setCashierToEdit] = useState<TeamCashier | null>(null);
  const [cashierToResetPassword, setCashierToResetPassword] = useState<TeamCashier | null>(null);
  const [cashierToDelete, setCashierToDelete] = useState<{ id: string; name: string } | null>(null);
  const [isDeletingCashier, setIsDeletingCashier] = useState(false);

  // Estados da Aba de Produtos & Preços
  const [products, setProducts] = useState<DashboardProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [isCreateProductOpen, setIsCreateProductOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<DashboardProduct | null>(null);
  const [searchProductTerm, setSearchProductTerm] = useState('');
  const [productToDelete, setProductToDelete] = useState<{ id: string; name: string } | null>(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);

  // Form de Produto (Criar / Editar Valores)
  const [prodFormName, setProdFormName] = useState('');
  const [prodFormPrice, setProdFormPrice] = useState('');
  const [prodFormUnit, setProdFormUnit] = useState('KG');
  const [prodFormStock, setProdFormStock] = useState('0');
  const [prodFormBarcode, setProdFormBarcode] = useState('');
  const [isSubmittingProduct, setIsSubmittingProduct] = useState(false);

  // Limpa feedback após alguns segundos
  useEffect(() => {
    if (!success && !error) return;
    const t = setTimeout(() => {
      setSuccess(null);
      setError(null);
    }, 4500);
    return () => clearTimeout(t);
  }, [success, error]);

  // Manipulador de troca de período rápido
  const handlePresetChange = (preset: 'today' | '7days' | 'month' | 'custom') => {
    setPeriodPreset(preset);
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    if (preset === 'today') {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === '7days') {
      const past = new Date();
      past.setDate(past.getDate() - 7);
      setStartDate(past.toISOString().split('T')[0]);
      setEndDate(todayStr);
    } else if (preset === 'month') {
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(monthStart.toISOString().split('T')[0]);
      setEndDate(todayStr);
    }
  };

  // Carregar dados de resumo de vendas e lista de vendas (API)
  const loadSalesData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);

      const [summaryRes, salesRes, dashRes] = await Promise.all([
        fetch(`${API_URL}/sales/summary?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/sales?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/dashboard/summary`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      if (summaryRes.ok) {
        const summaryData = await summaryRes.json();
        setSummary(summaryData);
      }

      if (salesRes.ok) {
        const salesData = await salesRes.json();
        setSales(Array.isArray(salesData) ? salesData : []);
      }

      if (dashRes.ok) {
        const dashData = await dashRes.json();
        setDashboardOverview(dashData);
      }
    } catch {
      setError('Falha ao carregar métricas de vendas.');
    } finally {
      setLoading(false);
    }
  }, [token, startDate, endDate]);

  // Carregar histórico de sessões de caixa
  const loadCashSessions = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/cash/sessions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setCashSessions(Array.isArray(data) ? data : []);
      }
    } catch {
      // Silencioso ou feedback
    }
  }, [token]);

  // Carregar lista de caixas da equipe
  const loadCashiers = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/users`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          const onlyCashiers = data.filter((u: any) => u.role === 'CAIXA' || u.role === 'OPERATOR');
          setCashiers(onlyCashiers);
        }
      }
    } catch {
      // Silencioso
    }
  }, [token]);

  // Carregar catálogo de produtos do comércio (API)
  const loadProductsData = useCallback(async () => {
    if (!token) return;
    setLoadingProducts(true);
    try {
      const res = await fetch(`${API_URL}/products`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setProducts(data);
        }
      }
    } catch {
      // Silencioso
    } finally {
      setLoadingProducts(false);
    }
  }, [token]);

  // Carrega os dados correspondentes à aba ativa ou período
  useEffect(() => {
    if (activeTab === 'sales') {
      loadSalesData();
    } else if (activeTab === 'cash_sessions') {
      loadCashSessions();
    } else if (activeTab === 'cashiers') {
      loadCashiers();
    } else if (activeTab === 'products') {
      loadProductsData();
    }
  }, [activeTab, loadSalesData, loadCashSessions, loadCashiers, loadProductsData]);

  // Sincronização em tempo real (PROMPT 08)
  const [realtimeNotification, setRealtimeNotification] = useState<string | null>(null);

  const { isConnected: isRealtimeConnected } = useRealtimeSync(token, {
    onSaleCreated: (data) => {
      setRealtimeNotification(
        `Nova venda #${data?.saleNumber || ''} registrada — R$ ${Number(data?.total || 0).toFixed(2)}`,
      );
      loadSalesData();
      loadCashSessions();
    },
    onSaleCancelled: (data) => {
      setRealtimeNotification(`Venda #${data?.saleNumber || ''} foi cancelada: ${data?.reason || ''}`);
      loadSalesData();
      loadCashSessions();
    },
    onPaymentCreated: () => {
      loadSalesData();
    },
    onCashOpened: (data) => {
      setRealtimeNotification(`Caixa aberto por ${data?.operatorName || 'operador'}`);
      loadCashSessions();
      loadCashiers();
    },
    onCashClosed: () => {
      setRealtimeNotification('Sessão de caixa encerrada');
      loadCashSessions();
      loadCashiers();
    },
    onUserCreated: (u) => {
      setRealtimeNotification(`Novo usuário (${u?.name || ''}) adicionado à equipe`);
      loadCashiers();
    },
    onUserDeactivated: () => {
      setRealtimeNotification('Alteração no status de operador da equipe');
      loadCashiers();
    },
    onProductCreated: (p) => {
      setRealtimeNotification(`Novo produto "${p?.name || ''}" cadastrado no catálogo`);
      loadProductsData();
      loadSalesData();
    },
    onProductUpdated: (p) => {
      setRealtimeNotification(`Valores do produto "${p?.name || ''}" atualizados em tempo real`);
      loadProductsData();
      loadSalesData();
    },
    onProductDeleted: (p) => {
      setRealtimeNotification(`Produto "${p?.name || ''}" removido do catálogo`);
      loadProductsData();
      loadSalesData();
    },
    onReconnect: () => {
      // Re-sincronização autoritativa via API para recuperar quaisquer eventos perdidos (Regra 11)
      loadSalesData();
      loadCashSessions();
      loadCashiers();
      loadProductsData();
    },
  });

  useEffect(() => {
    if (!realtimeNotification) return;
    const timer = setTimeout(() => setRealtimeNotification(null), 5000);
    return () => clearTimeout(timer);
  }, [realtimeNotification]);

  // Cadastro de novo operador de caixa
  const handleCreateCashier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCashierName.trim() || !newCashierEmail.trim() || !newCashierPassword.trim()) {
      setError('Preencha todos os campos para cadastrar o caixa.');
      return;
    }
    if (newCashierPassword.length < 6) {
      setError('A senha inicial deve conter pelo menos 6 dígitos.');
      return;
    }

    setIsCreatingCashier(true);
    try {
      const res = await fetch(`${API_URL}/users/cashiers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newCashierName.trim(),
          email: newCashierEmail.trim().toLowerCase(),
          password: newCashierPassword,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Erro ao cadastrar operador de caixa.');
      }

      const created = await res.json();
      setCashiers((prev) => [...prev, created]);
      setSuccess(`Operador "${newCashierName}" cadastrado com sucesso com perfil CAIXA!`);
      setNewCashierName('');
      setNewCashierEmail('');
      setNewCashierPassword('');
      setIsCreateCashierOpen(false);
    } catch (err: any) {
      setError(err.message || 'Falha ao cadastrar operador.');
    } finally {
      setIsCreatingCashier(false);
    }
  };

  // Alternar ativação / desativação do caixa
  const handleToggleCashierStatus = async (id: string, currentStatus: boolean) => {
    try {
      const res = await fetch(`${API_URL}/users/${id}/toggle-status`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Erro ao alternar status do operador.');
      }

      setCashiers((prev) =>
        prev.map((c) => (c.id === id ? { ...c, isActive: !currentStatus } : c)),
      );
      setSuccess(`Status do operador alterado para ${!currentStatus ? 'ATIVO' : 'DESATIVADO'}!`);
    } catch (err: any) {
      setError(err.message || 'Erro ao alternar status do operador.');
    }
  };

  // Exclusão de operador
  const handleConfirmDeleteCashier = async () => {
    if (!cashierToDelete) return;
    setIsDeletingCashier(true);
    try {
      const res = await fetch(`${API_URL}/users/${cashierToDelete.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Erro ao excluir operador.');
      }

      setCashiers((prev) => prev.filter((c) => c.id !== cashierToDelete.id));
      setSuccess(`Operador "${cashierToDelete.name}" removido com sucesso.`);
      setCashierToDelete(null);
    } catch (err: any) {
      setError(err.message || 'Erro ao excluir operador.');
    } finally {
      setIsDeletingCashier(false);
    }
  };

  // Funções de Gestão de Produtos pelo Gerenciador
  const handleStartCreateProduct = () => {
    setEditingProduct(null);
    setProdFormName('');
    setProdFormPrice('');
    setProdFormUnit('KG');
    setProdFormStock('0');
    setProdFormBarcode('');
    setIsCreateProductOpen(true);
  };

  const handleStartEditProduct = (prod: DashboardProduct) => {
    setEditingProduct(prod);
    setProdFormName(prod.name);
    setProdFormPrice(String(prod.price));
    setProdFormUnit(prod.unit || 'UN');
    setProdFormStock(String(prod.currentStock || '0'));
    setProdFormBarcode(prod.barcode || prod.code || '');
    setIsCreateProductOpen(true);
  };

  const handleCancelProductForm = () => {
    setIsCreateProductOpen(false);
    setEditingProduct(null);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;

    if (!prodFormName.trim() || !prodFormPrice.trim()) {
      setError('Nome e preço do produto são obrigatórios.');
      return;
    }

    const priceNum = parseFloat(prodFormPrice.replace(',', '.'));
    if (isNaN(priceNum) || priceNum <= 0) {
      setError('O preço deve ser um valor numérico positivo.');
      return;
    }

    const stockNum = parseFloat(prodFormStock.replace(',', '.')) || 0;
    setIsSubmittingProduct(true);
    setError(null);

    try {
      const payload = {
        name: prodFormName.trim(),
        price: priceNum,
        unit: prodFormUnit,
        currentStock: stockNum,
        barcode: prodFormBarcode.trim() || undefined,
      };

      if (editingProduct) {
        const res = await fetch(`${API_URL}/products/${editingProduct.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.message || 'Falha ao atualizar valores do produto.');
        }

        setSuccess(`Produto "${prodFormName}" e seus valores foram atualizados com sucesso!`);
      } else {
        const res = await fetch(`${API_URL}/products`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.message || 'Falha ao cadastrar produto.');
        }

        setSuccess(`Novo produto "${prodFormName}" cadastrado com sucesso no catálogo!`);
      }

      setIsCreateProductOpen(false);
      setEditingProduct(null);
      loadProductsData();
      loadSalesData();
    } catch (err: any) {
      setError(err.message || 'Erro ao processar produto.');
    } finally {
      setIsSubmittingProduct(false);
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!productToDelete || !token) return;
    setIsDeletingProduct(true);

    try {
      const res = await fetch(`${API_URL}/products/${productToDelete.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        throw new Error('Falha ao desativar produto no banco de dados.');
      }

      setSuccess(`Produto "${productToDelete.name}" removido do catálogo com sucesso.`);
      setProductToDelete(null);
      loadProductsData();
      loadSalesData();
    } catch (err: any) {
      setError(err.message || 'Erro ao excluir produto.');
      setProductToDelete(null);
    } finally {
      setIsDeletingProduct(false);
    }
  };

  const filteredProducts = products.filter((p) => {
    if (!searchProductTerm.trim()) return true;
    const term = searchProductTerm.toLowerCase();
    const nameMatch = (p.name || '').toLowerCase().includes(term);
    const codeMatch = (p.code || '').toLowerCase().includes(term);
    const barcodeMatch = (p.barcode || '').toLowerCase().includes(term);
    return nameMatch || codeMatch || barcodeMatch;
  });

  // Ícones e cores para métodos de pagamento
  const getMethodBadge = (method: string) => {
    switch (method) {
      case 'CASH':
        return {
          label: 'Dinheiro',
          color: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
          icon: <Banknote className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        };
      case 'PIX':
        return {
          label: 'PIX',
          color: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
          icon: <QrCode className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />,
        };
      case 'DEBIT_CARD':
        return {
          label: 'Débito',
          color: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30',
          icon: <CreditCard className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
        };
      case 'CREDIT_CARD':
        return {
          label: 'Crédito',
          color: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
          icon: <CreditCard className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
        };
      case 'FIADO':
        return {
          label: 'Fiado (Caderno)',
          color: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
          icon: <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
        };
      default:
        return {
          label: method,
          color: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/30',
          icon: <Receipt className="w-4 h-4 text-slate-500" />,
        };
    }
  };

  // Filtragem de vendas por termo de busca
  const filteredSales = sales.filter((s) => {
    if (!searchSaleTerm.trim()) return true;
    const term = searchSaleTerm.toLowerCase();
    const saleNum = `#${s.saleNumber}`.toLowerCase();
    const opName = (s.operator?.name || '').toLowerCase();
    const opRole = (s.operator?.role || '').toLowerCase();
    const custName = (s.customer?.name || '').toLowerCase();
    const isManagerRole = opRole.includes('geren') || opRole.includes('owner');
    const isCashierRole = opRole.includes('caixa') || opRole.includes('operator');
    const matchesRoleSearch =
      ((term === 'gerente' || term === 'gerenciador') && isManagerRole) ||
      ((term === 'caixa' || term === 'operador') && isCashierRole);

    return saleNum.includes(term) || opName.includes(term) || custName.includes(term) || matchesRoleSearch;
  });

  return (
    <div className="space-y-5 animate-fadeIn select-none">
      {/* Barra de Título & Navegação do Gerenciador */}
      <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm transition-colors duration-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Painel do Gerenciador</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40 font-mono font-semibold">
                  Exclusivo da Loja
                </span>
                {isRealtimeConnected ? (
                  <span
                    className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-semibold flex items-center gap-1.5"
                    title="Conectado ao servidor de eventos em tempo real"
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Tempo Real
                  </span>
                ) : (
                  <span
                    className="text-[11px] px-2 py-0.5 rounded-full bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/30 font-semibold flex items-center gap-1.5"
                    title="Conectando..."
                  >
                    <span className="w-2 h-2 rounded-full bg-slate-400" />
                    Offline
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Acompanhe o faturamento, histórico de vendas, fechamento de caixas e controle de operadores
              </p>
            </div>
          </div>
        </div>

        {/* Ações Rápidas: Ir para o PDV (Frente de Caixa) */}
        {onOpenPos && (
          <button
            type="button"
            onClick={onOpenPos}
            className="touch-btn min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-2 shadow-md shadow-emerald-600/20 active:scale-95 transition-all"
            title="Abrir Frente de Caixa para realizar vendas"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Frente de Caixa (PDV)</span>
          </button>
        )}
      </div>

      {/* Alerta de Tempo Real */}
      {realtimeNotification && (
        <div className="p-3.5 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-300 dark:border-cyan-800 text-cyan-800 dark:text-cyan-200 text-xs flex items-center gap-2.5 shadow-sm animate-fadeIn">
          <Radio className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0 animate-pulse" />
          <span className="font-semibold">{realtimeNotification}</span>
          <span className="ml-auto text-[10px] text-cyan-600 dark:text-cyan-400 font-mono">
            Sincronizado automaticamente
          </span>
        </div>
      )}

      {/* Alertas de Sucesso / Erro */}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2.5 shadow-sm animate-fadeIn">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2.5 shadow-sm animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Abas de Navegação Interna */}
      <div className="flex border-b border-slate-300 dark:border-slate-800 gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('sales')}
          className={`touch-btn min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
            activeTab === 'sales'
              ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
              : 'bg-slate-200 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          <span>Resumo de Vendas & Faturamento</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('cash_sessions')}
          className={`touch-btn min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
            activeTab === 'cash_sessions'
              ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
              : 'bg-slate-200 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Movimentação & Sessões dos Caixas</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('cashiers')}
          className={`touch-btn min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
            activeTab === 'cashiers'
              ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
              : 'bg-slate-200 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Equipe & Operadores de Caixa</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('products')}
          className={`touch-btn min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
            activeTab === 'products'
              ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
              : 'bg-slate-200 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Produtos & Preços</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('receivables')}
          className={`touch-btn min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
            activeTab === 'receivables'
              ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
              : 'bg-slate-200 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Caderno de Fiado</span>
        </button>
      </div>

      {/* ============================================================ */}
      {/* ABA 1: RESUMO DE VENDAS & FATURAMENTO                        */}
      {/* ============================================================ */}
      {activeTab === 'sales' && (
        <div className="space-y-4">
          {/* Barra de Filtro por Período */}
          <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm transition-colors duration-200">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5 mr-1">
                <Calendar className="w-4 h-4 text-amber-500" />
                <span>Período:</span>
              </span>

              <button
                type="button"
                onClick={() => handlePresetChange('today')}
                className={`touch-btn min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-all ${
                  periodPreset === 'today'
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                Hoje
              </button>

              <button
                type="button"
                onClick={() => handlePresetChange('7days')}
                className={`touch-btn min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-all ${
                  periodPreset === '7days'
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                Últimos 7 Dias
              </button>

              <button
                type="button"
                onClick={() => handlePresetChange('month')}
                className={`touch-btn min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-all ${
                  periodPreset === 'month'
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                Este Mês
              </button>

              <button
                type="button"
                onClick={() => handlePresetChange('custom')}
                className={`touch-btn min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-all ${
                  periodPreset === 'custom'
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                Personalizado
              </button>
            </div>

            {/* Intervalo de Datas Personalizado */}
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPeriodPreset('custom');
                }}
                className="bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              />
              <span className="text-xs text-slate-400">até</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPeriodPreset('custom');
                }}
                className="bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={loadSalesData}
                disabled={loading}
                title="Atualizar dados"
                className="touch-btn min-h-[34px] px-3 rounded-lg bg-slate-300 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-400 dark:hover:bg-slate-700 text-xs font-semibold flex items-center gap-1 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Filtrar</span>
              </button>
            </div>
          </div>

          {/* Cards de KPIs Principais (Prompt 09) */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {/* Vendas de Hoje (Tempo Real) */}
            <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl p-3.5 flex items-center space-x-3 shadow-sm transition-colors duration-200">
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                  Vendas de Hoje
                </p>
                <p className="text-lg font-bold text-amber-600 dark:text-amber-400 font-mono tracking-tight">
                  {dashboardOverview?.today?.revenue ? formatBRL(dashboardOverview.today.revenue) : 'R$ 0,00'}
                </p>
                <p className="text-[10px] text-slate-500 font-medium">
                  {dashboardOverview?.today?.salesCount || 0} venda(s) hoje
                </p>
              </div>
            </div>

            {/* Faturamento do Período */}
            <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl p-3.5 flex items-center space-x-3 shadow-sm transition-colors duration-200">
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                <DollarSign className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                  Faturamento Período
                </p>
                <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 font-mono tracking-tight">
                  {summary ? formatBRL(summary.totalRevenue) : 'R$ 0,00'}
                </p>
              </div>
            </div>

            {/* Vendas Concluídas */}
            <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl p-3.5 flex items-center space-x-3 shadow-sm transition-colors duration-200">
              <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                  Qtd de Vendas
                </p>
                <p className="text-lg font-bold text-slate-900 dark:text-white font-mono tracking-tight">
                  {summary ? summary.salesCount : 0}
                </p>
              </div>
            </div>

            {/* Ticket Médio */}
            <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl p-3.5 flex items-center space-x-3 shadow-sm transition-colors duration-200">
              <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-500/20 text-teal-600 dark:text-teal-400">
                <Receipt className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                  Ticket Médio
                </p>
                <p className="text-lg font-bold text-teal-700 dark:text-teal-300 font-mono tracking-tight">
                  {summary ? formatBRL(summary.averageTicket) : 'R$ 0,00'}
                </p>
              </div>
            </div>

            {/* Vendas Canceladas / Estornadas */}
            <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl p-3.5 flex items-center space-x-3 shadow-sm transition-colors duration-200">
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                  Canceladas
                </p>
                <p className="text-lg font-bold text-rose-600 dark:text-rose-400 font-mono tracking-tight">
                  {summary ? `${summary.cancelledCount} (${formatBRL(summary.cancelledTotal)})` : '0'}
                </p>
              </div>
            </div>
          </div>

          {/* Resumo por Forma de Pagamento */}
          <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm transition-colors duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-300 dark:border-slate-800 mb-3.5">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-amber-500" />
                <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Faturamento por Forma de Pagamento
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 font-mono">
                Distribuição no período selecionado
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {(summary?.byPaymentMethod || [
                { method: 'CASH', name: 'Dinheiro', total: '0.00', count: 0, percentage: 0 },
                { method: 'PIX', name: 'PIX', total: '0.00', count: 0, percentage: 0 },
                { method: 'DEBIT_CARD', name: 'Cartão de Débito', total: '0.00', count: 0, percentage: 0 },
                { method: 'CREDIT_CARD', name: 'Cartão de Crédito', total: '0.00', count: 0, percentage: 0 },
                { method: 'FIADO', name: 'Caderno (Fiado)', total: '0.00', count: 0, percentage: 0 },
              ]).map((pm) => {
                const badge = getMethodBadge(pm.method);
                return (
                  <div
                    key={pm.method}
                    className="bg-slate-100 dark:bg-slate-950 border border-slate-300/80 dark:border-slate-800/80 rounded-xl p-3.5 flex flex-col justify-between shadow-sm"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5">
                        {badge.icon}
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          {badge.label}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-slate-500">
                        {pm.percentage}%
                      </span>
                    </div>

                    <div className="space-y-1">
                      <p className="text-base font-bold font-mono text-slate-900 dark:text-white">
                        {formatBRL(pm.total)}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {pm.count} transaç{pm.count === 1 ? 'ão' : 'ões'}
                      </p>
                    </div>

                    {/* Barra visual de porcentagem */}
                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
                      <div
                        className="bg-amber-500 h-full rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(pm.percentage, 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Indicadores Operacionais: Vendas por Caixa, Top Produtos e Estoque Baixo (Prompt 09) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Vendas por Caixa / Operador */}
            <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-4 shadow-sm transition-colors duration-200">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-300 dark:border-slate-800 mb-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-amber-500" />
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Vendas por Operador
                  </h3>
                </div>
                <span className="text-[10px] text-slate-500 font-mono">
                  {salesByOperator.length} operador(es)
                </span>
              </div>

              {salesByOperator.length === 0 ? (
                <p className="text-xs text-slate-500 py-3 text-center">Nenhum operador com vendas no período.</p>
              ) : (
                <div className="space-y-2">
                  {salesByOperator.map((op, idx) => {
                    const isManager = op.role === 'GERENCIADOR' || op.role === 'OWNER';
                    const isCashier = op.role === 'CAIXA' || op.role === 'OPERATOR';
                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-2 rounded-xl bg-slate-100 dark:bg-slate-950/60 border border-slate-300/60 dark:border-slate-800/60 text-xs"
                      >
                        <div className="truncate pr-2 flex items-center gap-1.5">
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {op.name}
                          </span>
                          {isManager && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-400/40">
                              Gerente
                            </span>
                          )}
                          {isCashier && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-400/40">
                              Caixa
                            </span>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-mono font-bold text-slate-900 dark:text-white block">
                            {formatBRL(op.total)}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {op.count} venda(s)
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Produtos Mais Vendidos */}
            <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-4 shadow-sm transition-colors duration-200">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-300 dark:border-slate-800 mb-3">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-emerald-500" />
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Mais Vendidos (Mês)
                  </h3>
                </div>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono font-bold">
                  Curva de Saída
                </span>
              </div>

              {(!dashboardOverview?.topSellingProducts || dashboardOverview.topSellingProducts.length === 0) ? (
                <p className="text-xs text-slate-500 py-3 text-center">Ainda sem histórico de saída no mês.</p>
              ) : (
                <div className="space-y-2">
                  {dashboardOverview.topSellingProducts.map((p, idx) => (
                    <div
                      key={p.productId || idx}
                      className="flex items-center justify-between p-2 rounded-xl bg-slate-100 dark:bg-slate-950/60 border border-slate-300/60 dark:border-slate-800/60 text-xs"
                    >
                      <div className="truncate pr-2">
                        <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {idx + 1}. {p.name}
                        </p>
                        <span className="text-[10px] text-slate-500">
                          {Number(p.totalQuantity).toFixed(1)} {p.unit} vendidos
                        </span>
                      </div>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                        {formatBRL(p.totalRevenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Alertas de Estoque Baixo */}
            <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-4 shadow-sm transition-colors duration-200">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-300 dark:border-slate-800 mb-3">
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-rose-500" />
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Estoque Crítico / Baixo
                  </h3>
                </div>
                <span className="text-[10px] text-rose-500 font-mono font-bold">
                  {dashboardOverview?.lowStockAlerts?.length || 0} produto(s)
                </span>
              </div>

              {(!dashboardOverview?.lowStockAlerts || dashboardOverview.lowStockAlerts.length === 0) ? (
                <p className="text-xs text-emerald-600 dark:text-emerald-400 py-3 text-center font-medium">
                  Todos os produtos com estoque saudável.
                </p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {dashboardOverview.lowStockAlerts.map((prod) => (
                    <div
                      key={prod.id}
                      className="flex items-center justify-between p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs"
                    >
                      <div className="truncate pr-2">
                        <p className="font-semibold text-rose-800 dark:text-rose-200 truncate">
                          {prod.name}
                        </p>
                        <span className="text-[10px] text-rose-600 dark:text-rose-400">
                          Mínimo: {Number(prod.minStock).toFixed(0)} {prod.unit}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-rose-700 dark:text-rose-300 shrink-0">
                        {Number(prod.currentStock).toFixed(1)} {prod.unit}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Histórico Detalhado de Vendas */}
          <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm transition-colors duration-200">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-300 dark:border-slate-800 mb-3.5">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-amber-500" />
                <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Histórico de Vendas ({filteredSales.length})
                </h3>
              </div>

              {/* Busca rápida */}
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={searchSaleTerm}
                  onChange={(e) => setSearchSaleTerm(e.target.value)}
                  placeholder="Buscar por #venda ou operador..."
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {filteredSales.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Nenhuma venda registrada no período selecionado.
              </div>
            ) : (
              <div className="space-y-2 overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-300 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      <th className="py-2 px-3"># Venda</th>
                      <th className="py-2 px-3">Data/Hora</th>
                      <th className="py-2 px-3">Operador</th>
                      <th className="py-2 px-3">Itens</th>
                      <th className="py-2 px-3">Pagamento</th>
                      <th className="py-2 px-3 text-right">Total</th>
                      <th className="py-2 px-3 text-center">Status</th>
                      <th className="py-2 px-3 text-center">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-300/60 dark:divide-slate-800/60">
                    {filteredSales.map((sale) => {
                      const isExpanded = expandedSaleId === sale.id;
                      const isCancelled = sale.status === 'CANCELLED';

                      return (
                        <React.Fragment key={sale.id}>
                          <tr className="hover:bg-slate-100/60 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white">
                              #{sale.saleNumber}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 text-[11px]">
                              {new Date(sale.createdAt).toLocaleString('pt-BR')}
                            </td>
                            <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  {sale.operator?.name || 'Operador'}
                                </span>
                                {(sale.operator?.role === 'GERENCIADOR' || sale.operator?.role === 'OWNER') && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-400/40">
                                    Gerente
                                  </span>
                                )}
                                {(sale.operator?.role === 'CAIXA' || sale.operator?.role === 'OPERATOR') && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-400/40">
                                    Caixa
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                              {sale.items?.length || 0} item(ns)
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex flex-wrap gap-1">
                                {sale.payments?.map((p, idx) => {
                                  const badge = getMethodBadge(p.method);
                                  return (
                                    <span
                                      key={idx}
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${badge.color}`}
                                    >
                                      {badge.label}
                                    </span>
                                  );
                                })}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-right text-slate-900 dark:text-white">
                              {formatBRL(sale.total)}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  isCancelled
                                    ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/40'
                                    : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                                }`}
                              >
                                {isCancelled ? 'Cancelada' : 'Concluída'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedSaleId(isExpanded ? null : sale.id)
                                }
                                className="touch-btn p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                                title="Ver detalhes dos itens"
                              >
                                {isExpanded ? (
                                  <ChevronUp className="w-4 h-4" />
                                ) : (
                                  <ChevronDown className="w-4 h-4" />
                                )}
                              </button>
                            </td>
                          </tr>

                          {/* Linha Expansível com Itens da Venda */}
                          {isExpanded && (
                            <tr>
                              <td colSpan={8} className="p-3 bg-slate-100/90 dark:bg-slate-950/80">
                                <div className="space-y-2">
                                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    Itens do Cupom Fiscal #{sale.saleNumber}
                                  </p>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                    {sale.items.map((item, i) => (
                                      <div
                                        key={i}
                                        className="p-2 rounded-lg bg-slate-200/60 dark:bg-slate-900/60 border border-slate-300 dark:border-slate-800 text-xs flex justify-between items-center"
                                      >
                                        <div>
                                          <p className="font-semibold text-slate-800 dark:text-slate-200">
                                            {item.product?.name || `Item ${i + 1}`}
                                          </p>
                                          <p className="text-[10px] text-slate-500 font-mono">
                                            {item.quantity} {item.product?.unit || 'UN'} x {formatBRL(item.unitPrice)}
                                          </p>
                                        </div>
                                        <p className="font-mono font-bold text-slate-900 dark:text-white">
                                          {formatBRL(item.totalPrice)}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* ABA 2: MOVIMENTAÇÃO & SESSÕES DOS CAIXAS                     */}
      {/* ============================================================ */}
      {activeTab === 'cash_sessions' && (
        <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4 transition-colors duration-200">
          <div className="flex items-center justify-between pb-3 border-b border-slate-300 dark:border-slate-800">
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-500" />
                <span>Histórico de Sessões de Caixa</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Acompanhe abertura, fechamento, fundo de troco, suprimentos e conferência cega
              </p>
            </div>
            <button
              type="button"
              onClick={loadCashSessions}
              className="touch-btn min-h-[34px] px-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Atualizar</span>
            </button>
          </div>

          {cashSessions.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Nenhuma sessão de caixa encontrada para este estabelecimento.
            </div>
          ) : (
            <div className="overflow-x-auto space-y-3">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    <th className="py-2 px-3">Operador</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Abertura</th>
                    <th className="py-2 px-3">Fechamento</th>
                    <th className="py-2 px-3 font-mono text-right">Fundo Troco</th>
                    <th className="py-2 px-3 font-mono text-right">Esperado (Gaveta)</th>
                    <th className="py-2 px-3 font-mono text-right">Contado</th>
                    <th className="py-2 px-3 font-mono text-right">Diferença</th>
                    <th className="py-2 px-3 text-center">Vendas</th>
                    <th className="py-2 px-3 text-center">Movimentos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300/60 dark:divide-slate-800/60">
                  {cashSessions.map((session) => {
                    const isOpen = session.status === 'OPEN';
                    const diffNum = session.difference ? parseFloat(session.difference) : 0;

                    return (
                      <tr
                        key={session.id}
                        className="hover:bg-slate-100/60 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-3">
                          <p className="font-bold text-slate-900 dark:text-white">
                            {session.operator?.name || 'Operador'}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            {session.operator?.email}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1.5 w-fit ${
                              isOpen
                                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                                : 'bg-slate-500/20 text-slate-700 dark:text-slate-300 border-slate-500/40'
                            }`}
                          >
                            {isOpen && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />}
                            <span>{isOpen ? 'Aberto' : 'Fechado'}</span>
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                          {new Date(session.openedAt).toLocaleString('pt-BR')}
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                          {session.closedAt
                            ? new Date(session.closedAt).toLocaleString('pt-BR')
                            : '—'}
                        </td>
                        <td className="py-3 px-3 font-mono text-right text-slate-700 dark:text-slate-300">
                          {formatBRL(session.initialFloat)}
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-right text-slate-900 dark:text-white">
                          {formatBRL(session.expectedCash)}
                        </td>
                        <td className="py-3 px-3 font-mono text-right text-slate-700 dark:text-slate-300">
                          {session.countedCash ? formatBRL(session.countedCash) : '—'}
                        </td>
                        <td className="py-3 px-3 font-mono text-right font-bold">
                          {session.difference !== null ? (
                            <span
                              className={
                                diffNum === 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : diffNum < 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-blue-600 dark:text-blue-400'
                              }
                            >
                              {diffNum > 0 ? `+${formatBRL(diffNum)}` : formatBRL(diffNum)}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-3 px-3 text-center font-mono">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {session.salesCount}
                          </span>{' '}
                          <span className="text-[10px] text-slate-500">
                            ({formatBRL(session.salesTotal)})
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => setSelectedSessionMovements(session)}
                            className="touch-btn min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1 mx-auto"
                            title="Ver Movimentações e Suprimentos"
                          >
                            <Eye className="w-3.5 h-3.5 text-amber-500" />
                            <span>
                              {session.movementsCount} mov. ({session.bleedCount})
                            </span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* ABA 3: EQUIPE & OPERADORES DE CAIXA                          */}
      {/* ============================================================ */}
      {activeTab === 'cashiers' && (
        <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4 transition-colors duration-200">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-300 dark:border-slate-800">
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-500" />
                <span>Gestão da Equipe de Caixas ({cashiers.length})</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Cadastre novos caixas, edite nomes/logins, redefina senhas com segurança e ative/desative contas
              </p>
            </div>

            {!isCreateCashierOpen && (
              <button
                type="button"
                onClick={() => setIsCreateCashierOpen(true)}
                className="touch-btn min-h-[38px] px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
              >
                <UserPlus className="w-4 h-4" />
                <span>+ Novo Caixa</span>
              </button>
            )}
          </div>

          {/* Formulário de Criação de Novo Caixa */}
          {isCreateCashierOpen && (
            <form
              onSubmit={handleCreateCashier}
              className="p-4 rounded-xl bg-slate-100 dark:bg-slate-950 border border-amber-300 dark:border-amber-800/80 space-y-3 animate-fadeIn"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-300 dark:border-slate-800">
                <span className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4" />
                  <span>Cadastrar Novo Operador de Caixa</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsCreateCashierOpen(false)}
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
                    value={newCashierName}
                    onChange={(e) => setNewCashierName(e.target.value)}
                    placeholder="Ex: João Silva"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Login / E-mail de Acesso
                  </label>
                  <input
                    type="email"
                    value={newCashierEmail}
                    onChange={(e) => setNewCashierEmail(e.target.value)}
                    placeholder="joao.caixa@hortifruti.com"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Senha Inicial (mínimo 6 dígitos)
                  </label>
                  <input
                    type="password"
                    value={newCashierPassword}
                    onChange={(e) => setNewCashierPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  * Papel CAIXA e comércio associados automaticamente e de forma segura pelo servidor.
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateCashierOpen(false)}
                    className="touch-btn min-h-[36px] px-3 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Voltar
                  </button>
                  <button
                    type="submit"
                    disabled={isCreatingCashier}
                    className="touch-btn min-h-[36px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow"
                  >
                    {isCreatingCashier ? 'Salvando...' : 'Salvar Novo Caixa'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Lista de Caixas Cadastrados */}
          {cashiers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Nenhum operador de caixa cadastrado neste comércio. Clique em "+ Novo Caixa" acima.
            </div>
          ) : (
            <div className="space-y-2.5">
              {cashiers.map((cashier) => {
                const hasActiveSession = Boolean(cashier.activeSession);

                return (
                  <div
                    key={cashier.id}
                    className="flex flex-wrap items-center justify-between p-3.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-300/80 dark:border-slate-800/80 gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center justify-center">
                        CX
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            {cashier.name}
                          </p>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                            Perfil CAIXA
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {cashier.email}
                        </p>
                      </div>
                    </div>

                    {/* Status da Conta e Sessão de Caixa */}
                    <div className="flex items-center flex-wrap gap-2">
                      {/* Estado da Conta */}
                      <span
                        className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold border ${
                          cashier.isActive
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                            : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/30'
                        }`}
                      >
                        {cashier.isActive ? 'Conta Ativa' : 'Conta Desativada'}
                      </span>

                      {/* Estado da Sessão */}
                      <span
                        className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold border flex items-center gap-1 ${
                          hasActiveSession
                            ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-500/40'
                            : 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20'
                        }`}
                      >
                        {hasActiveSession && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        )}
                        <span>{hasActiveSession ? 'Sessão Aberta Agora' : 'Caixa Fechado'}</span>
                      </span>

                      {/* Ações: Editar dados */}
                      <button
                        type="button"
                        onClick={() => setCashierToEdit(cashier)}
                        title="Editar nome e login do operador"
                        className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
                      >
                        <Edit className="w-4 h-4" />
                      </button>

                      {/* Ações: Redefinir Senha Segura */}
                      <button
                        type="button"
                        onClick={() => setCashierToResetPassword(cashier)}
                        title="Redefinição segura de senha com hash bcrypt"
                        className="p-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-700 dark:text-amber-400 transition-colors"
                      >
                        <KeyRound className="w-4 h-4" />
                      </button>

                      {/* Ações: Ativar / Desativar */}
                      <button
                        type="button"
                        onClick={() => handleToggleCashierStatus(cashier.id, cashier.isActive)}
                        title={cashier.isActive ? 'Desativar operador (revoga sessões)' : 'Ativar operador'}
                        className={`p-1.5 rounded-lg border text-xs transition-colors ${
                          cashier.isActive
                            ? 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-rose-500'
                            : 'bg-emerald-100 dark:bg-emerald-950 border-emerald-300 text-emerald-600 hover:bg-emerald-200'
                        }`}
                      >
                        <Power className="w-4 h-4" />
                      </button>

                      {/* Ações: Excluir */}
                      <button
                        type="button"
                        onClick={() => setCashierToDelete({ id: cashier.id, name: cashier.name })}
                        title="Excluir operador"
                        className="p-1.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* ABA 4: GESTÃO DE PRODUTOS & PREÇOS (CATÁLOGO DA LOJA)        */}
      {/* ============================================================ */}
      {activeTab === 'products' && (
        <div className="space-y-4 animate-fadeIn">
          {/* Barra Superior da Aba: Contador, Busca e Botão Novo Produto */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 shadow-sm">
            <div className="flex items-center gap-3 flex-1 min-w-[240px] max-w-md">
              <div className="relative w-full">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchProductTerm}
                  onChange={(e) => setSearchProductTerm(e.target.value)}
                  placeholder="Buscar produto por nome, código ou código de barras..."
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 mr-2">
                Total: <strong>{products.length}</strong> produtos
              </span>
              <button
                type="button"
                onClick={handleStartCreateProduct}
                className="touch-btn min-h-[38px] px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>+ Novo Produto</span>
              </button>
            </div>
          </div>

          {/* Formulário de Cadastro / Edição de Valores de Produto */}
          {isCreateProductOpen && (
            <form
              onSubmit={handleSaveProduct}
              className="p-4 sm:p-5 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-amber-300 dark:border-amber-800/80 space-y-4 animate-fadeIn shadow-lg"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-300 dark:border-slate-800">
                <span className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Package className="w-4 h-4" />
                  <span>{editingProduct ? 'Editar Valores do Produto' : 'Cadastrar Novo Produto'}</span>
                </span>
                <button
                  type="button"
                  onClick={handleCancelProductForm}
                  className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                >
                  Cancelar
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nome do Produto *
                  </label>
                  <input
                    type="text"
                    value={prodFormName}
                    onChange={(e) => setProdFormName(e.target.value)}
                    placeholder="Ex: Banana Prata ou Tomate Italiano"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Preço de Venda (R$) *
                  </label>
                  <input
                    type="text"
                    value={prodFormPrice}
                    onChange={(e) => setProdFormPrice(e.target.value)}
                    placeholder="Ex: 7.99 ou 12,50"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 font-mono"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Unidade de Medida
                  </label>
                  <select
                    value={prodFormUnit}
                    onChange={(e) => setProdFormUnit(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 font-semibold"
                  >
                    <option value="KG">KG (Quilo / Fracionado)</option>
                    <option value="UN">UN (Unidade)</option>
                    <option value="L">L (Litro)</option>
                    <option value="PACK">PACK (Fardo / Pacote)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Estoque Atual
                  </label>
                  <input
                    type="text"
                    value={prodFormStock}
                    onChange={(e) => setProdFormStock(e.target.value)}
                    placeholder="0"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Código de Barras / EAN (Opcional)
                  </label>
                  <input
                    type="text"
                    value={prodFormBarcode}
                    onChange={(e) => setProdFormBarcode(e.target.value)}
                    placeholder="Ex: 78910001"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>
                <div className="flex items-end justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleCancelProductForm}
                    className="touch-btn min-h-[38px] px-3.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingProduct}
                    className="touch-btn min-h-[38px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSubmittingProduct ? 'Salvando...' : editingProduct ? 'Salvar Alterações' : 'Cadastrar Produto'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Listagem de Produtos Cadastrados */}
          {loadingProducts ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 animate-pulse">
              Carregando catálogo de produtos...
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-900/60 rounded-2xl border border-slate-300 dark:border-slate-800">
              Nenhum produto encontrado com os filtros aplicados. Clique em "+ Novo Produto" para cadastrar.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredProducts.map((p) => {
                const priceFormatted = Number(p.price).toLocaleString('pt-BR', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                });

                return (
                  <div
                    key={p.id}
                    className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-300/80 dark:border-slate-800/80 flex flex-col justify-between gap-3 shadow-sm hover:border-amber-400/50 transition-all"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                            {p.name}
                          </h4>
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {p.barcode ? `Cód. Barras: ${p.barcode}` : p.code ? `Cód: ${p.code}` : 'Sem código'}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold font-mono bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-800 shrink-0">
                          {p.unit}
                        </span>
                      </div>

                      <div className="mt-3 flex items-center justify-between text-xs pt-2 border-t border-slate-200 dark:border-slate-800/80">
                        <div>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                            Preço de Venda
                          </span>
                          <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 font-mono">
                            R$ {priceFormatted}
                            <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400 ml-0.5">
                              /{p.unit}
                            </span>
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                            Estoque Atual
                          </span>
                          <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">
                            {Number(p.currentStock).toFixed(p.unit === 'KG' ? 3 : 0)} {p.unit}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => handleStartEditProduct(p)}
                        className="touch-btn px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-semibold flex items-center gap-1 transition-all"
                        title="Editar nome, preço e estoque"
                      >
                        <Edit className="w-3.5 h-3.5" />
                        <span>Editar Valores</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setProductToDelete({ id: p.id, name: p.name })}
                        className="p-1.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors"
                        title="Excluir produto do catálogo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* ABA: CADERNO DE FIADO                                        */}
      {/* ============================================================ */}
      {activeTab === 'receivables' && <ReceivablesManager token={token || null} />}

      {/* ============================================================ */}
      {/* MODAL: MOVIMENTAÇÕES DE CAIXA       */}
      {/* ============================================================ */}
      {selectedSessionMovements && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-300 dark:border-slate-800 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-500" />
                  <span>Movimentações da Sessão de Caixa</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Operador: <strong>{selectedSessionMovements.operator?.name}</strong> &bull;{' '}
                  Abertura: {new Date(selectedSessionMovements.openedAt).toLocaleDateString('pt-BR')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSessionMovements(null)}
                className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
              >
                Fechar
              </button>
            </div>

            {selectedSessionMovements.cashMovements.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Nenhum suprimento ou sangria registrado nesta sessão de caixa.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {selectedSessionMovements.cashMovements.map((mov) => {
                  const isSupply = mov.type === 'SUPPLY';
                  return (
                    <div
                      key={mov.id}
                      className="p-3 rounded-xl bg-slate-200/80 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-700 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`p-2 rounded-lg ${
                            isSupply
                              ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                              : 'bg-rose-500/20 text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isSupply ? (
                            <ArrowDownRight className="w-4 h-4" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4" />
                          )}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            {isSupply ? 'Suprimento (Entrada)' : 'Sangria (Retirada)'}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Motivo: {mov.reason}
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono">
                            {new Date(mov.createdAt).toLocaleTimeString('pt-BR')}
                          </p>
                        </div>
                      </div>
                      <p
                        className={`text-sm font-bold font-mono ${
                          isSupply
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isSupply ? `+${formatBRL(mov.amount)}` : `-${formatBRL(mov.amount)}`}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-4 pt-3 border-t border-slate-300 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedSessionMovements(null)}
                className="touch-btn px-4 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: EDITAR DADOS DO CAIXA                                 */}
      {/* ============================================================ */}
      <EditCashierModal
        isOpen={Boolean(cashierToEdit)}
        onClose={() => setCashierToEdit(null)}
        cashier={cashierToEdit}
        token={token}
        onCashierUpdated={(updated) => {
          setCashiers((prev) =>
            prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)),
          );
          setSuccess(`Dados do operador "${updated.name}" atualizados com sucesso!`);
          setCashierToEdit(null);
        }}
      />

      {/* ============================================================ */}
      {/* MODAL: REDEFINIÇÃO SEGURA DE SENHA                           */}
      {/* ============================================================ */}
      {cashierToResetPassword && (
        <ResetPasswordModal
          isOpen={Boolean(cashierToResetPassword)}
          onClose={() => setCashierToResetPassword(null)}
          userId={cashierToResetPassword.id}
          userName={cashierToResetPassword.name}
          userEmail={cashierToResetPassword.email}
          token={token}
          onSuccess={(msg) => {
            setSuccess(msg);
            setCashierToResetPassword(null);
          }}
        />
      )}

      {/* ============================================================ */}
      {/* MODAL: CONFIRMAR EXCLUSÃO DE CAIXA                           */}
      {/* ============================================================ */}
      <ConfirmDeleteModal
        isOpen={Boolean(cashierToDelete)}
        onClose={() => setCashierToDelete(null)}
        onConfirm={handleConfirmDeleteCashier}
        title="Confirmar Exclusão de Caixa"
        itemName={cashierToDelete?.name}
        itemType="Operador de Caixa"
        isDeleting={isDeletingCashier}
      />

      {/* ============================================================ */}
      {/* MODAL: CONFIRMAR EXCLUSÃO DE PRODUTO                         */}
      {/* ============================================================ */}
      <ConfirmDeleteModal
        isOpen={Boolean(productToDelete)}
        onClose={() => setProductToDelete(null)}
        onConfirm={handleConfirmDeleteProduct}
        title="Confirmar Exclusão de Produto"
        itemName={productToDelete?.name}
        itemType="Produto"
        isDeleting={isDeletingProduct}
      />
    </div>
  );
};

export default ManagerDashboard;
