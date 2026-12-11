import React, { useState, useEffect, useRef, useMemo } from 'react';
import { API_URL } from '../lib/session';
import Decimal from 'decimal.js';
import {
  CreditCard,
  Banknote,
  QrCode,
  BookOpen,
  Trash2,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Search,
  Plus,
  Minus,
  Receipt,
  RotateCcw,
  WifiOff,
  Unlock,
  X,
  UserCheck,
  ShoppingBag,
  UserPlus,
  Printer,
  Package,
} from 'lucide-react';
import { calcItemTotal, calcChange, formatBRL } from '../lib/calculations';
import { useRealtimeSync } from '../lib/realtime';
import { CreateCustomerModal } from './CreateCustomerModal';

export type ProductUnitType = 'KG' | 'UN' | 'L' | 'PACK';

export interface ProductCatalogItem {
  id: string;
  name: string;
  unit: ProductUnitType;
  price: number;
  category?: string;
  barcode?: string;
  code?: string;
  currentStock?: number;
}

export interface CartItem {
  id: string; // ID único da linha do carrinho
  productId: string;
  name: string;
  unit: ProductUnitType;
  quantity: Decimal;
  unitPrice: Decimal;
  totalPrice: Decimal;
  barcode?: string;
}

export type PaymentMethodCode = 'CASH' | 'PIX' | 'DEBIT_CARD' | 'CREDIT_CARD' | 'FIADO';

export interface CustomerOption {
  id: string;
  name: string;
  phone?: string;
  currentDebt?: number | string;
  creditLimit?: number | string;
}

export interface CashSessionInfo {
  id: string;
  status: 'OPEN' | 'CLOSED';
  initialFloat: number | string;
  expectedCash?: number | string;
  openedAt?: string;
  operator?: {
    id: string;
    name: string;
    email: string;
  };
}

export interface PosTerminalProps {
  token?: string;
  userName?: string;
  storeName?: string;
  onSaleCompleted?: (sale: any) => void;
  hideHeader?: boolean;
}

const DEFAULT_SAMPLE_PRODUCTS: ProductCatalogItem[] = [
  { id: 'prod-1', name: 'Banana Prata', unit: 'KG', price: 7.99, category: 'Hortifruti', barcode: '78910001' },
  { id: 'prod-2', name: 'Maçã Gala', unit: 'KG', price: 12.0, category: 'Hortifruti', barcode: '78910002' },
  { id: 'prod-3', name: 'Laranja Pera', unit: 'UN', price: 4.0, category: 'Hortifruti', barcode: '78910003' },
  { id: 'prod-4', name: 'Tomate Italiano', unit: 'KG', price: 8.5, category: 'Legumes', barcode: '78910004' },
  { id: 'prod-5', name: 'Batata Inglesa', unit: 'KG', price: 5.9, category: 'Legumes', barcode: '78910005' },
  { id: 'prod-6', name: 'Cebola Roxa', unit: 'KG', price: 6.8, category: 'Legumes', barcode: '78910006' },
  { id: 'prod-7', name: 'Pão Francês', unit: 'KG', price: 18.9, category: 'Padaria', barcode: '78910007' },
  { id: 'prod-8', name: 'Leite Integral 1L', unit: 'UN', price: 5.49, category: 'Laticínios', barcode: '78910008' },
  { id: 'prod-9', name: 'Arroz Tipo 1 5kg', unit: 'PACK', price: 29.9, category: 'Mercearia', barcode: '78910009' },
  { id: 'prod-10', name: 'Refrigerante 2L', unit: 'UN', price: 9.5, category: 'Bebidas', barcode: '78910010' },
];

const INITIAL_WEIGHT = '0.000';
const INITIAL_CASH_GIVEN = '';
const INITIAL_PAYMENT: PaymentMethodCode = 'CASH';

export const PosTerminal: React.FC<PosTerminalProps> = ({
  token,
  userName = 'Operador de Caixa',
  storeName = 'Comércio Fácil',
  onSaleCompleted,
  hideHeader = false,
}) => {
  // 1. Estado do Carrinho (Inicia estritamente zerado)
  const [items, setItems] = useState<CartItem[]>([]);

  // 2. Balança / Entrada Numérica e Pagamentos
  const [currentWeightInput, setCurrentWeightInput] = useState<string>(INITIAL_WEIGHT);
  const [cashGiven, setCashGiven] = useState<string>(INITIAL_CASH_GIVEN);
  const [selectedPayment, setSelectedPayment] = useState<PaymentMethodCode>(INITIAL_PAYMENT);
  const [discountInput, setDiscountInput] = useState<string>('');

  // 3. Catálogo de Produtos da Loja e Busca Rápida (inicia zerado para comércios reais)
  const [products, setProducts] = useState<ProductCatalogItem[]>(() => (!token ? DEFAULT_SAMPLE_PRODUCTS : []));
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('TODOS');
  const searchInputRef = useRef<HTMLInputElement>(null);

  // 3.1. Passo a Passo do Caixa: Seleção de Produto -> Informação de Quantidade
  const [selectedProductForQuantity, setSelectedProductForQuantity] = useState<ProductCatalogItem | null>(null);
  const [stepQuantity, setStepQuantity] = useState<string>('1');
  const quantityInputRef = useRef<HTMLInputElement>(null);

  // Foco e seleção automática do valor quando abrir o Passo 2 de Quantidade
  useEffect(() => {
    if (selectedProductForQuantity) {
      const timer = setTimeout(() => {
        quantityInputRef.current?.focus();
        quantityInputRef.current?.select();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [selectedProductForQuantity]);

  // 4. Clientes para Venda a Fiado
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [isCreateCustomerOpen, setIsCreateCustomerOpen] = useState<boolean>(false);

  // 5. Sessão de Caixa Atual (inicia fechado para novos comércios autenticados até validação da API)
  const [_cashSession, setCashSession] = useState<CashSessionInfo | null>(null);
  const [isCashOpen, setIsCashOpen] = useState<boolean>(() => (!token ? true : false));
  const [showOpenCashModal, setShowOpenCashModal] = useState<boolean>(false);
  const [initialFloatInput, setInitialFloatInput] = useState<string>('50.00');
  const [isOpeningCash, setIsOpeningCash] = useState<boolean>(false);

  // 6. Envio, Idempotência e Tratamento de Conexão
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [confirmedSale, setConfirmedSale] = useState<any | null>(null);
  const [connectionError, setConnectionError] = useState<{
    text: string;
    idempotencyKey: string;
    pendingPayload: any;
  } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);

  // Monitora conectividade do navegador
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Feedback automático some após 5s
  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 5000);
    return () => window.clearTimeout(t);
  }, [feedback]);

  // Carrega produtos da API
  const loadProducts = () => {
    if (!token) {
      setProducts(DEFAULT_SAMPLE_PRODUCTS);
      return;
    }
    fetch(`${API_URL}/products`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data)) {
          const formatted: ProductCatalogItem[] = data.map((p: any) => ({
            id: p.id,
            name: p.name,
            unit: (p.unit as ProductUnitType) || 'UN',
            price: Number(p.price) || 0,
            barcode: p.barcode,
            code: p.code,
            currentStock: p.currentStock !== undefined ? Number(p.currentStock) : undefined,
          }));
          setProducts(formatted);
        }
      })
      .catch(() => {
        // Mantém os produtos zerados caso haja erro de rede
      });
  };

  // Carrega status da sessão de caixa
  const checkCashStatus = () => {
    if (!token) return;
    fetch(`${API_URL}/cash/status`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setIsCashOpen(Boolean(data.isOpen));
          setCashSession(data.session || null);
        }
      })
      .catch(() => {});
  };

  // Carrega lista de clientes para modalidade FIADO
  const loadCustomers = () => {
    if (!token) return;
    fetch(`${API_URL}/receivables/customers`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data)) {
          setCustomers(data);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadProducts();
    checkCashStatus();
    loadCustomers();
  }, [token]);

  // Sincronização em tempo real (PROMPT 08)
  const { isConnected: isRealtimeConnected } = useRealtimeSync(token, {
    onStockUpdated: () => {
      loadProducts();
    },
    onProductCreated: () => {
      loadProducts();
    },
    onProductUpdated: () => {
      loadProducts();
    },
    onProductDeleted: () => {
      loadProducts();
    },
    onCashOpened: () => {
      checkCashStatus();
    },
    onCashClosed: () => {
      checkCashStatus();
    },
    onReconnect: () => {
      // Re-sincroniza autoritativamente via REST caso a rede tenha caído (Regra 11)
      loadProducts();
      checkCashStatus();
      loadCustomers();
    },
  });

  // Atalhos de Teclado Globais: F2 (Buscar), F4 (Concluir), ESC (Limpar/Cancelar)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Se estiver em modal de comprovante e pressionar Enter ou ESC, fecha comprovante
      if (confirmedSale && (e.key === 'Enter' || e.key === 'Escape')) {
        e.preventDefault();
        setConfirmedSale(null);
        return;
      }

      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === 'F4') {
        e.preventDefault();
        if (!isSubmitting) {
          handleCompleteSale();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (items.length > 0) {
          handleClearCart();
        } else {
          setCurrentWeightInput(INITIAL_WEIGHT);
          setSearchTerm('');
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  // Cálculos Financeiros com Decimal.js
  const subtotal = useMemo(() => {
    return items.reduce((acc, item) => acc.plus(item.totalPrice), new Decimal(0));
  }, [items]);

  const discount = useMemo(() => {
    const parsed = new Decimal(discountInput || 0);
    return parsed.greaterThan(0) ? parsed : new Decimal(0);
  }, [discountInput]);

  const total = useMemo(() => {
    const calculated = subtotal.minus(discount);
    return calculated.greaterThan(0) ? calculated : new Decimal(0);
  }, [subtotal, discount]);

  const change = useMemo(() => {
    return calcChange(total, cashGiven || 0);
  }, [total, cashGiven]);

  // Lista de Categorias Únicas
  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['TODOS', ...Array.from(set)];
  }, [products]);

  // Produtos Filtrados pela Busca ou Categoria
  const filteredProducts = useMemo(() => {
    return products.filter((prod) => {
      const matchesCategory = selectedCategory === 'TODOS' || prod.category === selectedCategory;
      if (!matchesCategory) return false;

      if (!searchTerm.trim()) return true;
      const lower = searchTerm.toLowerCase().trim();
      const nameMatch = prod.name.toLowerCase().includes(lower);
      const barcodeMatch = prod.barcode ? prod.barcode.toLowerCase().includes(lower) : false;
      const codeMatch = prod.code ? prod.code.toLowerCase().includes(lower) : false;
      return nameMatch || barcodeMatch || codeMatch;
    });
  }, [products, searchTerm, selectedCategory]);

  /** Zera completamente o caixa após confirmação adequada da venda */
  const resetTerminal = () => {
    setItems([]);
    setCurrentWeightInput(INITIAL_WEIGHT);
    setCashGiven(INITIAL_CASH_GIVEN);
    setDiscountInput('');
    setSelectedPayment(INITIAL_PAYMENT);
    setSelectedCustomerId('');
    setSearchTerm('');
    setConnectionError(null);
  };

  /** Passo 1 -> Passo 2: Seleção de produto para definir a quantidade */
  const handleSelectProductForQuantity = (product: ProductCatalogItem) => {
    setSelectedProductForQuantity(product);
    const typed = new Decimal(currentWeightInput || 0);
    if (typed.greaterThan(0)) {
      setStepQuantity(typed.toString());
    } else {
      setStepQuantity(product.unit === 'KG' || product.unit === 'L' ? '1.000' : '1');
    }
  };

  /** Passo 2 -> Cupom: Confirmação da quantidade informada para o produto */
  const handleConfirmProductQuantity = (product: ProductCatalogItem, quantityStr: string) => {
    const sanitized = quantityStr.replace(',', '.').trim();
    const val = parseFloat(sanitized);
    if (isNaN(val) || val <= 0) {
      setFeedback({ type: 'warning', text: 'Informe uma quantidade ou peso maior que zero.' });
      return;
    }

    const qty = new Decimal(val);
    const unitPrice = new Decimal(product.price);
    const totalPrice = calcItemTotal(qty, unitPrice);

    setItems((prev) => {
      // Se o mesmo produto já estiver no carrinho, agrupa caso seja unidade inteira (UN / PACK)
      const existingIndex = prev.findIndex((i) => i.productId === product.id && i.unitPrice.equals(unitPrice));
      if (existingIndex >= 0 && (product.unit === 'UN' || product.unit === 'PACK')) {
        const updated = [...prev];
        const existing = updated[existingIndex];
        const newQty = existing.quantity.plus(qty);
        updated[existingIndex] = {
          ...existing,
          quantity: newQty,
          totalPrice: calcItemTotal(newQty, unitPrice),
        };
        return updated;
      }

      // Caso contrário, adiciona nova linha com identificador único
      return [
        ...prev,
        {
          id: `${product.id}-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          productId: product.id,
          name: product.name,
          unit: product.unit,
          quantity: qty,
          unitPrice,
          totalPrice,
          barcode: product.barcode,
        },
      ];
    });

    // Zera estados e retorna o foco para o Passo 1
    setSelectedProductForQuantity(null);
    setCurrentWeightInput(INITIAL_WEIGHT);
    setSearchTerm('');
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 50);
  };

  /** Cancelar a etapa de quantidade e voltar para a seleção de produtos */
  const handleCancelProductQuantity = () => {
    setSelectedProductForQuantity(null);
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 50);
  };

  /** Teclado virtual touch no Passo 2 */
  const handleStepKeypadPress = (val: string) => {
    if (val === 'C') {
      setStepQuantity('');
      return;
    }
    if (val === 'BACKSPACE') {
      setStepQuantity((prev) => prev.slice(0, -1));
      return;
    }
    if (val === '.' || val === ',') {
      if (!stepQuantity.includes('.') && !stepQuantity.includes(',')) {
        setStepQuantity((prev) => (prev ? prev + '.' : '0.'));
      }
      return;
    }
    setStepQuantity((prev) => (prev === '0' ? val : prev + val));
  };

  /** Cálculo em tempo real do subtotal do produto selecionado no Passo 2 */
  const stepSubtotal = useMemo(() => {
    if (!selectedProductForQuantity) return '0,00';
    try {
      const sanitized = stepQuantity.replace(',', '.').trim();
      const num = parseFloat(sanitized);
      if (isNaN(num) || num <= 0) return '0,00';
      const itemTot = new Decimal(num).times(selectedProductForQuantity.price);
      return formatBRL(itemTot.toNumber());
    } catch {
      return '0,00';
    }
  }, [selectedProductForQuantity, stepQuantity]);

  /** Ponto de entrada padrão: ativa o Passo 2 de quantidade */
  const handleAddProduct = (product: ProductCatalogItem) => {
    handleSelectProductForQuantity(product);
  };

  /** Altera a quantidade de um item diretamente no carrinho */
  const handleUpdateItemQuantity = (cartItemId: string, newQuantityStr: string) => {
    const val = parseFloat(newQuantityStr);
    if (isNaN(val) || val <= 0) {
      handleRemoveItem(cartItemId);
      return;
    }

    const newQty = new Decimal(val);
    setItems((prev) =>
      prev.map((item) => {
        if (item.id === cartItemId) {
          return {
            ...item,
            quantity: newQty,
            totalPrice: calcItemTotal(newQty, item.unitPrice),
          };
        }
        return item;
      }),
    );
  };

  /** Incrementa ou decrementa a quantidade no carrinho */
  const handleStepQuantity = (cartItemId: string, step: number) => {
    setItems((prev) =>
      prev
        .map((item) => {
          if (item.id === cartItemId) {
            const stepDecimal = new Decimal(item.unit === 'KG' || item.unit === 'L' ? (step > 0 ? 0.25 : -0.25) : step);
            const newQty = item.quantity.plus(stepDecimal);
            if (newQty.lessThanOrEqualTo(0)) {
              return null; // será filtrado
            }
            return {
              ...item,
              quantity: newQty,
              totalPrice: calcItemTotal(newQty, item.unitPrice),
            };
          }
          return item;
        })
        .filter((item): item is CartItem => item !== null),
    );
  };

  const handleRemoveItem = (cartItemId: string) => {
    setItems((prev) => prev.filter((item) => item.id !== cartItemId));
  };

  const handleClearCart = () => {
    if (items.length === 0) return;
    if (window.confirm('Deseja realmente cancelar e limpar todos os itens deste cupom?')) {
      resetTerminal();
      setFeedback({ type: 'warning', text: 'Cupom cancelado e terminal zerado.' });
    }
  };

  /** Teclado Touch de Pesagem / Quantidade */
  const handleKeypadPress = (val: string) => {
    if (val === 'C') {
      setCurrentWeightInput(INITIAL_WEIGHT);
      return;
    }
    if (val === '.') {
      if (!currentWeightInput.includes('.')) {
        setCurrentWeightInput(currentWeightInput + '.');
      }
      return;
    }
    if (currentWeightInput === '0.000' || currentWeightInput === '0') {
      setCurrentWeightInput(val);
    } else {
      setCurrentWeightInput(currentWeightInput + val);
    }
  };

  /** Submissão de busca por leitor de código de barras ou nome ao apertar Enter */
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;

    // Busca produto com código de barras exato
    const exactBarcode = products.find((p) => p.barcode === searchTerm.trim() || p.code === searchTerm.trim());
    if (exactBarcode) {
      handleAddProduct(exactBarcode);
      return;
    }

    // Se houver apenas 1 resultado filtrado, lança automaticamente
    if (filteredProducts.length === 1) {
      handleAddProduct(filteredProducts[0]);
      return;
    }

    // Caso haja múltiplos, mantém no campo para o operador escolher na grade
  };

  /** Abertura da Sessão de Caixa */
  const handleOpenCashSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setIsCashOpen(true);
      setShowOpenCashModal(false);
      return;
    }

    const floatVal = parseFloat(initialFloatInput);
    if (isNaN(floatVal) || floatVal <= 0) {
      setFeedback({ type: 'error', text: 'Informe um fundo de troco inicial maior que zero.' });
      return;
    }

    setIsOpeningCash(true);
    try {
      const res = await fetch(`${API_URL}/cash/open`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          initialFloat: floatVal,
          notes: 'Abertura operacional do caixa',
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Erro ao abrir caixa');
      }

      const sessionData = await res.json();
      setCashSession(sessionData);
      setIsCashOpen(true);
      setShowOpenCashModal(false);
      setFeedback({
        type: 'success',
        text: `Caixa aberto com sucesso! Fundo inicial: ${formatBRL(floatVal)}`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Falha na comunicação ao abrir caixa.' });
    } finally {
      setIsOpeningCash(false);
    }
  };

  /** Conclusão Segura da Venda com Proteção de Duplo Envio e Tratamento de Conexão */
  const handleCompleteSale = async (existingIdempotencyKey?: string) => {
    // 1. Validações preliminares no cliente
    if (items.length === 0) {
      setFeedback({ type: 'warning', text: 'Lance ao menos um produto no cupom antes de concluir.' });
      return;
    }

    if (!isCashOpen) {
      setShowOpenCashModal(true);
      setFeedback({ type: 'warning', text: 'Abra a sessão de caixa com fundo de troco para realizar vendas.' });
      return;
    }

    const effectiveCash = cashGiven && cashGiven.trim().length > 0 ? new Decimal(cashGiven) : total;
    const currentChange = effectiveCash.minus(total);

    if (selectedPayment === 'CASH' && currentChange.lessThan(0)) {
      setFeedback({
        type: 'warning',
        text: `Montante em dinheiro insuficiente. Faltam ${formatBRL(currentChange.abs())}.`,
      });
      return;
    }

    if (selectedPayment === 'FIADO' && !selectedCustomerId) {
      setFeedback({
        type: 'warning',
        text: 'Selecione o cliente para venda na modalidade Fiado (Caderno Digital).',
      });
      return;
    }

    // 2. Proteção contra duplo clique e reenvio concorrente
    if (isSubmitting) return;
    setIsSubmitting(true);
    setConnectionError(null);

    // Chave de idempotência única por transação comercial
    const idempotencyKey =
      existingIdempotencyKey ||
      `sale-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    // Monta o payload financeiro
    const payload = {
      items: items.map((i) => ({
        productId: i.productId,
        quantity: i.quantity.toNumber(),
      })),
      payments: [
        {
          method: selectedPayment,
          amount: total.toNumber(),
        },
      ],
      customerId: selectedPayment === 'FIADO' ? selectedCustomerId : undefined,
      discount: discount.greaterThan(0) ? discount.toNumber() : undefined,
      idempotencyKey,
    };

    // Caso não haja token configurado (modo offline/demonstração autônoma)
    if (!token) {
      window.setTimeout(() => {
        const mockSale = {
          id: `local-${Date.now()}`,
          saleNumber: Math.floor(100 + Math.random() * 900),
          createdAt: new Date().toISOString(),
          subtotal: subtotal.toNumber(),
          discount: discount.toNumber(),
          total: total.toNumber(),
          payments: [{ method: selectedPayment, amount: total.toNumber() }],
          items: items.map((i) => ({
            name: i.name,
            quantity: i.quantity.toNumber(),
            unit: i.unit,
            unitPrice: i.unitPrice.toNumber(),
            totalPrice: i.totalPrice.toNumber(),
          })),
          changeGiven: selectedPayment === 'CASH' ? currentChange.toNumber() : 0,
          cashGiven: selectedPayment === 'CASH' ? effectiveCash.toNumber() : undefined,
          operator: { name: userName },
        };

        // Zera o carrinho SOMENTE após confirmação adequada
        resetTerminal();
        setConfirmedSale(mockSale);
        setIsSubmitting(false);
        if (onSaleCompleted) onSaleCompleted(mockSale);
      }, 300);
      return;
    }

    try {
      const response = await fetch(`${API_URL}/sales`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Erro no servidor (código ${response.status})`);
      }

      const registeredSale = await response.json();

      // REGRA: Limpar o carrinho SOMENTE após o resultado adequado da operação
      resetTerminal();
      setConfirmedSale({
        ...registeredSale,
        operator: registeredSale.operator || { name: userName },
        changeGiven: selectedPayment === 'CASH' ? currentChange.toNumber() : 0,
        cashGiven: selectedPayment === 'CASH' ? effectiveCash.toNumber() : undefined,
      });

      setFeedback({
        type: 'success',
        text: `Venda #${registeredSale.saleNumber} concluída com sucesso!`,
      });

      if (onSaleCompleted) onSaleCompleted(registeredSale);
    } catch (err: any) {
      // REGRA CRÍTICA: Tratamento seguro de falhas de rede.
      // NÃO presumir que uma venda falhou só porque a resposta da rede não chegou.
      // O carrinho é mantido INTACTO.
      const isNetworkError =
        err.name === 'TypeError' ||
        !navigator.onLine ||
        err.message.includes('Failed to fetch') ||
        err.message.includes('NetworkError');

      if (isNetworkError) {
        setConnectionError({
          text: 'Falha na resposta do servidor. A venda pode ter sido processada. O carrinho foi mantido intacto.',
          idempotencyKey,
          pendingPayload: payload,
        });
      } else {
        setFeedback({
          type: 'error',
          text: err.message || 'Falha ao confirmar a operação de venda no servidor.',
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  /** Verifica com o servidor se a venda com a chave de idempotência foi gravada */
  const handleVerifyPendingSale = async () => {
    if (!connectionError || !token) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/sales/idempotency/${connectionError.idempotencyKey}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        const existingSale = await res.json();
        if (existingSale && existingSale.id) {
          // A venda FOI gravada com sucesso no servidor!
          resetTerminal();
          setConfirmedSale({
            ...existingSale,
            operator: existingSale.operator || { name: userName },
          });
          setFeedback({
            type: 'success',
            text: `Venda #${existingSale.saleNumber} confirmada no servidor!`,
          });
          return;
        }
      }

      // Se não encontrou, informa ao operador que pode reenviar
      setFeedback({
        type: 'warning',
        text: 'A venda ainda não foi registrada no servidor. Você pode reenviar com segurança.',
      });
    } catch {
      setFeedback({
        type: 'error',
        text: 'Ainda sem conexão com o servidor. Verifique o Wi-Fi ou cabo de rede.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Barra Superior do Terminal: Identificação do Caixa, Operador e Status */}
      {!hideHeader && (
        <div className="glass-panel rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg border border-slate-700/40 text-white">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-400/20 to-blue-600/30 border border-sky-400/40 flex items-center justify-center text-sky-300 font-bold shadow-md">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-mono text-xs font-bold text-white tracking-wide uppercase">
                  Frente de Caixa 01
                </span>
                {isCashOpen ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-emerald-300 bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-800">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                    CAIXA ABERTO
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-amber-300 bg-amber-950/60 px-2 py-0.5 rounded-full border border-amber-800">
                    CAIXA FECHADO
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 flex items-center gap-1 mt-0.5">
                <UserCheck className="w-3.5 h-3.5 text-sky-400" />
                <span>Operador: <strong className="text-white">{userName}</strong></span>
                <span className="text-slate-500">•</span>
                <span className="text-slate-300">{storeName}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {/* Status de Conexão com a Rede e Sincronização em Tempo Real */}
            <div
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-medium border ${
                isRealtimeConnected && isOnline
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : isOnline
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                  : 'bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border-rose-300 dark:border-rose-800'
              }`}
              title={
                isRealtimeConnected && isOnline
                  ? 'Conectado e sincronizado em tempo real'
                  : isOnline
                  ? 'Conectando ao canal em tempo real...'
                  : 'Terminal offline'
              }
            >
              {isOnline ? (
                <span
                  className={`w-2 h-2 rounded-full ${
                    isRealtimeConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
                />
              ) : (
                <WifiOff className="w-3.5 h-3.5" />
              )}
              <span>
                {isRealtimeConnected && isOnline
                  ? 'TEMPO REAL'
                  : isOnline
                  ? 'ONLINE'
                  : 'OFFLINE'}
              </span>
            </div>

            {/* Botão de Abertura quando fechado */}
            {!isCashOpen && (
              <button
                type="button"
                onClick={() => setShowOpenCashModal(true)}
                className="touch-btn min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>Abrir Caixa</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Alerta de Caixa Fechado quando o card superior estiver oculto */}
      {hideHeader && !isCashOpen && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-center justify-between gap-2 shadow-sm animate-fadeIn">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span><strong>Caixa Fechado:</strong> Abra o caixa para iniciar o registro de vendas.</span>
          </div>
          <button
            type="button"
            onClick={() => setShowOpenCashModal(true)}
            className="touch-btn min-h-[34px] px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>Abrir Caixa</span>
          </button>
        </div>
      )}

      {/* Alerta de Conexão Interrompida — Carrinho Preservado */}
      {connectionError && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-fadeIn"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <p className="font-bold text-sm">Atenção com a Conexão</p>
              <p className="text-amber-800 dark:text-amber-300">{connectionError.text}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
            <button
              type="button"
              onClick={handleVerifyPendingSale}
              disabled={isSubmitting}
              className="touch-btn px-3 py-2 rounded-xl bg-amber-200 dark:bg-amber-900 hover:bg-amber-300 text-amber-950 dark:text-amber-100 font-bold text-xs flex items-center gap-1.5 active:scale-95 transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Verificar Status</span>
            </button>
            <button
              type="button"
              onClick={() => handleCompleteSale(connectionError.idempotencyKey)}
              disabled={isSubmitting}
              className="touch-btn px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
            >
              <span>Reenviar Venda</span>
            </button>
          </div>
        </div>
      )}

      {/* Indicador Visual de Passo a Passo da Venda no Caixa */}
      <div className="glass-panel rounded-2xl px-4 py-2.5 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shadow-sm text-xs font-mono">
        <div className="flex items-center gap-2 sm:gap-4 overflow-x-auto w-full">
          {/* Passo 1 */}
          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all ${
              !selectedProductForQuantity
                ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300 font-bold border border-sky-500/40'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                !selectedProductForQuantity
                  ? 'bg-sky-500 text-white'
                  : 'bg-emerald-500 text-white'
              }`}
            >
              {!selectedProductForQuantity ? '1' : '✓'}
            </span>
            <span className="whitespace-nowrap">Passo 1: Selecionar Produto</span>
          </div>

          <div className="text-slate-300 dark:text-slate-700 hidden sm:block">──▶</div>

          {/* Passo 2 */}
          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all ${
              selectedProductForQuantity
                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 font-bold border border-amber-500/40 shadow-sm animate-pulse'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                selectedProductForQuantity
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
              }`}
            >
              2
            </span>
            <span className="whitespace-nowrap">Passo 2: Informar Quantidade / Peso</span>
          </div>

          <div className="text-slate-300 dark:text-slate-700 hidden sm:block">──▶</div>

          {/* Passo 3 */}
          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all ${
              items.length > 0 && !selectedProductForQuantity
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-bold border border-emerald-500/30'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                items.length > 0 && !selectedProductForQuantity
                  ? 'bg-emerald-500 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
              }`}
            >
              3
            </span>
            <span className="whitespace-nowrap">Passo 3: Pagamento e Conclusão</span>
          </div>
        </div>
      </div>

      {/* Layout Principal: 2 Colunas (Catálogo e Pesagem / Cupom e Pagamento) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* COLUNA ESQUERDA: Pesquisa Rápida de Produtos + Grade + Teclado de Pesagem */}
        <div className="lg:col-span-7 flex flex-col space-y-4">
          {/* Card do Catálogo de Produtos Rápidos com Busca Integrada */}
          <div className="glass-card rounded-2xl p-4 shadow-lg border border-slate-200 dark:border-slate-700/40 text-slate-900 dark:text-white">
            {/* Campo de Busca Rápida [F2] e Leitor de Código de Barras */}
            <form onSubmit={handleSearchSubmit} className="mb-3">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar por nome, código ou bipar leitor de código de barras... [F2]"
                  className="w-full bg-slate-100 dark:bg-[#070d19]/90 border border-slate-300 dark:border-slate-700/60 rounded-xl pl-9 pr-14 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-500 transition-colors"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-600 dark:text-slate-300 bg-slate-200 dark:bg-[#0f1a2e] px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700/60">
                  F2
                </span>
              </div>
            </form>

            {/* Filtro por Categorias */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-3 scrollbar-none">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    selectedCategory === cat
                      ? 'btn-steel'
                      : 'btn-charcoal'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Grade de Produtos Touch-Ready */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-h-[320px] overflow-y-auto pr-1">
              {products.length === 0 ? (
                <div className="col-span-full py-8 text-center text-slate-400 dark:text-slate-500 text-xs flex flex-col items-center justify-center gap-2">
                  <Package className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                  <p className="font-bold text-slate-600 dark:text-slate-400">Nenhum produto cadastrado neste comércio</p>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 max-w-sm">
                    Cadastre os produtos e preços no Painel Gerencial (aba 'Produtos & Preços') para iniciar as operações de venda.
                  </p>
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="col-span-full py-8 text-center text-slate-400 text-xs">
                  Nenhum produto encontrado com o termo "{searchTerm}".
                </div>
              ) : (
                filteredProducts.map((prod) => (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => handleAddProduct(prod)}
                    className="touch-btn min-h-[76px] p-2.5 bg-slate-50 hover:bg-sky-50/60 dark:bg-[#0c182c]/80 dark:hover:bg-[#13243f] border border-slate-200 hover:border-sky-400/50 dark:border-slate-700/60 dark:hover:border-sky-400/50 rounded-xl text-left flex flex-col justify-between transition-all group shadow-sm active:scale-95"
                  >
                    <div className="w-full flex justify-between items-start">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-emerald-700 dark:group-hover:text-emerald-300 line-clamp-1">
                        {prod.name}
                      </span>
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-bold ${
                          prod.unit === 'KG'
                            ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {prod.unit}
                      </span>
                    </div>
                    <div className="text-xs sm:text-sm font-black text-emerald-600 dark:text-emerald-400 font-mono mt-1">
                      {formatBRL(prod.price)}
                      <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">/{prod.unit}</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Card do Teclado de Pesagem / Quantidade */}
          <div className="bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-4 shadow-sm transition-colors">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Teclado de Pesagem / Quantidade
              </span>
              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Balança Digital Pronta</span>
            </div>

            {/* Visor de Peso ou Quantidade */}
            <div className="bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl p-3 flex justify-between items-center mb-3">
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">PESO OU QUANTIDADE:</span>
              <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono tracking-wider">
                {currentWeightInput} <span className="text-sm text-slate-500 dark:text-slate-400">kg/un</span>
              </span>
            </div>

            {/* Teclado Numérico Virtual Touch-Ready (mínimo 48px) */}
            <div className="grid grid-cols-3 gap-2">
              {['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.', 'C'].map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleKeypadPress(key)}
                  className={`touch-btn min-h-[48px] rounded-xl font-mono text-lg font-bold transition-all ${
                    key === 'C'
                      ? 'bg-rose-100 dark:bg-rose-950/50 hover:bg-rose-200 dark:hover:bg-rose-900/60 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 active:scale-95'
                      : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-300/80 dark:hover:bg-slate-700/80 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 active:scale-95'
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* COLUNA DIREITA: Cupom Digital do PDV + Modalidade de Pagamento + Finalização */}
        <div className="lg:col-span-5 flex flex-col space-y-4">
          <div className="glass-panel rounded-2xl p-4 flex flex-col flex-grow shadow-lg border border-slate-200 dark:border-slate-700/40 text-slate-900 dark:text-white">
            {/* Cabeçalho do Cupom Digital */}
            <div className="bg-slate-50 dark:bg-[#070d19]/80 border border-slate-200 dark:border-slate-700/50 rounded-xl p-3 mb-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700/60 pb-2 mb-2">
                <span className="font-mono text-xs font-bold text-sky-600 dark:text-sky-400 tracking-wide flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5" />
                  <span>CUPOM FISCAL / VENDA</span>
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {items.length} {items.length === 1 ? 'item' : 'itens'}
                </span>
              </div>

              {/* Lista de Itens no Cupom */}
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {items.length === 0 ? (
                  <div className="text-center py-8 text-slate-500 text-xs">Nenhum produto lançado no caixa</div>
                ) : (
                  items.map((item) => (
                    <div
                      key={item.id}
                      className="flex justify-between items-center text-xs font-mono text-slate-800 dark:text-slate-200 group py-1.5 border-b border-slate-300/60 dark:border-slate-900 last:border-none"
                    >
                      <div className="flex-1 truncate pr-2">
                        <div className="font-bold truncate">• {item.name}</div>
                        <div className="text-slate-500 dark:text-slate-400 text-[11px] flex items-center gap-1 mt-0.5">
                          {/* Controles de Quantidade Rápida no Próprio Item */}
                          <button
                            type="button"
                            onClick={() => handleStepQuantity(item.id, -1)}
                            className="w-4 h-4 rounded bg-slate-200 dark:bg-slate-800 flex items-center justify-center hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
                            title="Diminuir quantidade"
                          >
                            <Minus className="w-2.5 h-2.5" />
                          </button>
                          <input
                            type="number"
                            step={item.unit === 'KG' || item.unit === 'L' ? '0.001' : '1'}
                            min="0.001"
                            value={item.quantity.toString()}
                            onChange={(e) => handleUpdateItemQuantity(item.id, e.target.value)}
                            className="w-16 bg-slate-200/80 dark:bg-slate-850 px-1 py-0.5 rounded text-center text-[11px] font-bold text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 focus:outline-none focus:border-emerald-500"
                          />
                          <button
                            type="button"
                            onClick={() => handleStepQuantity(item.id, 1)}
                            className="w-4 h-4 rounded bg-slate-200 dark:bg-slate-800 flex items-center justify-center hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
                            title="Aumentar quantidade"
                          >
                            <Plus className="w-2.5 h-2.5" />
                          </button>
                          <span>{item.unit.toLowerCase()} × {item.unitPrice.toFixed(2)}</span>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2 shrink-0">
                        <span className="font-black text-emerald-600 dark:text-emerald-400">{formatBRL(item.totalPrice)}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.id)}
                          className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1 transition-colors"
                          title="Remover item do cupom"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Subtotal, Desconto e Total Geral */}
              <div className="border-t border-slate-300 dark:border-slate-800 pt-3 mt-2 space-y-1.5">
                <div className="flex justify-between items-center text-xs font-mono text-slate-600 dark:text-slate-400">
                  <span>Subtotal:</span>
                  <span>{formatBRL(subtotal)}</span>
                </div>

                {/* Desconto Opcional */}
                <div className="flex justify-between items-center text-xs font-mono">
                  <span className="text-slate-500 dark:text-slate-400">Desconto (R$):</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    placeholder="0,00"
                    className="w-20 bg-slate-200/80 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-1.5 py-0.5 text-right text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="border-t border-slate-300 dark:border-slate-800 pt-2 flex justify-between items-end">
                  <div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wider block font-bold">
                      TOTAL DA VENDA
                    </span>
                    <span className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                      {formatBRL(total)}
                    </span>
                  </div>

                  {selectedPayment === 'CASH' && (
                    <div className="text-right">
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block font-bold">
                        TROCO (R$ {cashGiven || '0.00'})
                      </span>
                      <span
                        className={`text-xl font-black font-mono ${
                          change.greaterThanOrEqualTo(0) ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {change.greaterThanOrEqualTo(0) ? formatBRL(change) : 'Falta R$ ' + change.abs().toFixed(2)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Modalidades de Pagamento Permitidas */}
            <div className="mb-3">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                Meio de Pagamento
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedPayment('CASH')}
                  className={`touch-btn min-h-[44px] rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-all ${
                    selectedPayment === 'CASH'
                      ? 'bg-emerald-600 border-emerald-500 text-white shadow-md'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 hover:bg-slate-300/80 dark:hover:bg-slate-700'
                  }`}
                >
                  <Banknote className="w-3.5 h-3.5" />
                  <span>Dinheiro</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedPayment('PIX')}
                  className={`touch-btn min-h-[44px] rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-all ${
                    selectedPayment === 'PIX'
                      ? 'bg-teal-600 border-teal-500 text-white shadow-md'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 hover:bg-slate-300/80 dark:hover:bg-slate-700'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>PIX</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedPayment('DEBIT_CARD')}
                  className={`touch-btn min-h-[44px] rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-all ${
                    selectedPayment === 'DEBIT_CARD'
                      ? 'bg-blue-600 border-blue-500 text-white shadow-md'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 hover:bg-slate-300/80 dark:hover:bg-slate-700'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Débito</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedPayment('CREDIT_CARD')}
                  className={`touch-btn min-h-[44px] rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-all ${
                    selectedPayment === 'CREDIT_CARD'
                      ? 'bg-indigo-600 border-indigo-500 text-white shadow-md'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 hover:bg-slate-300/80 dark:hover:bg-slate-700'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Crédito</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedPayment('FIADO')}
                  className={`touch-btn min-h-[44px] rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 col-span-2 sm:col-span-1 transition-all ${
                    selectedPayment === 'FIADO'
                      ? 'bg-amber-600 border-amber-500 text-white shadow-md'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 hover:bg-slate-300/80 dark:hover:bg-slate-700'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Fiado</span>
                </button>
              </div>
            </div>

            {/* Valor Entregue em Dinheiro (Quando selecionado CASH) */}
            {selectedPayment === 'CASH' && (
              <div className="mb-3 animate-fadeIn">
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                  Montante Entregue pelo Cliente (R$)
                </label>
                <div className="grid grid-cols-4 gap-2 mb-2">
                  {['10.00', '20.00', '50.00', '100.00'].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setCashGiven(val)}
                      className={`touch-btn min-h-[38px] rounded-xl text-xs font-mono font-bold border transition-colors ${
                        cashGiven === val
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 hover:bg-slate-300/80 dark:hover:bg-slate-700'
                      }`}
                    >
                      R$ {val}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCashGiven(total.toFixed(2))}
                    className="touch-btn min-h-[38px] rounded-xl text-xs font-mono font-bold bg-slate-100 dark:bg-slate-800 hover:bg-emerald-100 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700"
                  >
                    Valor Exato ({formatBRL(total)})
                  </button>
                  <input
                    type="text"
                    value={cashGiven}
                    onChange={(e) => setCashGiven(e.target.value)}
                    placeholder="Outro valor..."
                    className="bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 text-center text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            )}

            {/* Seleção de Cliente para Modalidade FIADO */}
            {selectedPayment === 'FIADO' && (
              <div className="mb-3 animate-fadeIn">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                    Cliente do Caderno Digital (Obrigatório)
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsCreateCustomerOpen(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 underline"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>+ Novo Cliente</span>
                  </button>
                </div>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-amber-300 dark:border-amber-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="">Selecione um cliente cadastrado...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''} — Saldo Devedor: {formatBRL(c.currentDebt || 0)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Feedback da Operação */}
            {feedback && (
              <div
                role="status"
                className={`mb-3 p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 animate-fadeIn ${
                  feedback.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                    : feedback.type === 'warning'
                    ? 'bg-amber-500/10 border-amber-500/40 text-amber-800 dark:text-amber-300'
                    : 'bg-rose-500/10 border-rose-500/40 text-rose-800 dark:text-rose-300'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            {/* Botões Finais de Ação Touch-Ready */}
            <div className="grid grid-cols-2 gap-2 mt-auto">
              <button
                type="button"
                onClick={handleClearCart}
                disabled={isSubmitting}
                className="touch-btn min-h-[50px] rounded-xl btn-charcoal font-bold text-xs active:scale-95 transition-all disabled:opacity-50"
              >
                Cancelar [ESC]
              </button>
              <button
                type="button"
                onClick={() => handleCompleteSale()}
                disabled={isSubmitting || items.length === 0}
                className="touch-btn min-h-[50px] rounded-xl btn-steel text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-sky-500/25 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>{isSubmitting ? 'Processando...' : 'Concluir [F4]'}</span>
                <ArrowRight className="w-4 h-4 text-white" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* MODAL 1: Comprovante e Identificação da Venda Concluída */}
      {confirmedSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="text-center space-y-1.5">
              <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                Venda Concluída com Sucesso!
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Identificação do Cupom Fiscal Não-Registrado
              </p>
            </div>

            {/* Detalhes da Venda */}
            <div id="thermal-receipt" className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 font-mono text-xs space-y-2">
              <div className="flex justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <span className="text-slate-500">CUPOM / VENDA:</span>
                <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">
                  #{confirmedSale.saleNumber || confirmedSale.id?.slice(0, 8)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Operador:</span>
                <span className="font-bold">{confirmedSale.operator?.name || userName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Data/Hora:</span>
                <span>{new Date(confirmedSale.createdAt || Date.now()).toLocaleTimeString('pt-BR')}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 dark:border-slate-800 pt-2 text-sm font-black">
                <span>TOTAL PAGO:</span>
                <span className="text-slate-900 dark:text-white">{formatBRL(confirmedSale.total)}</span>
              </div>
              {confirmedSale.changeGiven > 0 && (
                <div className="flex justify-between text-emerald-600 font-bold">
                  <span>TROCO DEVOLVIDO:</span>
                  <span>{formatBRL(confirmedSale.changeGiven)}</span>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="touch-btn flex-1 min-h-[48px] rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 active:scale-95 transition-all shadow-sm border border-slate-300 dark:border-slate-700"
              >
                <Printer className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>Imprimir Cupom</span>
              </button>
              <button
              type="button"
              onClick={() => setConfirmedSale(null)}
              autoFocus
              className="touch-btn flex-1 min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider active:scale-95 transition-all shadow-md"
            >
              Próxima Venda [Enter]
            </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Abertura de Sessão de Caixa */}
      {showOpenCashModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-300 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Unlock className="w-5 h-5 text-amber-500" />
                <h3 className="text-base font-black text-slate-900 dark:text-white">Abertura de Caixa</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowOpenCashModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">
              Informe o fundo de troco inicial para abrir o caixa e começar a realizar vendas.
            </p>

            <form onSubmit={handleOpenCashSession} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                  Fundo de Troco Inicial (R$)
                </label>
                <div className="grid grid-cols-4 gap-2 mb-2">
                  {['30.00', '50.00', '100.00', '200.00'].map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setInitialFloatInput(f)}
                      className={`touch-btn min-h-[38px] rounded-xl text-xs font-mono font-bold border transition-colors ${
                        initialFloatInput === f
                          ? 'bg-amber-500 border-amber-600 text-slate-950'
                          : 'bg-slate-200/80 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300'
                      }`}
                    >
                      R$ {f}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={initialFloatInput}
                  onChange={(e) => setInitialFloatInput(e.target.value)}
                  className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2.5 text-center text-sm font-mono font-black text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowOpenCashModal(false)}
                  className="touch-btn px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isOpeningCash}
                  className="touch-btn px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider shadow-md"
                >
                  {isOpeningCash ? 'Abrindo...' : 'Confirmar Abertura'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PASSO 2: Informar Quantidade do Produto Selecionado */}
      {selectedProductForQuantity && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="step2-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn"
        >
          <div className="relative w-full max-w-lg bg-white dark:bg-[#0c182c] border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl p-5 sm:p-6 text-slate-900 dark:text-white flex flex-col space-y-4">
            {/* Cabeçalho do Modal */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[11px] font-mono font-bold border border-amber-500/40">
                  PASSO 2 DE 2
                </span>
                <h3 id="step2-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                  Informar Quantidade
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCancelProductQuantity}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors"
                title="Cancelar (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Cartão de Destaque do Produto Selecionado */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-sky-500/10 to-blue-500/10 border border-sky-500/30 flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-sky-600 dark:text-sky-400 font-bold block">
                  Produto Selecionado
                </span>
                <h4 className="text-lg font-black text-slate-900 dark:text-white">
                  {selectedProductForQuantity.name}
                </h4>
                <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {selectedProductForQuantity.category && (
                    <span>{selectedProductForQuantity.category} &bull;</span>
                  )}
                  <span>Código: {selectedProductForQuantity.code || selectedProductForQuantity.barcode || 'N/A'}</span>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block">
                  Preço Unitário
                </span>
                <span className="text-base sm:text-lg font-black text-emerald-600 dark:text-emerald-400 font-mono">
                  {formatBRL(selectedProductForQuantity.price)}
                </span>
                <span className="text-xs text-slate-500 block">/{selectedProductForQuantity.unit}</span>
              </div>
            </div>

            {/* Formulário de Quantidade */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleConfirmProductQuantity(selectedProductForQuantity, stepQuantity);
              }}
              className="space-y-4"
            >
              {/* Visor e Input de Quantidade */}
              <div>
                <label htmlFor="step-quantity-input" className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase font-mono mb-1.5">
                  {selectedProductForQuantity.unit === 'KG' || selectedProductForQuantity.unit === 'L'
                    ? 'Peso / Quantidade Fracionada:'
                    : 'Quantidade:'}
                </label>
                <div className="relative">
                  <input
                    ref={quantityInputRef}
                    id="step-quantity-input"
                    type="text"
                    inputMode="decimal"
                    autoFocus
                    value={stepQuantity}
                    onChange={(e) => setStepQuantity(e.target.value)}
                    placeholder="Ex: 1"
                    className="w-full bg-slate-100 dark:bg-[#070d19] border-2 border-sky-500/60 rounded-2xl px-4 py-3 text-2xl font-black font-mono text-center text-slate-900 dark:text-white focus:outline-none focus:border-sky-500 shadow-inner"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 font-mono text-sm font-bold text-slate-400 uppercase">
                    {selectedProductForQuantity.unit}
                  </span>
                </div>
              </div>

              {/* Teclado Virtual Numérico Integrado Touch */}
              <div className="grid grid-cols-4 gap-2 pt-1">
                {['7', '8', '9', 'C', '4', '5', '6', 'BACKSPACE', '1', '2', '3', '0', '.'].map((key) => {
                  if (key === 'BACKSPACE') {
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleStepKeypadPress('BACKSPACE')}
                        className="touch-btn min-h-[44px] rounded-xl font-mono text-sm font-bold bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center active:scale-95 transition-all"
                        title="Apagar"
                      >
                        ⌫
                      </button>
                    );
                  }
                  if (key === 'C') {
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleStepKeypadPress('C')}
                        className="touch-btn min-h-[44px] rounded-xl font-mono text-sm font-bold bg-rose-100 dark:bg-rose-950/60 hover:bg-rose-200 dark:hover:bg-rose-900 text-rose-700 dark:text-rose-300 flex items-center justify-center active:scale-95 transition-all border border-rose-300 dark:border-rose-800"
                        title="Limpar"
                      >
                        C
                      </button>
                    );
                  }
                  if (key === '0') {
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleStepKeypadPress('0')}
                        className="col-span-2 touch-btn min-h-[44px] rounded-xl font-mono text-base font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 flex items-center justify-center active:scale-95 transition-all border border-slate-200 dark:border-slate-700"
                      >
                        0
                      </button>
                    );
                  }
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleStepKeypadPress(key)}
                      className="touch-btn min-h-[44px] rounded-xl font-mono text-base font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 flex items-center justify-center active:scale-95 transition-all border border-slate-200 dark:border-slate-700"
                    >
                      {key}
                    </button>
                  );
                })}
              </div>

              {/* Subtotal em tempo real */}
              <div className="bg-slate-50 dark:bg-[#070d19] border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex justify-between items-center font-mono">
                <span className="text-xs text-slate-500 font-bold uppercase">Subtotal do Item:</span>
                <span className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                  {stepSubtotal}
                </span>
              </div>

              {/* Ações: Cancelar e Confirmar */}
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleCancelProductQuantity}
                  className="touch-btn flex-1 py-3 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs active:scale-95 transition-all"
                >
                  Cancelar [Esc]
                </button>
                <button
                  type="submit"
                  className="touch-btn flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs shadow-lg shadow-emerald-500/20 active:scale-95 transition-all flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  <span>Confirmar Item [Enter]</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Cadastro Rápido de Cliente Fiado no Caixa */}
      <CreateCustomerModal
        isOpen={isCreateCustomerOpen}
        token={token || null}
        onClose={() => setIsCreateCustomerOpen(false)}
        onCustomerCreated={(newCustomer: any) => {
          setCustomers((prev) => [...prev, newCustomer]);
          setSelectedCustomerId(newCustomer.id);
          setIsCreateCustomerOpen(false);
        }}
      />
    </div>
  );
};
