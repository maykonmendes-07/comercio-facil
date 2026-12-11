import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { Header, AppRole } from './components/Header';
import { MetricsBar } from './components/MetricsBar';
import { PosTerminal } from './components/PosTerminal';
import { LoginPage } from './components/LoginPage';
import { PwaInstallPrompt } from './components/PwaInstallPrompt';
import { loadSession, saveSession, clearSession, checkSession, API_URL } from './lib/session';
import { useRealtimeSync } from './lib/realtime';

// Code-Splitting Dinâmico: Carrega os dashboards e modais administrativos sob demanda
const DevDashboard = lazy(() =>
  import('./components/DevDashboard').then((m) => ({ default: m.DevDashboard }))
);
const ManagerDashboard = lazy(() =>
  import('./components/ManagerDashboard').then((m) => ({ default: m.ManagerDashboard }))
);
const TeamManagementModal = lazy(() =>
  import('./components/TeamManagementModal').then((m) => ({ default: m.TeamManagementModal }))
);
const StoreSettingsModal = lazy(() =>
  import('./components/StoreSettingsModal').then((m) => ({ default: m.StoreSettingsModal }))
);
const EditProfileModal = lazy(() =>
  import('./components/EditProfileModal').then((m) => ({ default: m.EditProfileModal }))
);

const ViewLoadingFallback: React.FC<{ label?: string }> = ({ label = 'Carregando painel...' }) => (
  <div className="flex-1 flex flex-col items-center justify-center p-8 text-sky-600 dark:text-sky-400 min-h-[300px]">
    <div className="w-8 h-8 border-2 border-sky-500 border-t-transparent rounded-full animate-spin mb-2" />
    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 font-sans">{label}</span>
  </div>
);

interface AuthUser {
  name: string;
  email: string;
  role: AppRole;
  tenantName: string;
  accessToken?: string;
}

/**
 * Rotas da aplicação mantidas no hash da URL (#/rota).
 * Ao recarregar a página (F5), o navegador preserva o hash e o sistema
 * reabre exatamente a mesma tela em que o usuário estava.
 */
type AppRoute =
  | 'dashboard'
  | 'pdv'
  | 'equipe'
  | 'configuracoes-loja';

const DEV_ROUTES: AppRoute[] = ['dashboard'];
const MANAGER_ROUTES: AppRoute[] = ['dashboard', 'pdv', 'equipe', 'configuracoes-loja'];
const CASHIER_ROUTES: AppRoute[] = ['pdv'];

/** Intervalo de verificação da sessão no banco (usuário desativado/excluído) */
const SESSION_CHECK_INTERVAL_MS = 5000;

function readRouteFromHash(): string {
  return window.location.hash.replace(/^#\/?/, '').trim();
}

function allowedRoutesFor(role: AppRole): AppRoute[] {
  if (role === 'DEV') return DEV_ROUTES;
  if (role === 'GERENCIADOR' || role === 'OWNER') return MANAGER_ROUTES;
  return CASHIER_ROUTES;
}

function defaultRouteFor(role: AppRole): AppRoute {
  if (role === 'DEV' || role === 'GERENCIADOR' || role === 'OWNER') return 'dashboard';
  return 'pdv';
}

function resolveRoute(role: AppRole, raw: string): AppRoute {
  const allowed = allowedRoutesFor(role);
  return (allowed as string[]).includes(raw) ? (raw as AppRoute) : defaultRouteFor(role);
}

export type ThemeMode = 'light' | 'dark';

function getInitialTheme(): ThemeMode {
  const saved = localStorage.getItem('comercio_facil_theme');
  if (saved === 'light' || saved === 'dark') {
    return saved;
  }
  return 'light'; // Modo Claro padrão conforme a identidade da logo
}

export const App: React.FC = () => {
  // Controle de tema claro/escuro reativo e persistente no localStorage
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    }
    localStorage.setItem('comercio_facil_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Sessão restaurada do armazenamento local (sobrevive ao refresh)
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => loadSession());
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);

  // Rota atual sincronizada com o hash da URL
  const [rawRoute, setRawRoute] = useState<string>(() => readRouteFromHash());

  useEffect(() => {
    const onHashChange = () => setRawRoute(readRouteFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const route: AppRoute | null = currentUser ? resolveRoute(currentUser.role, rawRoute) : null;

  // Normaliza o hash na URL caso a rota seja inválida para o perfil
  useEffect(() => {
    if (route && rawRoute !== route) {
      window.history.replaceState(null, '', `#/${route}`);
      setRawRoute(route);
    }
  }, [route, rawRoute]);

  const navigate = useCallback((next: AppRoute) => {
    if (readRouteFromHash() !== next) {
      window.location.hash = `/${next}`;
    }
    setRawRoute(next);
  }, []);

  const handleLoginSuccess = (user: AuthUser) => {
    setSessionNotice(null);
    saveSession(user);
    setCurrentUser(user);
    const target = defaultRouteFor(user.role);
    window.location.hash = `/${target}`;
    setRawRoute(target);
  };

  const handleLogout = useCallback((notice?: string) => {
    clearSession();
    setCurrentUser(null);
    setSessionNotice(notice ?? null);
    window.history.replaceState(null, '', window.location.pathname);
    setRawRoute('');
  }, []);

  const handleStoreUpdated = (newName: string) => {
    if (currentUser) {
      const updated = { ...currentUser, tenantName: newName };
      saveSession(updated);
      setCurrentUser(updated);
    }
  };

  // Verificação contínua no banco: se o usuário for desativado ou excluído,
  // perde o acesso imediatamente (logout automático com aviso).
  const token = currentUser?.accessToken;
  const [isCashOpen, setIsCashOpen] = useState<boolean>(false);

  // Consulta status de caixa do comércio autenticado
  useEffect(() => {
    if (!token) return;
    fetch(`${API_URL}/cash/status`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setIsCashOpen(Boolean(data.isOpen));
        }
      })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    const verify = async () => {
      const result = await checkSession(token);
      if (cancelled) return;
      if (result.status === 'revoked') {
        handleLogout(result.message);
      } else if (result.status === 'valid' && result.role) {
        // Perfil alterado no banco: reflete imediatamente
        setCurrentUser((prev) => {
          if (!prev || prev.role === result.role) return prev;
          const updated = { ...prev, role: result.role as AppRole };
          saveSession(updated);
          return updated;
        });
      }
    };

    verify();
    const interval = window.setInterval(verify, SESSION_CHECK_INTERVAL_MS);
    const onFocus = () => verify();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [token, handleLogout]);

  // Sincronização em tempo real e Revogação Imediata de Sessão
  useRealtimeSync(token, {
    onCashOpened: () => setIsCashOpen(true),
    onCashClosed: () => setIsCashOpen(false),
    onAuthRevoked: (data) => {
      handleLogout(data?.reason || 'Sua conta de usuário foi desativada pelo administrador.');
    },
    onTenantSuspended: (data) => {
      handleLogout(data?.reason || 'O estabelecimento comercial foi suspenso.');
    },
  });

  // Se não autenticado, exibe a tela de login
  if (!currentUser || !route) {
    return (
      <LoginPage
        onLoginSuccess={handleLoginSuccess}
        notice={sessionNotice}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  // Regra de Permissões:
  // 1. DEV: Acesso total (métricas, todas lojas, usuários, edição)
  // 2. GERENCIADOR / OWNER: Vê dashboard executivo da sua loja, edição da loja e equipe de caixas
  // 3. CAIXA / OPERATOR: Acesso restrito EXCLUSIVAMENTE aos cards referentes à venda (PosTerminal)
  const isDev = currentUser.role === 'DEV';
  const isManager = currentUser.role === 'GERENCIADOR' || currentUser.role === 'OWNER';
  const isCashier = currentUser.role === 'CAIXA' || currentUser.role === 'OPERATOR';

  const homeRoute = defaultRouteFor(currentUser.role);
  const isTeamManagementOpen = route === 'equipe';
  const isStoreSettingsOpen = route === 'configuracoes-loja';

  return (
    <div className="h-[100dvh] max-h-[100dvh] w-screen overflow-hidden bg-slate-50 dark:bg-[#050a15] bg-midnight-gradient text-slate-900 dark:text-white flex flex-col selection:bg-sky-500 selection:text-white transition-colors duration-200">
      {/* Cabeçalho com ações de perfis e logout */}
      <Header
        storeName={currentUser.tenantName}
        userName={currentUser.name}
        role={currentUser.role}
        theme={theme}
        onToggleTheme={toggleTheme}
        onLogout={() => handleLogout()}
        onOpenStoreSettings={() => navigate('configuracoes-loja')}
        onOpenTeamManagement={() => navigate('equipe')}
        onOpenDashboard={() => navigate('dashboard')}
        onOpenPos={() => navigate('pdv')}
        onOpenEditProfile={() => setIsEditProfileOpen(true)}
        activeView={route === 'dashboard' ? 'dashboard' : 'pos'}
        isCashOpen={isCashOpen}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto p-3 sm:p-5 flex flex-col space-y-4 overflow-y-auto min-h-0">
        {/* PERFIL DEV: Dashboard Geral de Todos os Comércios (Sem cards de venda do PDV) */}
        {isDev && (
          <Suspense fallback={<ViewLoadingFallback label="Carregando painel geral da plataforma..." />}>
            <DevDashboard token={currentUser.accessToken} />
          </Suspense>
        )}

        {/* PERFIL GERENCIADOR: Painel Executivo / Dashboard OU Frente de Caixa (PDV) */}
        {isManager && (
          <>
            {route === 'dashboard' ? (
              <Suspense fallback={<ViewLoadingFallback label="Carregando indicadores do comércio..." />}>
                <ManagerDashboard
                  token={currentUser.accessToken}
                  onOpenPos={() => navigate('pdv')}
                  onOpenTeam={() => navigate('equipe')}
                  onOpenSettings={() => navigate('configuracoes-loja')}
                />
              </Suspense>
            ) : (
              <>
                <div className="animate-fadeIn">
                  <MetricsBar token={currentUser.accessToken} />
                </div>
                <PosTerminal
                  token={currentUser.accessToken}
                  userName={currentUser.name}
                  storeName={currentUser.tenantName}
                />
              </>
            )}
          </>
        )}

        {/* PERFIL CAIXA: Estritamente os Cards de Venda do PDV (sem cards informativos/cabeçalho) */}
        {isCashier && (
          <PosTerminal
            token={currentUser.accessToken}
            userName={currentUser.name}
            storeName={currentUser.tenantName}
            hideHeader={true}
          />
        )}
      </main>

      <footer className="shrink-0 bg-white/80 dark:bg-[#060c18]/80 backdrop-blur-lg border-t border-slate-200 dark:border-slate-800/80 px-4 py-2 text-center text-xs text-slate-500 dark:text-slate-400 font-mono flex items-center justify-center gap-2 transition-colors duration-200">
        <div className="flex items-center justify-center gap-2">
          <span>Comércio Fácil — Mercado Fácil &copy; {new Date().getFullYear()}</span>
        </div>
      </footer>

      {/* Modais de Interação com Isolamento Estrito de Papéis */}
      {isManager && (
        <Suspense fallback={null}>
          <TeamManagementModal
            isOpen={isTeamManagementOpen}
            onClose={() => navigate(homeRoute)}
            token={currentUser.accessToken}
          />
          <StoreSettingsModal
            isOpen={isStoreSettingsOpen}
            onClose={() => navigate(homeRoute)}
            currentStoreName={currentUser.tenantName}
            onStoreUpdated={handleStoreUpdated}
            token={currentUser.accessToken}
          />
        </Suspense>
      )}

      {/* Modal de Edição de Perfil de Acesso (DEV) */}
      <Suspense fallback={null}>
        <EditProfileModal
          isOpen={isEditProfileOpen}
          onClose={() => setIsEditProfileOpen(false)}
          token={currentUser.accessToken}
          currentEmail={currentUser.email}
          currentName={currentUser.name}
          onProfileUpdated={(updated) => {
            const newSession = {
              ...currentUser,
              email: updated.email,
              name: updated.name || currentUser.name,
            };
            setCurrentUser(newSession);
            saveSession(newSession);
          }}
        />
      </Suspense>

      {/* Banner Flutuante de Instalação PWA */}
      <PwaInstallPrompt />
    </div>
  );
};

export default App;
