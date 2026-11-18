import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Principal } from '../types';

const apiBaseUrl = import.meta.env.VITE_API_URL ?? '/api/v1';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function responseData<T>(response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const record =
      body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const text = Array.isArray(record.message)
      ? record.message.join('; ')
      : typeof record.message === 'string'
        ? record.message
        : `Yêu cầu thất bại (${response.status})`;
    throw new ApiError(response.status, text);
  }
  return body as T;
}

interface SessionResponse {
  accessToken: string;
  user: Principal;
}
interface AuthContextValue {
  user: Principal | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  request: <T>(path: string, init?: RequestInit) => Promise<T>;
  download: (path: string) => Promise<Blob>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Principal | null>(null);
  const [loading, setLoading] = useState(true);
  const accessToken = useRef<string | null>(null);
  const refreshInFlight = useRef<Promise<string> | null>(null);
  const queryClient = useQueryClient();

  const refresh = useCallback(async (): Promise<string> => {
    if (!refreshInFlight.current) {
      refreshInFlight.current = fetch(`${apiBaseUrl}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      })
        .then((response) => responseData<SessionResponse>(response))
        .then((session) => {
          accessToken.current = session.accessToken;
          setUser(session.user);
          return session.accessToken;
        })
        .catch((error: unknown) => {
          accessToken.current = null;
          setUser(null);
          queryClient.clear();
          throw error;
        })
        .finally(() => {
          refreshInFlight.current = null;
        });
    }
    return refreshInFlight.current;
  }, [queryClient]);

  useEffect(() => {
    void refresh()
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [refresh]);

  const login = useCallback(
    async (username: string, password: string) => {
      const session = await responseData<SessionResponse>(
        await fetch(`${apiBaseUrl}/auth/login`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        }),
      );
      queryClient.clear();
      accessToken.current = session.accessToken;
      setUser(session.user);
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await fetch(`${apiBaseUrl}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      accessToken.current = null;
      setUser(null);
      queryClient.clear();
    }
  }, [queryClient]);

  const request = useCallback(
    async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
      const send = (token: string) => {
        const headers = new Headers(init.headers);
        headers.set('Authorization', `Bearer ${token}`);
        if (init.body && !(init.body instanceof FormData))
          headers.set('Content-Type', 'application/json');
        return fetch(`${apiBaseUrl}${path}`, {
          ...init,
          headers,
          credentials: 'include',
        });
      };
      const token = accessToken.current ?? (await refresh());
      let response = await send(token);
      if (response.status === 401) response = await send(await refresh());
      return responseData<T>(response);
    },
    [refresh],
  );

  const download = useCallback(
    async (path: string): Promise<Blob> => {
      const send = (token: string) =>
        fetch(`${apiBaseUrl}${path}`, {
          credentials: 'include',
          headers: { Authorization: `Bearer ${token}` },
        });
      let response = await send(accessToken.current ?? (await refresh()));
      if (response.status === 401) response = await send(await refresh());
      if (!response.ok) await responseData<unknown>(response);
      return response.blob();
    },
    [refresh],
  );

  return (
    <AuthContext.Provider
      value={{ user, loading, login, logout, request, download }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider is missing');
  return context;
}
