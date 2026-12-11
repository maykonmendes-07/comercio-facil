import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from '../src/App';
import { ProfileTreeModal } from '../src/components/ProfileTreeModal';
import { Header } from '../src/components/Header';
import { DevDashboard } from '../src/components/DevDashboard';
import { ConfirmDeleteModal } from '../src/components/ConfirmDeleteModal';

describe('Árvore de Perfis e Permissões no Frontend', () => {
  describe('ProfileTreeModal', () => {
    it('deve exibir os 3 níveis da árvore com suas atribuições', () => {
      render(
        <ProfileTreeModal
          isOpen={true}
          onClose={() => {}}
          currentRole="GERENCIADOR"
        />,
      );

      // Nível 1: Usuário Dev
      expect(screen.getByText('Usuário Dev')).toBeDefined();
      expect(screen.getByText(/Super Admin \/ Master/i)).toBeDefined();

      // Nível 2: Usuário Gerenciador
      expect(screen.getByText('Usuário Gerenciador')).toBeDefined();
      expect(screen.getByText(/Gestão do Comércio & Equipe/i)).toBeDefined();

      // Nível 3: Usuário Caixa
      expect(screen.getByText('Usuário Caixa')).toBeDefined();
      expect(screen.getByText(/Operação PDV/i)).toBeDefined();
    });

    it('não deve renderizar quando isOpen for falso', () => {
      const { container } = render(
        <ProfileTreeModal
          isOpen={false}
          onClose={() => {}}
          currentRole="CAIXA"
        />,
      );

      expect(container.firstChild).toBeNull();
    });
  });

  describe('Header - RBAC Visibilidade de Ações', () => {
    it('deve exibir badge de Gerenciador e ações de Loja e Equipe, mas NÃO exibir Árvore de Perfis', () => {
      render(
        <Header
          storeName="Hortifruti São José"
          userName="Seu José"
          role="GERENCIADOR"
          onOpenTeamManagement={() => {}}
          onOpenStoreSettings={() => {}}
        />,
      );

      expect(screen.getByText('Gerenciador')).toBeDefined();
      expect(screen.getByText('Gerenciar Caixas')).toBeDefined();
      expect(screen.getByText('Editar Loja')).toBeDefined();
      // Árvore de Perfis NÃO deve aparecer para Gerenciador
      expect(screen.queryByText('Árvore de Perfis')).toBeNull();
    });

    it('deve ocultar botões de gestão e Árvore de Perfis quando perfil for Caixa', () => {
      render(
        <Header
          storeName="Hortifruti São José"
          userName="Carlos Silva"
          role="CAIXA"
        />,
      );

      expect(screen.getByText('Caixa')).toBeDefined();
      expect(screen.queryByText('Gerenciar Caixas')).toBeNull();
      expect(screen.queryByText('Editar Loja')).toBeNull();
      expect(screen.queryByText('Painel Global Dev')).toBeNull();
      // Árvore de Perfis NÃO deve aparecer para Caixa
      expect(screen.queryByText('Árvore de Perfis')).toBeNull();
    });

    it('deve exibir no navbar do perfil DEV apenas os botões: Dashboard e Sair (Árvore de Perfis e alternância de tema removidas)', () => {
      render(
        <Header
          storeName="Hortifruti São José"
          userName="Dev Master"
          role="DEV"
          onOpenDashboard={() => {}}
          onLogout={() => {}}
          onOpenTeamManagement={() => {}}
          onOpenStoreSettings={() => {}}
        />,
      );

      // Botões permitidos para DEV:
      expect(screen.queryByText('Árvore de Perfis')).toBeNull();
      expect(screen.getByText('Dashboard')).toBeDefined();
      expect(screen.queryByText(/Claro|Escuro/i)).toBeNull();
      expect(screen.getByText('Sair')).toBeDefined();

      // Painel Global foi removido do sistema:
      expect(screen.queryByText('Painel Global')).toBeNull();

      // NÃO deve exibir ações de caixa ou loja única no navbar do DEV:
      expect(screen.queryByText('Gerenciar Caixas')).toBeNull();
      expect(screen.queryByText('Editar Loja')).toBeNull();
      expect(screen.queryByText('Caixa Aberto')).toBeNull();
    });
  });

  describe('DevDashboard - Painel Macro do DEV', () => {
    it('deve exibir os indicadores macro de comércios, faturamento, usuários e botão de criar comércio', () => {
      render(<DevDashboard />);

      expect(screen.getByText('Comércios')).toBeDefined();
      expect(screen.getAllByText('Faturamento Mês').length).toBeGreaterThan(0);
      expect(screen.getByText('Total Vendas')).toBeDefined();
      expect(screen.getByText('Total Usuários')).toBeDefined();
      expect(screen.getByText('+ Novo Comércio & Gerenciador')).toBeDefined();
    });
  });

  describe('ConfirmDeleteModal - Confirmação no padrão visual do sistema', () => {
    it('deve renderizar modal de confirmação no padrão do sistema com botões Cancelar e Confirmar Exclusão', () => {
      render(
        <ConfirmDeleteModal
          isOpen={true}
          onClose={() => {}}
          onConfirm={() => {}}
          title="Confirmar Exclusão de Comércio"
          itemName="Padaria do Bairro"
          itemType="Comércio"
        />,
      );

      expect(screen.getByText('Confirmar Exclusão de Comércio')).toBeDefined();
      expect(screen.getByText(/"Padaria do Bairro"/)).toBeDefined();
      expect(screen.getByText('Cancelar')).toBeDefined();
      expect(screen.getByText('Confirmar Exclusão')).toBeDefined();
    });

    it('não deve renderizar quando isOpen for falso', () => {
      const { container } = render(
        <ConfirmDeleteModal
          isOpen={false}
          onClose={() => {}}
          onConfirm={() => {}}
          title="Confirmar Exclusão"
        />,
      );

      expect(container.firstChild).toBeNull();
    });
  });

  describe('Footer do Sistema em Todos os Perfis', () => {
    it('deve exibir o rodapé centralizado com justify-center e text-center para os perfis de usuário', () => {
      localStorage.setItem(
        'comercio_facil_session',
        JSON.stringify({
          name: 'Carlos Silva',
          email: 'carlos@hortifruti.com',
          role: 'CAIXA',
          tenantName: 'Hortifruti São José',
          accessToken: 'fake-valid-token',
        }),
      );

      const { container } = render(<App />);
      const footer = container.querySelector('footer');
      expect(footer).not.toBeNull();
      expect(footer?.className).toContain('justify-center');
      expect(footer?.className).toContain('text-center');
      expect(footer?.textContent).toContain('Comércio Fácil');
      localStorage.clear();
    });
  });
});
