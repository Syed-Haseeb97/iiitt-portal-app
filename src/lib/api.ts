const BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const TOKEN_KEY = 'iiitt_portal_token';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly isNetwork = false,
    public readonly isTimeout = false,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
  get isAuthError(): boolean {
    return this.status === 401 || this.status === 403;
  }
  get isRetryable(): boolean {
    return this.isNetwork || this.isTimeout || this.status === 429 || this.status >= 500;
  }
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage quota errors
  }
}

export interface ApiFetchOptions extends RequestInit {
  timeoutMs?: number;
  retries?: number;
}

export async function apiFetch<T>(path: string, init: ApiFetchOptions = {}): Promise<T> {
  const { timeoutMs = 12000, retries, ...reqInit } = init;
  const method = (reqInit.method || 'GET').toUpperCase();
  const maxAttempts = 1 + (retries ?? (method === 'GET' ? 2 : 0));

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const signal = reqInit.signal
      ? typeof AbortSignal !== 'undefined' && 'any' in AbortSignal
        ? AbortSignal.any([reqInit.signal, controller.signal])
        : controller.signal
      : controller.signal;

    try {
      const token = getStoredToken();
      const headers = new Headers(reqInit.headers || {});
      if (!headers.has('Content-Type') && reqInit.body) {
        headers.set('Content-Type', 'application/json');
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }

      const res = await fetch(`${BASE_URL}${path}`, {
        ...reqInit,
        headers,
        signal,
      });

      const text = await res.text();
      let data: unknown = {};
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = {};
        }
      }

      if (!res.ok) {
        const parsed = data as { error?: string; retryAfterSeconds?: number };
        const msg = parsed?.error || `Request failed (${res.status})`;
        const retryAfter = typeof parsed?.retryAfterSeconds === 'number' ? parsed.retryAfterSeconds : undefined;
        const err = new ApiError(msg, res.status, false, false, retryAfter);
        if (err.isRetryable && attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, 300 * 2 ** attempt + Math.random() * 150));
          continue;
        }
        throw err;
      }
      return data as T;
    } catch (e: unknown) {
      if (e instanceof ApiError) throw e;
      const isTimeout = e instanceof DOMException && e.name === 'AbortError' && !reqInit.signal?.aborted;
      const err = new ApiError(
        isTimeout ? 'Request timed out' : 'Network unavailable',
        0,
        !isTimeout,
        isTimeout,
      );
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 300 * 2 ** attempt + Math.random() * 150));
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new ApiError('Network unavailable', 0, true);
}
