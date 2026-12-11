/**
 * Gerenciamento de sessão do usuário no navegador.
 * - Persiste a sessão autenticada para sobreviver ao refresh da página.
 * - Valida a sessão no backend (PostgreSQL) periodicamente: se o usuário for
 *   desativado ou excluído, o acesso é encerrado imediatamente.
 */

export const API_URL = (import.meta.env.VITE_API_URL as string) || 'http://localhost:3000';

const SESSION_KEY = 'comercio_facil_session';

export interface StoredSession {
  name: string;
  email: string;
  role: 'DEV' | 'GERENCIADOR' | 'CAIXA' | 'OWNER' | 'OPERATOR';
  tenantName: string;
  accessToken?: string;
}

export function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    return parsed && parsed.accessToken ? parsed : null;
  } catch {
    return null;
  }
}

export function saveSession(session: StoredSession): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

export type SessionCheckResult =
  | { status: 'valid'; role?: StoredSession['role'] }
  | { status: 'revoked'; message: string }
  | { status: 'offline' };

/**
 * Consulta GET /auth/me. O guard do backend confere no banco se o usuário
 * continua ativo e vinculado a um comércio ativo.
 */
export async function checkSession(token: string): Promise<SessionCheckResult> {
  try {
    const res = await fetch(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });

    if (res.status === 401 || res.status === 403) {
      let message = 'Sua sessão foi encerrada. Faça login novamente.';
      try {
        const body = await res.json();
        if (body?.message) message = String(body.message);
      } catch {
        /* corpo vazio */
      }
      return { status: 'revoked', message };
    }

    if (!res.ok) return { status: 'offline' };

    const data = await res.json();
    return { status: 'valid', role: data?.user?.role };
  } catch {
    return { status: 'offline' };
  }
}
