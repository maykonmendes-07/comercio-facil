import React, { useState } from 'react';
import { Store, Lock, Mail, ArrowRight, AlertCircle, Sun, Moon } from 'lucide-react';
import { loginSchema } from '../lib/schemas';
import { AppRole } from './Header';
import { API_URL } from '../lib/session';
import { PwaInstallPrompt } from './PwaInstallPrompt';

interface LoginPageProps {
  onLoginSuccess: (user: {
    name: string;
    email: string;
    role: AppRole;
    tenantName: string;
    accessToken?: string;
  }) => void;
  notice?: string | null;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  notice,
  theme = 'light',
  onToggleTheme,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string; general?: string }>({});
  const [isLoading, setIsLoading] = useState(false);

  const performLogin = async (userEmail: string, userPass: string) => {
    setIsLoading(true);
    setErrors({});

    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: userEmail.trim().toLowerCase(), password: userPass }),
      });

      if (res.ok) {
        const data = await res.json();
        onLoginSuccess({
          name: data.user.name,
          email: data.user.email,
          role: data.user.role,
          tenantName: data.user.tenant?.name || 'Comércio Fácil',
          accessToken: data.accessToken,
        });
      } else {
        const errData = await res.json().catch(() => ({}));
        setErrors({ general: errData.message || 'Credenciais inválidas. Verifique seu e-mail e senha.' });
      }
    } catch {
      setErrors({ general: 'Erro ao conectar com o servidor. Tente novamente mais tarde.' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const result = loginSchema.safeParse({ email, password });
    if (!result.success) {
      const fieldErrors: { email?: string; password?: string } = {};
      result.error.issues.forEach((issue) => {
        if (issue.path[0] === 'email') fieldErrors.email = issue.message;
        if (issue.path[0] === 'password') fieldErrors.password = issue.message;
      });
      setErrors(fieldErrors);
      return;
    }

    performLogin(email, password);
  };

  return (
    <div className="fixed inset-0 h-[100dvh] w-screen max-w-[100vw] overflow-hidden bg-slate-50 dark:bg-[#050a15] bg-midnight-gradient flex flex-col justify-center items-center p-3 sm:p-4 text-slate-900 dark:text-white selection:bg-sky-500 selection:text-white transition-colors duration-200">
      {/* Botão de Alternância de Tema no Canto Superior Direito */}
      {onToggleTheme && (
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Mudar para Modo Claro' : 'Mudar para Modo Escuro'}
          className="absolute top-4 right-4 touch-btn min-h-[40px] px-3.5 py-1.5 rounded-xl btn-charcoal text-xs font-bold flex items-center gap-1.5 shadow-md z-20"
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

      {/* Reflexos sutis de fundo contidos (sem gerar scroll horizontal/vertical) */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute w-[32rem] h-[32rem] bg-sky-500/10 dark:bg-sky-500/10 rounded-full blur-3xl -top-20 -left-20" />
        <div className="absolute w-[32rem] h-[32rem] bg-emerald-500/10 dark:bg-blue-600/10 rounded-full blur-3xl -bottom-20 -right-20" />
      </div>

      <div className="relative w-full max-w-md max-h-[96dvh] overflow-hidden glass-panel rounded-2xl p-5 sm:p-7 shadow-2xl flex flex-col justify-between border border-slate-200 dark:border-slate-700/50">
        {/* Logo & Headline */}
        <div className="text-center mb-3 sm:mb-4 flex flex-col items-center">
          <div className="relative mb-2 flex items-center justify-center">
            <img
              src="/logo.png"
              alt="Mercado Fácil Logo"
              className="w-56 sm:w-72 md:w-80 h-auto max-h-32 sm:max-h-40 object-contain drop-shadow-2xl hover:scale-105 transition-transform duration-200"
            />
          </div>
          <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight flex items-center justify-center gap-2">
            <span>Mercado Fácil</span>
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 flex items-center justify-center gap-1.5 font-medium">
            <Store className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>Controle Financeiro & Frente de Caixa Rápida</span>
          </p>
        </div>

        {/* Aviso de sessão encerrada */}
        {notice && !errors.general && (
          <div className="mb-3.5 p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2 animate-fadeIn">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500 dark:text-amber-400" />
            <span>{notice}</span>
          </div>
        )}

        {errors.general && (
          <div className="mb-3.5 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2 animate-fadeIn">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500 dark:text-rose-400" />
            <span>{errors.general}</span>
          </div>
        )}

        {/* Formulário de Login */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              E-mail de Acesso
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="caixa@comerciofacil.com"
                className="w-full bg-slate-100 dark:bg-[#070d19]/90 border border-slate-300 dark:border-slate-700/60 rounded-xl pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all shadow-inner"
              />
            </div>
            {errors.email && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{errors.email}</span>
              </p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Senha de Acesso
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-slate-100 dark:bg-[#070d19]/90 border border-slate-300 dark:border-slate-700/60 rounded-xl pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all shadow-inner"
              />
            </div>
            {errors.password && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{errors.password}</span>
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="touch-btn w-full min-h-[46px] rounded-xl btn-steel text-white font-black text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 active:scale-95 transition-all mt-1"
          >
            <span>{isLoading ? 'Autenticando...' : 'Entrar no Sistema'}</span>
            <ArrowRight className="w-4 h-4 text-white" />
          </button>
        </form>
      </div>

      {/* Banner de Instalação PWA */}
      <PwaInstallPrompt />
    </div>
  );
};
