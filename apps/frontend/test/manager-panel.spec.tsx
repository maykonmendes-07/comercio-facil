import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ManagerDashboard } from '../src/components/ManagerDashboard';
import { EditCashierModal } from '../src/components/EditCashierModal';
import { ResetPasswordModal } from '../src/components/ResetPasswordModal';
import { Header } from '../src/components/Header';

describe('Frontend: Painel do GERENCIADOR (PROMPT 05)', () => {
  const mockToken = 'mock-manager-token-jwt';

  const mockSalesSummary = {
    period: { startDate: '2026-10-09', endDate: '2026-10-09' },
    totalRevenue: '1850.50',
    salesCount: 14,
    averageTicket: '132.18',
    cancelledCount: 1,
    cancelledTotal: '45.00',
    byPaymentMethod: [
      { method: 'CASH', name: 'Dinheiro', total: '550.00', count: 5, percentage: 29.7 },
      { method: 'PIX', name: 'PIX', total: '700.50', count: 6, percentage: 37.9 },
      { method: 'DEBIT_CARD', name: 'Cartão de Débito', total: '300.00', count: 2, percentage: 16.2 },
      { method: 'CREDIT_CARD', name: 'Cartão de Crédito', total: '200.00', count: 1, percentage: 10.8 },
      { method: 'FIADO', name: 'Caderno (Fiado)', total: '100.00', count: 1, percentage: 5.4 },
    ],
  };

  const mockSalesList = [
    {
      id: 'sale-101',
      saleNumber: 101,
      subtotal: '150.00',
      discount: '0.00',
      total: '150.00',
      status: 'COMPLETED' as const,
      createdAt: '2026-10-09T10:30:00Z',
      operator: { id: 'c-1', name: 'Ana Caixa', email: 'ana@hortifruti.com' },
      customer: null,
      payments: [{ id: 'p-1', method: 'PIX', amount: '150.00' }],
      items: [
        {
          id: 'item-1',
          productId: 'prod-1',
          quantity: '2.500',
          unitPrice: '20.00',
          totalPrice: '50.00',
          product: { name: 'Banana Prata', unit: 'KG' },
        },
        {
          id: 'item-2',
          productId: 'prod-2',
          quantity: '5.000',
          unitPrice: '20.00',
          totalPrice: '100.00',
          product: { name: 'Maçã Gala', unit: 'KG' },
        },
      ],
    },
    {
      id: 'sale-102',
      saleNumber: 102,
      subtotal: '45.00',
      discount: '0.00',
      total: '45.00',
      status: 'CANCELLED' as const,
      createdAt: '2026-10-09T11:15:00Z',
      operator: { id: 'c-2', name: 'Marcos Caixa', email: 'marcos@hortifruti.com' },
      customer: null,
      payments: [{ id: 'p-2', method: 'CASH', amount: '45.00' }],
      items: [],
    },
  ];

  const mockCashSessions = [
    {
      id: 'cs-1',
      operatorId: 'c-1',
      operator: { id: 'c-1', name: 'Ana Caixa', email: 'ana@hortifruti.com', isActive: true },
      status: 'OPEN' as const,
      openedAt: '2026-10-09T08:00:00Z',
      closedAt: null,
      initialFloat: '100.00',
      expectedCash: '650.00',
      countedCash: null,
      difference: null,
      notes: null,
      salesCount: 8,
      salesTotal: '750.00',
      movementsCount: 2,
      supplyCount: 1,
      bleedCount: 1,
      cashMovements: [
        {
          id: 'mov-1',
          type: 'SUPPLY' as const,
          amount: '50.00',
          reason: 'Troco inicial reforço',
          createdAt: '2026-10-09T09:00:00Z',
        },
        {
          id: 'mov-2',
          type: 'BLEED' as const,
          amount: '200.00',
          reason: 'Sangria de segurança',
          createdAt: '2026-10-09T12:00:00Z',
        },
      ],
    },
  ];

  const mockCashiersList = [
    {
      id: 'c-1',
      name: 'Ana Caixa',
      email: 'ana@hortifruti.com',
      role: 'CAIXA',
      isActive: true,
      activeSession: {
        id: 'cs-1',
        openedAt: '2026-10-09T08:00:00Z',
        initialFloat: '100.00',
        expectedCash: '650.00',
      },
    },
    {
      id: 'c-2',
      name: 'Marcos Caixa',
      email: 'marcos@hortifruti.com',
      role: 'CAIXA',
      isActive: false,
      activeSession: null,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();

    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/sales/summary')) {
        return Promise.resolve({
          ok: true,
          json: async () => mockSalesSummary,
        });
      }
      if (url.includes('/sales')) {
        return Promise.resolve({
          ok: true,
          json: async () => mockSalesList,
        });
      }
      if (url.includes('/cash/sessions')) {
        return Promise.resolve({
          ok: true,
          json: async () => mockCashSessions,
        });
      }
      if (url.includes('/users')) {
        return Promise.resolve({
          ok: true,
          json: async () => mockCashiersList,
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({}),
      });
    });
  });

  describe('1. ManagerDashboard — Indicadores e Resumo de Vendas', () => {
    it('deve exibir os KPIs principais de vendas e ticket médio', async () => {
      render(<ManagerDashboard token={mockToken} />);

      await waitFor(() => {
        expect(screen.getByText('R$ 1.850,50')).toBeDefined();
        expect(screen.getByText('14')).toBeDefined();
        expect(screen.getByText('R$ 132,18')).toBeDefined();
      });

      expect(screen.getByText('Resumo de Vendas & Faturamento')).toBeDefined();
    });

    it('deve exibir o resumo consolidado por forma de pagamento com porcentagens', async () => {
      render(<ManagerDashboard token={mockToken} />);

      await waitFor(() => {
        expect(screen.getAllByText('Dinheiro')[0]).toBeDefined();
        expect(screen.getByText('R$ 550,00')).toBeDefined();
        expect(screen.getByText('29.7%')).toBeDefined();

        expect(screen.getAllByText('PIX')[0]).toBeDefined();
        expect(screen.getByText('R$ 700,50')).toBeDefined();
        expect(screen.getByText('37.9%')).toBeDefined();
      });
    });

    it('deve listar o histórico de vendas com status e permitir busca', async () => {
      render(<ManagerDashboard token={mockToken} />);

      await waitFor(() => {
        expect(screen.getByText('#101')).toBeDefined();
        expect(screen.getByText('Concluída')).toBeDefined();
        expect(screen.getByText('#102')).toBeDefined();
        expect(screen.getByText('Cancelada')).toBeDefined();
      });

      // Testa filtro de busca
      const searchInput = screen.getByPlaceholderText(/Buscar por #venda/i);
      fireEvent.change(searchInput, { target: { value: '101' } });

      expect(screen.getByText('#101')).toBeDefined();
      expect(screen.queryByText('#102')).toBeNull();
    });

    it('deve expandir detalhes dos itens de uma venda ao clicar no chevron', async () => {
      render(<ManagerDashboard token={mockToken} />);

      await waitFor(() => {
        expect(screen.getByText('#101')).toBeDefined();
      });

      const expandBtn = screen.getAllByTitle('Ver detalhes dos itens')[0];
      fireEvent.click(expandBtn);

      await waitFor(() => {
        expect(screen.getByText(/Banana Prata/i)).toBeDefined();
        expect(screen.getByText(/Maçã Gala/i)).toBeDefined();
      });
    });
  });

  describe('2. ManagerDashboard — Sessões de Caixa e Movimentações', () => {
    it('deve alternar para a aba de sessões de caixa e listar registros', async () => {
      render(<ManagerDashboard token={mockToken} />);

      const tabBtn = screen.getByText('Movimentação & Sessões dos Caixas');
      fireEvent.click(tabBtn);

      await waitFor(() => {
        expect(screen.getByText(/Histórico de Sessões de Caixa/i)).toBeDefined();
        expect(screen.getByText('Ana Caixa')).toBeDefined();
        expect(screen.getByText('Aberto')).toBeDefined();
        expect(screen.getByText('R$ 100,00')).toBeDefined(); // Fundo de troco
        expect(screen.getByText('R$ 650,00')).toBeDefined(); // Esperado gaveta
      });
    });

    it('deve abrir o modal de movimentações e suprimentos da sessão ao clicar em movimentos', async () => {
      render(<ManagerDashboard token={mockToken} />);

      fireEvent.click(screen.getByText('Movimentação & Sessões dos Caixas'));

      await waitFor(() => {
        expect(screen.getByText(/2 mov/i)).toBeDefined();
      });

      fireEvent.click(screen.getByText(/2 mov/i));

      await waitFor(() => {
        expect(screen.getByText('Movimentações da Sessão de Caixa')).toBeDefined();
        expect(screen.getAllByText(/Suprimento/i)[0]).toBeDefined();
        expect(screen.getByText(/Troco inicial reforço/i)).toBeDefined();
        expect(screen.getAllByText(/Sangria/i)[0]).toBeDefined();
        expect(screen.getByText(/Sangria de segurança/i)).toBeDefined();
      });
    });
  });

  describe('3. ManagerDashboard — Gestão da Equipe de Caixas', () => {
    it('deve alternar para a aba de equipe e listar os operadores com status de conta e sessão', async () => {
      render(<ManagerDashboard token={mockToken} />);

      fireEvent.click(screen.getByText('Equipe & Operadores de Caixa'));

      await waitFor(() => {
        expect(screen.getByText('Ana Caixa')).toBeDefined();
        expect(screen.getByText('Conta Ativa')).toBeDefined();
        expect(screen.getByText('Sessão Aberta Agora')).toBeDefined();

        expect(screen.getByText('Marcos Caixa')).toBeDefined();
        expect(screen.getByText('Conta Desativada')).toBeDefined();
        expect(screen.getByText('Caixa Fechado')).toBeDefined();
      });
    });

    it('deve permitir abrir o formulário de cadastro de novo operador com senha >= 6', async () => {
      render(<ManagerDashboard token={mockToken} />);

      fireEvent.click(screen.getByText('Equipe & Operadores de Caixa'));

      await waitFor(() => {
        expect(screen.getByText('+ Novo Caixa')).toBeDefined();
      });

      fireEvent.click(screen.getByText('+ Novo Caixa'));

      expect(screen.getByText('Cadastrar Novo Operador de Caixa')).toBeDefined();
      expect(screen.getByPlaceholderText(/Ex: João Silva/i)).toBeDefined();
    });
  });

  describe('4. EditCashierModal — Edição de Dados Permitidos do Caixa', () => {
    it('deve preencher os dados atuais do caixa e permitir salvar alterações', async () => {
      const handleUpdated = vi.fn();
      const cashier = {
        id: 'c-1',
        name: 'Ana Caixa',
        email: 'ana@hortifruti.com',
        isActive: true,
      };

      render(
        <EditCashierModal
          isOpen={true}
          onClose={() => {}}
          cashier={cashier}
          onCashierUpdated={handleUpdated}
          token={mockToken}
        />,
      );

      const nameInput = screen.getByDisplayValue('Ana Caixa');
      fireEvent.change(nameInput, { target: { value: 'Ana Souza' } });

      const saveBtn = screen.getByText('Salvar Alterações');
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          expect.stringContaining('/users/c-1'),
          expect.objectContaining({
            method: 'PATCH',
            body: JSON.stringify({
              name: 'Ana Souza',
              email: 'ana@hortifruti.com',
            }),
          }),
        );
      });
    });
  });

  describe('5. ResetPasswordModal — Redefinição Segura de Senha', () => {
    it('deve validar no mínimo 6 caracteres e confirmação de senha', async () => {
      const handleSuccess = vi.fn();

      render(
        <ResetPasswordModal
          isOpen={true}
          onClose={() => {}}
          userId="c-1"
          userName="Ana Caixa"
          userEmail="ana@hortifruti.com"
          token={mockToken}
          onSuccess={handleSuccess}
        />,
      );

      const passInput1 = screen.getByPlaceholderText('Digite a nova senha segura');
      const passInput2 = screen.getByPlaceholderText('Digite novamente a nova senha');
      fireEvent.change(passInput1, { target: { value: '123' } });
      fireEvent.change(passInput2, { target: { value: '123' } });

      fireEvent.click(screen.getByRole('button', { name: /Confirmar Nova Senha/i }));

      expect(screen.getByText(/no mínimo 6 caracteres/i)).toBeDefined();
      expect(handleSuccess).not.toHaveBeenCalled();
    });

    it('deve enviar requisição de redefinição quando senha válida', async () => {
      const handleSuccess = vi.fn();

      render(
        <ResetPasswordModal
          isOpen={true}
          onClose={() => {}}
          userId="c-1"
          userName="Ana Caixa"
          userEmail="ana@hortifruti.com"
          token={mockToken}
          onSuccess={handleSuccess}
        />,
      );

      const passInput1 = screen.getByPlaceholderText('Digite a nova senha segura');
      const passInput2 = screen.getByPlaceholderText('Digite novamente a nova senha');
      fireEvent.change(passInput1, { target: { value: 'senhaSegura123' } });
      fireEvent.change(passInput2, { target: { value: 'senhaSegura123' } });

      fireEvent.click(screen.getByRole('button', { name: /Confirmar Nova Senha/i }));

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          expect.stringContaining('/users/c-1/reset-password'),
          expect.objectContaining({
            method: 'POST',
            body: JSON.stringify({ newPassword: 'senhaSegura123' }),
          }),
        );
        expect(handleSuccess).toHaveBeenCalled();
      });
    });
  });

  describe('6. Header — Navegação e Permissões do GERENCIADOR', () => {
    it('deve exibir botões Painel Gerencial, PDV / Vendas e badge Gerenciador, e Ocultar Árvore de Perfis', () => {
      const handleOpenDashboard = vi.fn();
      const handleOpenPos = vi.fn();

      render(
        <Header
          storeName="Hortifruti & Mercearia Central"
          userName="Carlos Gerente"
          role="GERENCIADOR"
          onOpenDashboard={handleOpenDashboard}
          onOpenPos={handleOpenPos}
          activeView="dashboard"
        />,
      );

      expect(screen.getByText('Gerenciador')).toBeDefined();
      expect(screen.getByText('Painel Gerencial')).toBeDefined();
      expect(screen.getByText('PDV / Vendas')).toBeDefined();

      // Botão Árvore de Perfis NÃO deve existir para Gerenciador
      expect(screen.queryByText('Árvore de Perfis')).toBeNull();
    });
  });

  describe('7. Gestão de Produtos & Edição de Valores pelo GERENCIADOR', () => {
    it('deve alternar para a aba Produtos & Preços e listar produtos carregados da API', async () => {
      const mockProducts = [
        {
          id: 'prod-1',
          name: 'Banana Prata',
          price: 7.99,
          unit: 'KG',
          currentStock: 150,
          barcode: '78910001',
        },
      ];

      vi.spyOn(global, 'fetch').mockImplementation(async (url: any) => {
        if (String(url).includes('/products')) {
          return {
            ok: true,
            json: async () => mockProducts,
          } as any;
        }
        return {
          ok: true,
          json: async () => ({}),
        } as any;
      });

      render(<ManagerDashboard token={mockToken} />);

      // Clica na aba Produtos & Preços
      const tabBtn = screen.getByRole('button', { name: /Produtos & Preços/i });
      fireEvent.click(tabBtn);

      await waitFor(() => {
        expect(screen.getByText('Banana Prata')).toBeDefined();
        expect(screen.getByText(/R\$\s*7,99/i)).toBeDefined();
        expect(screen.getByText('+ Novo Produto')).toBeDefined();
      });
    });

    it('deve permitir ao Gerenciador cadastrar um novo produto via formulário', async () => {
      vi.spyOn(global, 'fetch').mockImplementation(async (url: any, opts: any) => {
        if (opts?.method === 'POST' && String(url).includes('/products')) {
          return {
            ok: true,
            json: async () => ({
              id: 'prod-novo',
              name: 'Abacaxi Pérola',
              price: 8.50,
              unit: 'UN',
              currentStock: 30,
            }),
          } as any;
        }
        return {
          ok: true,
          json: async () => [],
        } as any;
      });

      render(<ManagerDashboard token={mockToken} />);

      // Abre aba produtos
      fireEvent.click(screen.getByRole('button', { name: /Produtos & Preços/i }));

      // Clica em + Novo Produto
      await waitFor(() => {
        expect(screen.getByText('+ Novo Produto')).toBeDefined();
      });
      fireEvent.click(screen.getByText('+ Novo Produto'));

      // Preenche formulário
      const nameInput = screen.getByPlaceholderText(/Ex: Banana Prata/i);
      const priceInput = screen.getByPlaceholderText(/Ex: 7.99 ou 12,50/i);
      fireEvent.change(nameInput, { target: { value: 'Abacaxi Pérola' } });
      fireEvent.change(priceInput, { target: { value: '8.50' } });

      // Salva
      fireEvent.click(screen.getByRole('button', { name: /Cadastrar Produto/i }));

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          'http://localhost:3000/products',
          expect.objectContaining({
            method: 'POST',
            body: expect.stringContaining('Abacaxi Pérola'),
          }),
        );
      });
    });

    it('deve permitir ao Gerenciador abrir edição e atualizar valores do produto', async () => {
      const mockProducts = [
        {
          id: 'prod-10',
          name: 'Melancia Comprida',
          price: 15.00,
          unit: 'UN',
          currentStock: 25,
        },
      ];

      vi.spyOn(global, 'fetch').mockImplementation(async (url: any, opts: any) => {
        if (opts?.method === 'PATCH' && String(url).includes('/products/prod-10')) {
          return {
            ok: true,
            json: async () => ({ id: 'prod-10', name: 'Melancia Comprida', price: 18.00 }),
          } as any;
        }
        return {
          ok: true,
          json: async () => mockProducts,
        } as any;
      });

      render(<ManagerDashboard token={mockToken} />);

      // Abre aba produtos
      fireEvent.click(screen.getByRole('button', { name: /Produtos & Preços/i }));

      await waitFor(() => {
        expect(screen.getByText('Melancia Comprida')).toBeDefined();
      });

      // Clica em Editar Valores
      fireEvent.click(screen.getByRole('button', { name: /Editar Valores/i }));

      // Atualiza o preço
      const priceInput = screen.getByPlaceholderText(/Ex: 7.99 ou 12,50/i);
      fireEvent.change(priceInput, { target: { value: '18.00' } });

      // Salva alterações
      fireEvent.click(screen.getByRole('button', { name: /Salvar Alterações/i }));

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          'http://localhost:3000/products/prod-10',
          expect.objectContaining({
            method: 'PATCH',
            body: expect.stringContaining('"price":18'),
          }),
        );
      });
    });
  });
});
