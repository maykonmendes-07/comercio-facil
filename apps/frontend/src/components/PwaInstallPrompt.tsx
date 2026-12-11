import React, { useState, useEffect } from 'react';
import { Download, X, Smartphone, Share2, PlusSquare } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const PwaInstallPrompt: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isDismissed, setIsDismissed] = useState<boolean>(false);
  const [isStandalone, setIsStandalone] = useState<boolean>(false);
  const [isIos, setIsIos] = useState<boolean>(false);

  useEffect(() => {
    // 1. Verifica se já está rodando instalado como App (Standalone)
    const checkStandalone =
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(display-mode: standalone)').matches) ||
      (typeof navigator !== 'undefined' && (navigator as any).standalone === true);

    if (checkStandalone) {
      setIsStandalone(true);
      return;
    }

    // 2. Verifica se o usuário já dispensou nesta sessão
    if (sessionStorage.getItem('mercado_facil_pwa_dismissed') === 'true') {
      setIsDismissed(true);
    }

    // 3. Detecta iOS Safari
    const ua = window.navigator.userAgent.toLowerCase();
    const isIosDevice = /iphone|ipad|ipod/.test(ua) && !('MSStream' in window);
    setIsIos(isIosDevice);

    // 4. Captura o evento nativo beforeinstallprompt (Android / Chrome / Edge)
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // Detecta se foi instalado com sucesso
    window.addEventListener('appinstalled', () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    });

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;

    if (choice.outcome === 'accepted') {
      setDeferredPrompt(null);
      setIsStandalone(true);
    }
  };

  const handleDismiss = () => {
    setIsDismissed(true);
    sessionStorage.setItem('mercado_facil_pwa_dismissed', 'true');
  };

  // Se já estiver instalado como app, ou se o usuário fechou o banner, não exibe
  if (isStandalone || isDismissed) {
    return null;
  }

  // Se não tem evento nativo e não é iOS, não precisa poluir a tela
  if (!deferredPrompt && !isIos) {
    return null;
  }

  return (
    <aside
      aria-label="Instalar aplicativo"
      className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:bottom-4 sm:max-w-sm z-50 animate-slideUp"
    >
      <div className="bg-white/95 dark:bg-[#0c182c]/95 border border-sky-400/50 dark:border-sky-500/30 backdrop-blur-xl shadow-2xl rounded-2xl p-3.5 sm:p-4 text-slate-900 dark:text-white transition-all">
        {/* Cabeçalho do Card */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center space-x-2.5">
            <img
              src="/logo.png"
              alt="Mercado Fácil"
              className="w-10 h-10 object-contain rounded-xl p-0.5 bg-white border border-sky-400/30 shadow-sm shrink-0"
            />
            <div>
              <div className="flex items-center gap-1.5">
                <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-tight">
                  Instalar Mercado Fácil
                </h4>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-300 font-bold border border-sky-400/30">
                  App PWA
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-snug mt-0.5">
                Acesse mais rápido em tela cheia no seu celular
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            title="Fechar aviso"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Conteúdo específico por plataforma */}
        <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800/80">
          {deferredPrompt ? (
            <button
              type="button"
              onClick={handleInstallClick}
              className="touch-btn w-full min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md shadow-sky-500/25 active:scale-95 transition-all"
            >
              <Download className="w-4 h-4" />
              <span>Instalar Aplicativo Agora</span>
            </button>
          ) : isIos ? (
            <div className="bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/40 rounded-xl p-2.5 text-[11px] text-slate-700 dark:text-slate-300 space-y-1">
              <p className="font-bold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5" />
                Como instalar no iPhone / iPad:
              </p>
              <ol className="list-decimal list-inside space-y-0.5 text-slate-600 dark:text-slate-300">
                <li className="flex items-center gap-1">
                  1. Toque no botão <Share2 className="w-3 h-3 text-sky-600 inline shrink-0" /> <b>Compartilhar</b>
                </li>
                <li className="flex items-center gap-1">
                  2. Selecione <PlusSquare className="w-3 h-3 text-sky-600 inline shrink-0" /> <b>Adicionar à Tela de Início</b>
                </li>
              </ol>
            </div>
          ) : null}
        </div>
      </div>
    </aside>
  );
};
