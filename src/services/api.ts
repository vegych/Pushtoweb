export interface AuthStatus {
  required: boolean;
  authenticated: boolean;
  localhost: boolean;
}

export function isNativeApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.AndroidBridge?.isNativeApp?.());
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {}),
    },
  });

  if (response.status === 401) {
    window.dispatchEvent(new CustomEvent('pushtoweb:auth-required'));
  }

  if (!response.ok) {
    let message = `HTTP ${response.status}`;
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore non-JSON errors
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export async function getAuthStatus(): Promise<AuthStatus | null> {
  if (isNativeApp()) return null;
  try {
    return await request<AuthStatus>('/api/auth/status');
  } catch {
    return null;
  }
}

export async function login(password: string): Promise<void> {
  await request<{ success: boolean }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export async function logout(): Promise<void> {
  try {
    await request<{ success: boolean }>('/api/auth/logout', { method: 'POST' });
  } catch {
    // ignore
  }
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  return request<T>(url, init);
}
