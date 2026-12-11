import React from 'react';
import { Shield, ChevronDown, CheckCircle2, XCircle, X, Sparkles, Store, ShoppingCart } from 'lucide-react';

interface ProfileTreeModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentRole: 'DEV' | 'GERENCIADOR' | 'CAIXA' | 'OWNER' | 'OPERATOR';
}

export const ProfileTreeModal: React.FC<ProfileTreeModalProps> = ({
  isOpen,
  onClose,
  currentRole,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-5 sm:p-7 shadow-2xl transition-colors duration-200">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-300 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Árvore de Perfis e Permissões do Sistema</span>
                <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                  RBAC Hierárquico
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Estrutura de acessos em 3 níveis: Dev Master &rarr; Gerenciador da Loja &rarr; Operador de Caixa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Árvore Hierárquica Visual */}
        <div className="py-6 space-y-6">
          {/* NÍVEL 1: USUÁRIO DEV */}
          <div
            className={`rounded-2xl p-5 border transition-all ${
              currentRole === 'DEV'
                ? 'bg-purple-500/10 border-purple-500 ring-2 ring-purple-500/30 shadow-lg'
                : 'bg-slate-200/70 dark:bg-slate-800/50 border-purple-300 dark:border-purple-900/60'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-purple-500 text-white flex items-center justify-center font-black text-sm shadow">
                  1
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">Usuário Dev</h3>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800">
                      Super Admin / Master
                    </span>
                    {currentRole === 'DEV' && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                        Seu Perfil Atual
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nível Mais Alto &bull; Acesso a todos os sistemas, comércios, usuários e configurações globais
                  </p>
                </div>
              </div>
              <Sparkles className="w-5 h-5 text-purple-500" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-2 border-t border-purple-200 dark:border-purple-900/40">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-purple-500 shrink-0" />
                <span>Acesso a todos os comércios e estabelecimentos (Multitenancy total)</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-purple-500 shrink-0" />
                <span>Gestão global de usuários (Criar Devs, Gerenciadores e Caixas)</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-purple-500 shrink-0" />
                <span>Edição irrestrita de cadastros, estoques e parâmetros técnicos</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-purple-500 shrink-0" />
                <span>Herança completa de todas as funções do Gerenciador e do Caixa</span>
              </div>
            </div>
          </div>

          {/* Conector Hierárquico 1 -> 2 */}
          <div className="flex flex-col items-center -my-3">
            <div className="w-0.5 h-6 bg-slate-300 dark:bg-slate-700" />
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-400 font-mono">
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Gerencia e administra</span>
            </div>
            <div className="w-0.5 h-6 bg-slate-300 dark:bg-slate-700" />
          </div>

          {/* NÍVEL 2: USUÁRIO GERENCIADOR */}
          <div
            className={`rounded-2xl p-5 border transition-all ${
              currentRole === 'GERENCIADOR' || currentRole === 'OWNER'
                ? 'bg-amber-500/10 border-amber-500 ring-2 ring-amber-500/30 shadow-lg'
                : 'bg-slate-200/70 dark:bg-slate-800/50 border-amber-300 dark:border-amber-900/60'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black text-sm shadow">
                  2
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">Usuário Gerenciador</h3>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                      Gestão do Comércio & Equipe
                    </span>
                    {(currentRole === 'GERENCIADOR' || currentRole === 'OWNER') && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                        Seu Perfil Atual
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Acesso exclusivo ao seu comércio &bull; Edição da loja, dashboards executivos e gestão dos caixas
                  </p>
                </div>
              </div>
              <Store className="w-5 h-5 text-amber-500" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-2 border-t border-amber-200 dark:border-amber-900/40">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Edição cadastral do seu comércio (Razão social, nome fantasia, documento)</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Dashboard de Venda Diária, Faturamento do Mês e Ticket Médio</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Total em Fiado (Controle de crediário/caderno e contas a receber)</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Curva de Saída/Vendas (Top produtos mais vendidos) & Alertas de estoque</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Gerenciamento dos perfis de caixas abaixo dele (cadastrar e ativar/desativar)</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                <span>Bloqueado para acessar dados ou configurações de outros comércios</span>
              </div>
            </div>
          </div>

          {/* Conector Hierárquico 2 -> 3 */}
          <div className="flex flex-col items-center -my-3">
            <div className="w-0.5 h-6 bg-slate-300 dark:bg-slate-700" />
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-400 font-mono">
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Opera e atende vendas</span>
            </div>
            <div className="w-0.5 h-6 bg-slate-300 dark:bg-slate-700" />
          </div>

          {/* NÍVEL 3: USUÁRIO CAIXA */}
          <div
            className={`rounded-2xl p-5 border transition-all ${
              currentRole === 'CAIXA' || currentRole === 'OPERATOR'
                ? 'bg-emerald-500/10 border-emerald-500 ring-2 ring-emerald-500/30 shadow-lg'
                : 'bg-slate-200/70 dark:bg-slate-800/50 border-emerald-300 dark:border-emerald-900/60'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center font-black text-sm shadow">
                  3
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">Usuário Caixa</h3>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                      Operação PDV
                    </span>
                    {(currentRole === 'CAIXA' || currentRole === 'OPERATOR') && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                        Seu Perfil Atual
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Focado estritamente na venda &bull; Acesso restrito apenas aos cards referentes à operação de venda
                  </p>
                </div>
              </div>
              <ShoppingCart className="w-5 h-5 text-emerald-500" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-2 border-t border-emerald-200 dark:border-emerald-900/40">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Card de Catálogo Rápido e Pesquisa de Produtos (F2)</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Card de Teclado Numérico Touch / Balança de Pesagem Fracionada</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Card de Ticket da Venda / Carrinho de Compras em tempo real</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Card de Formas de Pagamento (Dinheiro, PIX, Débito, Crédito, Fiado)</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                <span>Sem acesso a faturamento mensal, ticket médio ou total em fiado</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                <span>Sem acesso à edição do comércio ou gestão de outros usuários</span>
              </div>
            </div>
          </div>
        </div>

        {/* Rodapé com botão de fechar */}
        <div className="pt-4 border-t border-slate-300 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="touch-btn min-h-[42px] px-5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 font-semibold text-xs text-slate-800 dark:text-slate-200 transition-all shadow-sm"
          >
            Entendido, fechar árvore
          </button>
        </div>
      </div>
    </div>
  );
};
