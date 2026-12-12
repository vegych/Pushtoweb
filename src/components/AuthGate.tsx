import React, { createContext, useContext, useEffect, useState } from 'react';
import { Lock, LogIn, LogOut, ShieldCheck } from 'lucide-react';
import { AuthStatus, getAuthStatus, isNativeApp, login, logout } from '../services/api';
import { Language } from '../utils/i18n';

interface AuthContextValue {
  required: boolean;
  authenticated: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  required: false,
  authenticated: true,
  logout: async () => {},
});

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

function text(lang: Language, ru: string, en: string): string {
  return lang === 'ru' ? ru : en;
}

export const AuthGate: React.FC<{ lang: Language; children: React.ReactNode }> = ({ lang, children }) => {
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const refresh = async () => {
    setLoading(true);
    const next = await getAuthStatus();
    setStatus(next);
    setLoading(false);
  };

  useEffect(() => {
    if (isNativeApp()) {
      setStatus({ required: false, authenticated: true, localhost: true });
      setLoading(false);
      return;
    }
    void refresh();
  }, []);

  useEffect(() => {
    const handler = () => {
      setStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
    };
    window.addEventListener('pushtoweb:auth-required', handler);
    return () => window.removeEventListener('pushtoweb:auth-required', handler);
  }, []);

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(password);
      setPassword('');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : text(lang, 'Не удалось войти', 'Sign in failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-3 text-sm font-medium">
          <span className="w-4 h-4 rounded-full border-2 border-sky-500 border-t-transparent animate-spin" aria-hidden="true" />
          {text(lang, 'Проверка доступа…', 'Checking access…')}
        </div>
      </div>
    );
  }

  if (status?.required && !status.authenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4">
        <main className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xl">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/10 border border-sky-500/20 text-sky-500 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">PushToWeb</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {text(lang, 'Панель управления защищена паролем', 'The control panel is password protected')}
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="panel-password" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                {text(lang, 'Пароль панели', 'Panel password')}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="panel-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:border-sky-500"
                  placeholder="••••••••"
                  required
                />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                {text(
                  lang,
                  'Задаётся переменной окружения PANEL_PASSWORD на сервере.',
                  'Set with the PANEL_PASSWORD environment variable on the server.'
                )}
              </p>
            </div>

            {error && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || !password}
              className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              {submitting ? text(lang, 'Вход…', 'Signing in…') : text(lang, 'Войти', 'Sign in')}
            </button>
          </form>
        </main>
      </div>
    );
  }

  return (
    <AuthContext.Provider
      value={{
        required: Boolean(status?.required),
        authenticated: status?.authenticated ?? true,
        logout: handleLogout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
