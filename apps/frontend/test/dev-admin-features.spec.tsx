import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DevDashboard } from '../src/components/DevDashboard';
import { SupportInfoModal } from '../src/components/SupportInfoModal';
import { ResetPasswordModal } from '../src/components/ResetPasswordModal';
import { TenantMembersModal } from '../src/components/TenantMembersModal';
import { ConfirmActionModal } from '../src/components/ConfirmActionModal';
import { AuditLogsModal } from '../src/components/AuditLogsModal';

describe('Frontend: Painel Administrativo DEV e Suporte Global (PROMPT 04)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  describe('1. DevDashboard — Filtros, Identificação de Status e Contas Suspensas', () => {
    it('deve renderizar os botões de filtro de status (Todos, Ativos, Suspensos e Inativos)', () => {
      render(<DevDashboard token="mock-dev-token" />);

      expect(screen.getByText(/Todos/i)).toBeDefined();
      expect(screen.getByText('Ativos')).toBeDefined();
      expect(screen.getByText('Suspensos')).toBeDefined();
      expect(screen.getByText('Inativos')).toBeDefined();
      expect(screen.getByText('+ Novo Comércio & Gerenciador')).toBeDefined();
    });

    it('deve identificar claramente conta suspensa com badge e banner de bloqueio', async () => {
      // Simula resposta do dashboard com uma loja suspensa
      global.fetch = vi.fn().mockImplementation((url) => {
        if (url.includes('/dashboard/dev-overview')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              kpis: {
                totalTenants: 1,
                activeTenants: 0,
                suspendedTenants: 1,
                deactivatedTenants: 0,
                revenueToday: '0.00',
                revenueMonth: '0.00',
                totalSalesMonthCount: 0,
                totalUsers: 2,
                managersCount: 1,
                cashiersCount: 1,
                totalProducts: 5,
                totalPendingDebt: '0.00',
              },
              tenants: [
                {
                  id: 'loja-suspensa-1',
                  name: 'Padaria Bloqueada DEV',
                  tradeName: 'Padaria Bloqueada',
                  slug: 'padaria-bloqueada',
                  document: '11.222.333/0001-44',
                  isActive: false,
                  status: 'SUSPENDED',
                  createdAt: new Date(),
                  manager: {
                    id: 'm-1',
                    name: 'José Gerente',
                    email: 'jose@padaria.com',
                    isActive: false,
                  },
                  cashiersCount: 1,
                  productsCount: 5,
                  salesCount: 10,
                  revenueToday: '0.00',
                  revenueMonth: '500.00',
                  pendingDebt: '0.00',
                },
              ],
            }),
          });
        }
        return Promise.resolve({ ok: true, json: async () => ({}) });
      });

      render(<DevDashboard token="mock-dev-token" />);

      await waitFor(() => {
        expect(screen.getByText('Padaria Bloqueada DEV')).toBeDefined();
      });

      // Identificação clara de conta suspensa
      expect(screen.getByText(/CONTA SUSPENSA:/i)).toBeDefined();
      expect(screen.getByText(/VENDAS E DADOS PRESERVADOS/i)).toBeDefined();
      expect(screen.getByText('Reativar Estabelecimento')).toBeDefined();
    });
  });

  describe('2. Modal de Confirmação para Operações Críticas (ConfirmActionModal)', () => {
    it('deve exibir mensagem clara sobre consequências do bloqueio preservando histórico', () => {
      const onConfirm = vi.fn();
      const onClose = vi.fn();

      render(
        <ConfirmActionModal
          isOpen={true}
          onClose={onClose}
          onConfirm={onConfirm}
          title="Bloquear e Suspender Estabelecimento 'Hortifruti São José'?"
          variant="warning"
          confirmLabel="Confirmar Bloqueio"
          description={
            <>
              <p>O acesso operacional será interrompido imediatamente.</p>
              <p>O bloqueio não apaga vendas ou histórico.</p>
            </>
          }
        />,
      );

      expect(screen.getByText("Bloquear e Suspender Estabelecimento 'Hortifruti São José'?")).toBeDefined();
      expect(screen.getByText("O acesso operacional será interrompido imediatamente.")).toBeDefined();
      expect(screen.getByText("O bloqueio não apaga vendas ou histórico.")).toBeDefined();

      fireEvent.click(screen.getByText('Confirmar Bloqueio'));
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });
  });

  describe('3. Modal de Informações de Suporte Administrativo (SupportInfoModal)', () => {
    it('deve exibir informações cadastrais, métricas e caixas abertos', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          id: 'tenant-123',
          name: 'Supermercado Central',
          tradeName: 'Central Super',
          slug: 'super-central',
          document: '12.345.678/0001-99',
          status: 'ACTIVE',
          isActive: true,
          createdAt: new Date().toISOString(),
          stats: {
            totalProducts: 42,
            totalSales: 150,
            totalCashSessions: 12,
            totalMembers: 4,
            totalCustomers: 8,
          },
          openCashSessions: [
            {
              id: 'cs-1',
              operatorName: 'Operador Roberto',
              openedAt: new Date().toISOString(),
              initialFloat: '100.00',
            },
          ],
          team: [
            {
              id: 'u-1',
              name: 'Roberto',
              email: 'roberto@central.com',
              role: 'CAIXA',
              isActive: true,
              createdAt: new Date().toISOString(),
            },
          ],
        }),
      });

      render(
        <SupportInfoModal
          isOpen={true}
          onClose={vi.fn()}
          tenantId="tenant-123"
          tenantName="Supermercado Central"
          token="dev-token"
        />,
      );

      await waitFor(() => {
        expect(screen.getByText('Supermercado Central')).toBeDefined();
        expect(screen.getByText('super-central')).toBeDefined();
        expect(screen.getByText('Operador Roberto')).toBeDefined();
        expect(screen.getByText('42')).toBeDefined(); // produtos
      });

      expect(screen.getByText(/Ação Auditada:/i)).toBeDefined();
    });
  });

  describe('4. Gestão de Usuários da Equipe e Desativação (TenantMembersModal)', () => {
    it('deve listar membros e exibir confirmação ao tentar desativar usuário', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [
          {
            id: 'user-cx-1',
            name: 'Ana Caixa',
            email: 'ana@loja.com',
            role: 'CAIXA',
            isActive: true,
            createdAt: new Date().toISOString(),
          },
        ],
      });

      render(
        <TenantMembersModal
          isOpen={true}
          onClose={vi.fn()}
          tenantId="t-1"
          tenantName="Loja Teste"
          token="dev-token"
        />,
      );

      await waitFor(() => {
        expect(screen.getByText('Ana Caixa')).toBeDefined();
        expect(screen.getByText('ana@loja.com')).toBeDefined();
      });

      // Clicar em desativar conta
      fireEvent.click(screen.getByText('Desativar Conta'));

      // Abre confirmação com aviso de invalidação imediata de sessão
      await waitFor(() => {
        expect(screen.getByText(/Desativar Usuário "Ana Caixa"?/i)).toBeDefined();
        expect(screen.getByText(/suas sessões ativas serão invalidadas imediatamente/i)).toBeDefined();
      });
    });
  });

  describe('5. Redefinição Segura de Senha (ResetPasswordModal)', () => {
    it('deve validar tamanho mínimo de 6 caracteres e confirmação de senha', async () => {
      const onSuccess = vi.fn();
      render(
        <ResetPasswordModal
          isOpen={true}
          onClose={vi.fn()}
          userId="u-1"
          userName="Carlos Silva"
          userEmail="carlos@loja.com"
          token="dev-token"
          onSuccess={onSuccess}
        />,
      );

      expect(screen.getByText(/Redefinição Segura de Senha/i)).toBeDefined();
      expect(screen.getByText(/bcrypt \(salt 12\)/i)).toBeDefined();

      const inputs = screen.getAllByPlaceholderText(/senha/i);
      // inputs[0]: nova senha, inputs[1]: confirmar senha
      fireEvent.change(inputs[0], { target: { value: '123' } });
      fireEvent.change(inputs[1], { target: { value: '123' } });

      fireEvent.click(screen.getByRole('button', { name: /Confirmar Nova Senha/i }));

      await waitFor(() => {
        expect(screen.getByText(/A nova senha deve possuir no mínimo 6 caracteres/i)).toBeDefined();
      });
    });
  });

  describe('6. Histórico de Auditoria Global (AuditLogsModal)', () => {
    it('deve listar eventos de auditoria com ator, alvo, data e operação', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [
          {
            id: 'log-1',
            actorId: 'dev-1',
            actorName: 'Super Dev',
            actorRole: 'DEV',
            action: 'TENANT_BLOCK',
            targetType: 'TENANT',
            targetId: 't-1',
            targetName: 'Hortifruti Central',
            details: 'Bloqueio preventivo',
            status: 'SUCCESS',
            createdAt: new Date().toISOString(),
          },
        ],
      });

      render(<AuditLogsModal isOpen={true} onClose={vi.fn()} token="dev-token" />);

      await waitFor(() => {
        expect(screen.getAllByText('Bloqueio de Comércio').length).toBeGreaterThan(0);
        expect(screen.getByText('Super Dev')).toBeDefined();
        expect(screen.getByText('Hortifruti Central')).toBeDefined();
        expect(screen.getByText('Bloqueio preventivo')).toBeDefined();
      });
    });
  });

  describe('7. Atualização Imediata dos Números dos Cards de KPI após Edições', () => {
    it('deve atualizar os números de estabelecimentos ativos e suspensos ao bloquear ou reativar', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({}),
      });

      render(<DevDashboard token="dev-token" />);

      // Estado inicial padrão mockado: 3 ativos, 0 suspensos
      expect(screen.getByText(/3 Ativos • 0 Suspensos/)).toBeDefined();

      // Clica no botão de suspender do primeiro comércio
      const blockButtons = screen.getAllByRole('button', { name: /Suspender/i });
      fireEvent.click(blockButtons[0]);

      // Confirma o bloqueio no modal
      const confirmButton = screen.getByRole('button', { name: /Confirmar Bloqueio/i });
      fireEvent.click(confirmButton);

      // Card de comércios deve atualizar imediatamente para 2 ativos e 1 suspenso
      await waitFor(() => {
        expect(screen.getByText(/2 Ativos • 1 Suspensos/)).toBeDefined();
      });
    });
  });
});
