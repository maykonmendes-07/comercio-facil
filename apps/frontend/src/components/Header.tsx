import React from 'react';
import {
  Store,
  Wifi,
  UserCheck,
  ShieldCheck,
  LogOut,
  Users,
  Settings,
  LayoutDashboard,
  ShoppingCart,
  Sun,
  Moon,
  UserCog,
} from 'lucide-react';

export type AppRole = 'DEV' | 'GERENCIADOR' | 'CAIXA' | 'OWNER' | 'OPERATOR';

export interface HeaderProps {
  storeName?: string;
  userName?: string;
  role?: AppRole;
  isOnline?: boolean;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  onLogout?: () => void;
  onOpenStoreSettings?: () => void;
  onOpenTeamManagement?: () => void;
  onOpenDashboard?: () => void;
  onOpenPos?: () => void;
  onOpenEditProfile?: () => void;
  activeView?: 'dashboard' | 'pos';
  isCashOpen?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  storeName = 'Hortifruti & Mercearia Central',
  userName = 'Carlos Silva',
  role = 'CAIXA',
  isOnline = true,
  isCashOpen = true,
  theme = 'light',
  onToggleTheme,
  onLogout,
  onOpenStoreSettings,
  onOpenTeamManagement,
  onOpenDashboard,
  onOpenPos,
  onOpenEditProfile,
  activeView = 'dashboard',
}) => {
  const isDev = role === 'DEV';
  const isManager = role === 'GERENCIADOR' || role === 'OWNER';
  const isCashier = role === 'CAIXA' || role === 'OPERATOR';

  return (
    <header className="shrink-0 bg-white/90 dark:bg-[#070e1c]/80 backdrop-blur-xl border-b border-slate-200 dark:border-slate-700/40 px-4 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-3 select-none text-slate-800 dark:text-white shadow-md shadow-slate-200/50 dark:shadow-black/20 transition-colors duration-200">
      {/* Lado Esquerdo: Logo & Nome da Loja / Plataforma */}
      <div className="flex items-center space-x-3">
        <div className="relative group">
          <img
            src="/logo.png"
            alt="Mercado Fácil Logo"
            className="w-10 h-10 sm:w-11 sm:h-11 object-contain rounded-xl p-0.5 bg-white/95 dark:bg-slate-900/90 border border-sky-400/40 shadow-sm shadow-sky-500/10 transition-transform group-hover:scale-105"
          />
        </div>
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-base font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-1.5">
              <span>Mercado Fácil</span>
              {isDev ? (
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-400/40 font-mono font-bold">
                  DEV MASTER
                </span>
              ) : (
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/40 font-mono font-bold">
                  SaaS v1.0
                </span>
              )}
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-300 flex items-center gap-1.5">
            <Store className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {isDev ? 'Painel Geral da Plataforma' : storeName}
            </span>
          </p>
        </div>
      </div>

      {/* Lado Direito: Ações de Perfis, Status e Botões de Controle */}
      <div className="flex items-center flex-wrap gap-2">
        {/* NO NAVBAR SUPERIOR DO PERFIL DEV: Dashboard e Sair */}
        {isDev ? (
          <>
            {/* Botão Alternador de Tema */}
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                title={theme === 'dark' ? 'Mudar para Modo Claro' : 'Mudar para Modo Escuro'}
                className="touch-btn min-h-[40px] px-3 py-1.5 rounded-xl btn-charcoal text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all shadow-sm"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-4 h-4 text-amber-400" />
                    <span className="hidden sm:inline">Modo Claro</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4 text-sky-600" />
                    <span className="hidden sm:inline">Modo Escuro</span>
                  </>
                )}
              </button>
            )}

            {/* 1. Botão Dashboard */}
            {onOpenDashboard && (
              <button
                type="button"
                onClick={onOpenDashboard}
                title="Ir para a página de Dashboard Geral"
                className={`touch-btn min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all shadow-sm ${
                  activeView === 'dashboard'
                    ? 'btn-steel'
                    : 'btn-charcoal'
                }`}
              >
                <LayoutDashboard className="w-3.5 h-3.5 text-current" />
                <span>Dashboard</span>
              </button>
            )}

            {/* 2. Botão Editar Perfil */}
            {onOpenEditProfile && (
              <button
                type="button"
                onClick={onOpenEditProfile}
                title="Editar seu perfil de acesso (e-mail e senha)"
                className="touch-btn min-h-[40px] px-3.5 py-1.5 rounded-xl btn-charcoal text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all shadow-sm"
              >
                <UserCog className="w-4 h-4 text-sky-500 dark:text-sky-400" />
                <span>Editar Perfil</span>
              </button>
            )}

            {/* 3. Botão Sair */}
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                title="Sair da sessão e voltar para tela de login"
                className="touch-btn min-h-[40px] px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 dark:bg-[#0f1a2e]/90 dark:hover:bg-rose-950/40 border border-slate-200 hover:border-rose-300 dark:border-slate-700/60 dark:hover:border-rose-500/50 text-slate-700 hover:text-rose-600 dark:text-slate-200 dark:hover:text-rose-300 text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all shadow-sm"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                <span>Sair</span>
              </button>
            )}
          </>
        ) : (
          <>
            {/* Status da Sessão de Caixa */}
            {isCashOpen ? (
              <div className="hidden sm:flex items-center space-x-2 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/80 px-3 py-1.5 rounded-lg text-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse"></span>
                <span className="text-emerald-700 dark:text-emerald-300 font-semibold uppercase tracking-wider text-[11px]">
                  Caixa Aberto
                </span>
              </div>
            ) : (
              <div className="hidden sm:flex items-center space-x-2 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/80 px-3 py-1.5 rounded-lg text-xs">
                <span className="w-2 h-2 rounded-full bg-amber-500 dark:bg-amber-400"></span>
                <span className="text-amber-700 dark:text-amber-300 font-semibold uppercase tracking-wider text-[11px]">
                  Caixa Fechado
                </span>
              </div>
            )}

            {/* Status de Conexão */}
            <div
              className={`hidden md:flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                isOnline
                  ? 'bg-slate-100 dark:bg-[#0f1a2e]/80 border-slate-200 dark:border-slate-700/60 text-slate-700 dark:text-slate-200'
                  : 'bg-rose-100 dark:bg-rose-950/80 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              }`}
              title={isOnline ? 'Conexão ativa' : 'Sem conexão'}
            >
              <Wifi className={`w-3.5 h-3.5 ${isOnline ? 'text-emerald-500 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'}`} />
              <span className="font-mono">{isOnline ? 'ONLINE' : 'OFFLINE'}</span>
            </div>

            {/* Ações Exclusivas do Gerenciador */}
            {isManager && (
              <>
                {/* 1. Botão Painel Gerencial (Dashboard da Loja) */}
                {onOpenDashboard && (
                  <button
                    type="button"
                    onClick={onOpenDashboard}
                    title="Acessar o Painel Gerencial e Métricas da Loja"
                    className={`touch-btn min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all shadow-sm ${
                      activeView === 'dashboard'
                        ? 'btn-steel'
                        : 'btn-charcoal'
                    }`}
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-current" />
                    <span className="hidden sm:inline">Painel Gerencial</span>
                  </button>
                )}

                {/* 2. Botão Frente de Caixa (PDV) */}
                {onOpenPos && (
                  <button
                    type="button"
                    onClick={onOpenPos}
                    title="Acessar a Frente de Caixa (PDV) para realizar vendas"
                    className={`touch-btn min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all shadow-sm ${
                      activeView === 'pos'
                        ? 'btn-steel'
                        : 'btn-charcoal'
                    }`}
                  >
                    <ShoppingCart className="w-3.5 h-3.5 text-current" />
                    <span className="hidden sm:inline">PDV / Vendas</span>
                  </button>
                )}

                {onOpenTeamManagement && (
                  <button
                    type="button"
                    onClick={onOpenTeamManagement}
                    title="Gerenciar os operadores de caixa vinculados à loja"
                    className="touch-btn min-h-[40px] px-3 py-1.5 rounded-xl btn-charcoal text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all shadow-sm"
                  >
                    <Users className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span className="hidden md:inline">Gerenciar Caixas</span>
                  </button>
                )}

                {onOpenStoreSettings && (
                  <button
                    type="button"
                    onClick={onOpenStoreSettings}
                    title="Editar dados cadastrais do seu comércio"
                    className="touch-btn min-h-[40px] px-3 py-1.5 rounded-xl btn-charcoal text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all shadow-sm"
                  >
                    <Settings className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    <span className="hidden lg:inline">Editar Loja</span>
                  </button>
                )}
              </>
            )}

            {/* Alternador de Tema (Modo Claro / Modo Escuro) */}
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                title={theme === 'dark' ? 'Mudar para Modo Claro' : 'Mudar para Modo Escuro'}
                className="touch-btn min-h-[40px] px-3 py-1.5 rounded-xl btn-charcoal text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all shadow-sm"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-4 h-4 text-amber-400" />
                    <span className="hidden xl:inline">Modo Claro</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4 text-sky-600" />
                    <span className="hidden xl:inline">Modo Escuro</span>
                  </>
                )}
              </button>
            )}

            {/* Badge do Usuário com Destaque para o Perfil Ativo */}
            <div className="flex items-center space-x-2 bg-slate-100 dark:bg-[#0c182c]/80 border border-slate-200 dark:border-slate-700/60 px-3 py-1.5 rounded-xl text-xs text-slate-700 dark:text-slate-200 shadow-sm">
              <UserCheck className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400 shrink-0" />
              <span className="font-semibold truncate max-w-[120px] sm:max-w-[160px] text-slate-900 dark:text-white">{userName}</span>
              {isManager && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-400/40 shadow-sm flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Gerenciador</span>
                </span>
              )}
              {isCashier && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-400/40 shadow-sm flex items-center gap-1">
                  <span>Caixa</span>
                </span>
              )}
            </div>

            {/* Botão Sair */}
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                title="Sair da sessão e voltar para tela de login"
                className="touch-btn min-h-[40px] px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 dark:bg-[#0f1a2e]/90 dark:hover:bg-rose-950/40 border border-slate-200 hover:border-rose-300 dark:border-slate-700/60 dark:hover:border-rose-500/50 text-slate-700 hover:text-rose-600 dark:text-slate-200 dark:hover:text-rose-300 text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all shadow-sm"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                <span>Sair</span>
              </button>
            )}
          </>
        )}
      </div>
    </header>
  );
};

