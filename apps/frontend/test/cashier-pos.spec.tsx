import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PosTerminal } from '../src/components/PosTerminal';
import { Header } from '../src/components/Header';
import { MetricsBar } from '../src/components/MetricsBar';

describe('Frontend: Experiência do Usuário CAIXA (PROMPT 06)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('1. Inicialização do Terminal de Caixa (PDV)', () => {
    it('deve iniciar o caixa com cupom zerado, identificação do operador e status ONLINE', () => {
      render(
        <PosTerminal
          userName="Mariana Souza"
          storeName="Quitanda Bela Vista"
        />,
      );

      // Identificação
      expect(screen.getByText(/Mariana Souza/i)).toBeDefined();
      expect(screen.getByText(/Quitanda Bela Vista/i)).toBeDefined();
      expect(screen.getByText(/ONLINE/i)).toBeDefined();

      // Cupom inicia zerado
      expect(screen.getByText(/Nenhum produto lançado no caixa/i)).toBeDefined();
      expect(screen.getByText(/TOTAL DA VENDA/i)).toBeDefined();
      expect(screen.getAllByText(/R\$\s*0,00/i).length).toBeGreaterThan(0);

      // Balança inicia zerada
      expect(screen.getByText(/0\.000/i)).toBeDefined();
    });
  });

  describe('2. Pesquisa de Produtos e Suporte às Unidades (UN, KG, L, PACK)', () => {
    it('deve filtrar produtos pela barra de busca rápida', () => {
      render(<PosTerminal />);

      const searchInput = screen.getByPlaceholderText(/Buscar por nome, código ou bipar/i);
      expect(searchInput).toBeDefined();

      // Digita 'Banana'
      fireEvent.change(searchInput, { target: { value: 'Banana' } });

      expect(screen.getByText('Banana Prata')).toBeDefined();
      // Outros produtos filtrados não devem aparecer
      expect(screen.queryByText('Tomate Italiano')).toBeNull();
    });

    it('deve realizar a venda em passo a passo: 1. Selecionar Produto -> 2. Informar Quantidade -> Cupom', async () => {
      render(<PosTerminal />);

      // PASSO 1: Seleciona o produto clicando na grade
      const macaBtn = screen.getByText('Maçã Gala');
      fireEvent.click(macaBtn);

      // PASSO 2: Modal de Quantidade abre imediatamente com destaque
      expect(screen.getByText(/PASSO 2 DE 2/i)).toBeDefined();
      expect(screen.getByRole('heading', { name: /Informar Quantidade/i })).toBeDefined();
      expect(screen.getByText(/Subtotal do Item:/i)).toBeDefined();

      // Confirma o item no cupom
      const confirmBtn = screen.getByRole('button', { name: /Confirmar Item/i });
      fireEvent.click(confirmBtn);

      // Deve aparecer no cupom com quantidade confirmada
      expect(await screen.findByDisplayValue('1')).toBeDefined();
      expect(screen.getAllByText(/Maçã Gala/i).length).toBeGreaterThan(0);

      // Adiciona o segundo produto seguindo o mesmo passo a passo
      const refriBtn = screen.getByText('Refrigerante 2L');
      fireEvent.click(refriBtn);

      expect(screen.getByText(/PASSO 2 DE 2/i)).toBeDefined();
      const confirmRefriBtn = screen.getByRole('button', { name: /Confirmar Item/i });
      fireEvent.click(confirmRefriBtn);

      expect(screen.getAllByText(/Refrigerante 2L/i).length).toBeGreaterThan(0);
    });

    it('deve permitir cancelar a etapa de quantidade e voltar para a seleção de produtos sem adicionar ao cupom', () => {
      render(<PosTerminal />);

      // Clica em um produto
      fireEvent.click(screen.getByText('Tomate Italiano'));
      expect(screen.getByText(/PASSO 2 DE 2/i)).toBeDefined();

      // Clica em Cancelar no modal
      const cancelBtn = screen.getByTitle('Cancelar (Esc)');
      fireEvent.click(cancelBtn);

      // O modal é fechado e nada foi adicionado ao cupom
      expect(screen.queryByText(/PASSO 2 DE 2/i)).toBeNull();
      expect(screen.getByText(/Nenhum produto lançado no caixa/i)).toBeDefined();
    });

    it('deve usar o peso digitado previamente no modal de quantidade', async () => {
      render(<PosTerminal />);

      // Digita '2' '.' '5' '0' '0' no teclado virtual antes de selecionar
      fireEvent.click(screen.getByRole('button', { name: '2' }));
      fireEvent.click(screen.getByRole('button', { name: '.' }));
      fireEvent.click(screen.getByRole('button', { name: '5' }));

      // Clica no produto Banana Prata (KG)
      const bananaBtn = screen.getByText('Banana Prata');
      fireEvent.click(bananaBtn);

      // Modal abre sugerindo 2.5 kg
      expect(screen.getByText(/PASSO 2 DE 2/i)).toBeDefined();
      const qtyInput = screen.getByDisplayValue('2.5');
      expect(qtyInput).toBeDefined();

      // Confirma o item
      fireEvent.click(screen.getByRole('button', { name: /Confirmar Item/i }));

      // Verifica se a quantidade no cupom é 2.5 kg
      expect(await screen.findByDisplayValue('2.5')).toBeDefined();
    });
  });

  describe('3. Gestão de Quantidades e Cálculos do Carrinho', () => {
    it('deve permitir incrementar e decrementar quantidade de um item no cupom', async () => {
      render(<PosTerminal />);

      const laranjaBtn = screen.getByText('Laranja Pera');
      fireEvent.click(laranjaBtn);
      fireEvent.click(screen.getByRole('button', { name: /Confirmar Item/i }));

      // Inicialmente 1 un no cupom
      expect(await screen.findByDisplayValue('1')).toBeDefined();

      // Clica no botão de somar (+)
      const plusBtn = screen.getByTitle('Aumentar quantidade');
      fireEvent.click(plusBtn);

      // Quantidade vai para 2 un
      expect(await screen.findByDisplayValue('2')).toBeDefined();
    });

    it('deve remover item do cupom ao clicar no botão de lixeira', async () => {
      render(<PosTerminal />);

      const prodBtn = screen.getByText('Batata Inglesa');
      fireEvent.click(prodBtn);
      fireEvent.click(screen.getByRole('button', { name: /Confirmar Item/i }));

      expect(await screen.findByDisplayValue('1')).toBeDefined();

      const trashBtn = screen.getByTitle('Remover item do cupom');
      fireEvent.click(trashBtn);

      expect(screen.getByText(/Nenhum produto lançado no caixa/i)).toBeDefined();
    });
  });

  describe('4. Formas de Pagamento e Cálculo de Troco', () => {
    it('deve calcular o troco em dinheiro (CASH) em tempo real', async () => {
      render(<PosTerminal />);

      // Adiciona Maçã Gala (R$ 12,00) via passo a passo
      fireEvent.click(screen.getByText('Maçã Gala'));
      fireEvent.click(screen.getByRole('button', { name: /Confirmar Item/i }));
      expect(await screen.findByDisplayValue('1')).toBeDefined();

      // Seleciona Dinheiro e clica em R$ 20.00
      fireEvent.click(screen.getByRole('button', { name: /Dinheiro/i }));
      fireEvent.click(screen.getByRole('button', { name: 'R$ 20.00' }));

      // Troco deve ser R$ 8,00 (20 - 12)
      expect(screen.getByText(/R\$\s*8,00/i)).toBeDefined();
    });

    it('deve avisar se o valor em dinheiro for menor que o total da venda', async () => {
      render(<PosTerminal />);

      // Adiciona Maçã Gala (R$ 12,00)
      fireEvent.click(screen.getByText('Maçã Gala'));
      fireEvent.click(screen.getByRole('button', { name: /Confirmar Item/i }));
      expect(await screen.findByDisplayValue('1')).toBeDefined();

      // Seleciona Dinheiro e clica em R$ 10.00
      fireEvent.click(screen.getByRole('button', { name: /Dinheiro/i }));
      fireEvent.click(screen.getByRole('button', { name: 'R$ 10.00' }));

      // Exibe 'Falta R$ 2.00'
      expect(screen.getByText(/Falta R\$ 2\.00/i)).toBeDefined();

      // Tenta concluir
      const concluirBtn = screen.getByRole('button', { name: /Concluir/i });
      fireEvent.click(concluirBtn);

      expect(screen.getByText(/Montante em dinheiro insuficiente/i)).toBeDefined();
    });

    it('deve exigir seleção de cliente quando a forma de pagamento for Fiado', async () => {
      render(<PosTerminal />);

      fireEvent.click(screen.getByText('Tomate Italiano'));
      fireEvent.click(screen.getByRole('button', { name: /Confirmar Item/i }));
      expect(await screen.findByDisplayValue('1')).toBeDefined();

      // Seleciona Fiado
      fireEvent.click(screen.getByRole('button', { name: /Fiado/i }));

      // Tenta concluir sem escolher cliente
      const concluirBtn = screen.getByRole('button', { name: /Concluir/i });
      fireEvent.click(concluirBtn);

      expect(screen.getByText(/Selecione o cliente para venda na modalidade Fiado/i)).toBeDefined();
    });
  });

  describe('5. Conclusão Segura, Tratamento de Conexão e Comprovante', () => {
    it('deve exibir comprovante com número da venda e limpar cupom SOMENTE após confirmação', async () => {
      const mockSaleResponse = {
        id: 'sale-999',
        saleNumber: 205,
        total: 12.0,
        createdAt: new Date().toISOString(),
        payments: [{ method: 'CASH', amount: 12.0 }],
        operator: { name: 'Mariana Souza' },
      };

      vi.spyOn(global, 'fetch').mockImplementation(async (url: any) => {
        const u = url.toString();
        if (u.includes('/cash/status')) {
          return {
            ok: true,
            json: async () => ({ isOpen: true, session: { id: 's1', status: 'OPEN' } }),
          } as any;
        }
        if (u.includes('/products')) {
          return {
            ok: true,
            json: async () => [
              { id: 'prod-2', name: 'Maçã Gala', unit: 'KG', price: 12.0 },
            ],
          } as any;
        }
        if (u.includes('/sales')) {
          return {
            ok: true,
            json: async () => mockSaleResponse,
          } as any;
        }
        return {
          ok: true,
          json: async () => [],
        } as any;
      });

      render(
        <PosTerminal
          token="fake-jwt-token"
          userName="Mariana Souza"
        />,
      );

      // Adiciona item via passo a passo e aguarda carrinho re-renderizar
      fireEvent.click(await screen.findByText('Maçã Gala'));
      fireEvent.click(await screen.findByRole('button', { name: /Confirmar Item/i }));
      expect(await screen.findByDisplayValue('1')).toBeDefined();

      // Botão Concluir está habilitado
      const concluirBtn = screen.getByRole('button', { name: /Concluir/i });
      expect(concluirBtn.hasAttribute('disabled')).toBe(false);

      // Clica em Concluir
      fireEvent.click(concluirBtn);

      // Deve abrir o comprovante com Venda #205
      await waitFor(() => {
        expect(screen.getByText(/Venda Concluída com Sucesso!/i)).toBeDefined();
        expect(screen.getAllByText(/#205/i).length).toBeGreaterThanOrEqual(1);
      });

      // Fecha o comprovante
      const nextBtn = screen.getByRole('button', { name: /Próxima Venda/i });
      fireEvent.click(nextBtn);

      // Agora o cupom está limpo para o próximo cliente
      expect(screen.getByText(/Nenhum produto lançado no caixa/i)).toBeDefined();
    });

    it('NÃO deve limpar o carrinho se houver erro de rede / perda de conexão durante a finalização', async () => {
      // Simula falha de rede apenas no POST /sales
      vi.spyOn(global, 'fetch').mockImplementation(async (url: any) => {
        const u = url.toString();
        if (u.includes('/cash/status')) {
          return {
            ok: true,
            json: async () => ({ isOpen: true, session: { id: 's1', status: 'OPEN' } }),
          } as any;
        }
        if (u.includes('/products')) {
          return {
            ok: true,
            json: async () => [
              { id: 'prod-6', name: 'Cebola Roxa', unit: 'KG', price: 6.8 },
            ],
          } as any;
        }
        if (u.includes('/sales')) {
          throw new TypeError('Failed to fetch');
        }
        return {
          ok: true,
          json: async () => [],
        } as any;
      });

      render(
        <PosTerminal
          token="fake-jwt-token"
          userName="Mariana Souza"
        />,
      );

      // Adiciona item via passo a passo e aguarda renderização do carrinho
      fireEvent.click(await screen.findByText('Cebola Roxa'));
      fireEvent.click(await screen.findByRole('button', { name: /Confirmar Item/i }));
      expect(await screen.findByDisplayValue('1')).toBeDefined();

      const concluirBtn = screen.getByRole('button', { name: /Concluir/i });
      expect(concluirBtn.hasAttribute('disabled')).toBe(false);

      fireEvent.click(concluirBtn);

      // Deve exibir mensagem de alerta sobre oscilação de conexão
      await waitFor(() => {
        expect(screen.getByText(/Atenção com a Conexão/i)).toBeDefined();
        expect(screen.getByText(/carrinho foi mantido intacto/i)).toBeDefined();
      });

      // O produto NÃO foi perdido e continua no carrinho!
      expect(screen.getAllByText(/Cebola Roxa/i).length).toBeGreaterThan(0);
      expect(screen.getByRole('button', { name: /Verificar Status/i })).toBeDefined();
      expect(screen.getByRole('button', { name: /Reenviar Venda/i })).toBeDefined();
    });
  });

  describe('6. Restrições de Perfil e Acesso do CAIXA', () => {
    it('deve ocultar botões administrativos no cabeçalho para o usuário CAIXA', () => {
      render(
        <Header
          storeName="Supermercado Central"
          userName="João Caixa"
          role="CAIXA"
        />,
      );

      // Exibe badge Caixa
      expect(screen.getByText('Caixa')).toBeDefined();

      // NÃO deve exibir botões de Gerenciador ou Dev
      expect(screen.queryByText('Painel Gerencial')).toBeNull();
      expect(screen.queryByText('Gerenciar Caixas')).toBeNull();
      expect(screen.queryByText('Editar Loja')).toBeNull();
      expect(screen.queryByText('Painel Global')).toBeNull();
      expect(screen.queryByText('Árvore de Perfis')).toBeNull();
    });

    it('deve ocultar o card superior "Frente de Caixa 01" quando hideHeader for true (visão limpa do usuário Caixa)', () => {
      render(
        <PosTerminal
          userName="Carlos Silva"
          storeName="Hortifruti & Mercearia São José"
          hideHeader={true}
        />,
      );

      // O card superior "Frente de Caixa 01" NÃO deve estar no documento
      expect(screen.queryByText(/Frente de Caixa 01/i)).toBeNull();
      expect(screen.queryByText(/TEMPO REAL/i)).toBeNull();

      // Mas os cards de operação de venda continuam normalmente visíveis
      expect(screen.getByPlaceholderText(/Buscar por nome, código ou bipar/i)).toBeDefined();
      expect(screen.getByText(/Teclado de Pesagem/i)).toBeDefined();
      expect(screen.getByText(/Banana Prata/i)).toBeDefined();
      expect(screen.getByText(/TOTAL DA VENDA/i)).toBeDefined();
    });

    it('deve exibir o card superior "Frente de Caixa 01" quando hideHeader for falso ou omitido', () => {
      render(
        <PosTerminal
          userName="Carlos Silva"
          storeName="Hortifruti & Mercearia São José"
          hideHeader={false}
        />,
      );

      // O card superior deve estar presente
      expect(screen.getByText(/Frente de Caixa 01/i)).toBeDefined();
    });
  });

  describe('7. Novo Comércio: Cards de Vendas, Catálogo e Caixa Zerados por Padrão', () => {
    it('deve inicializar os cards de vendas (MetricsBar) estritamente zerados', () => {
      render(<MetricsBar />);

      expect(screen.getByText(/Vendas Hoje/i)).toBeDefined();
      expect(screen.getByText(/Faturamento Mês/i)).toBeDefined();
      expect(screen.getByText(/Ticket Médio/i)).toBeDefined();
      expect(screen.getByText(/Total em Fiado/i)).toBeDefined();

      // Todos os valores iniciam em R$ 0,00
      const zeroCards = screen.getAllByText('R$ 0,00');
      expect(zeroCards.length).toBeGreaterThanOrEqual(4);
    });

    it('deve atualizar os cards de vendas quando o endpoint /dashboard/summary responder', async () => {
      const mockSummary = {
        today: { revenue: '150.00', salesCount: 3, averageTicket: '50.00' },
        month: { revenue: '450.00', salesCount: 10 },
        receivables: { totalPending: '80.00', pendingCount: 2 },
        topSellingProducts: [],
        lowStockAlerts: [],
      };

      vi.spyOn(global, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => mockSummary,
      } as any);

      render(<MetricsBar token="valid-token" />);

      await waitFor(() => {
        expect(screen.getByText('R$ 150,00')).toBeDefined();
        expect(screen.getByText('R$ 450,00')).toBeDefined();
        expect(screen.getByText('R$ 50,00')).toBeDefined();
        expect(screen.getByText('R$ 80,00')).toBeDefined();
      });
    });

    it('deve exibir catálogo zerado com mensagem amigável quando novo comércio não possuir produtos', async () => {
      vi.spyOn(global, 'fetch').mockImplementation((url: any) => {
        if (url.includes('/products')) {
          return Promise.resolve({
            ok: true,
            json: async () => [],
          } as any);
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({ isOpen: false, session: null }),
        } as any);
      });

      render(<PosTerminal token="token-novo-comercio" />);

      await waitFor(() => {
        expect(screen.getByText(/Nenhum produto cadastrado neste comércio/i)).toBeDefined();
      });
    });

    it('deve exibir status "Caixa Fechado" no Header quando isCashOpen for falso', () => {
      render(<Header isCashOpen={false} />);
      expect(screen.getByText(/Caixa Fechado/i)).toBeDefined();
      expect(screen.queryByText(/Caixa Aberto/i)).toBeNull();
    });
  });
});

