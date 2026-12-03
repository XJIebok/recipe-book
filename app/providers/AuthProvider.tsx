"use client";

import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from "react";

export type UserDTO = { id: string; name: string; email: string };
export type AuthStatus = "loading" | "authenticated" | "guest";

type AuthContextValue = {
  user: UserDTO | null;
  status: AuthStatus;
  pending: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, confirmPassword: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function isUser(value: unknown): value is UserDTO {
  if (!value || typeof value !== "object") return false;
  const user = value as Record<string, unknown>;
  return typeof user.id === "string" && typeof user.name === "string" && typeof user.email === "string";
}

// Сервер возвращает errors: string[]. Не показываем технические исключения.
async function request(path: string, options: RequestInit = {}): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, { ...options, credentials: "same-origin", cache: "no-store" });
  } catch {
    throw new Error("Не удалось связаться с сервером. Повторите попытку.");
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const errors = data && typeof data === "object" && "errors" in data ? data.errors : null;
    if (response.status < 500 && Array.isArray(errors) && errors.length && errors.every((item) => typeof item === "string")) {
      throw new Error(errors.join(" "));
    }
    throw new Error("Не удалось выполнить запрос. Повторите попытку.");
  }
  return data;
}

function readUser(data: unknown): UserDTO | null {
  if (data && typeof data === "object" && "user" in data) {
    if (data.user === null) return null;
    if (isUser(data.user)) {
      const { id, name, email } = data.user;
      return { id, name, email };
    }
  }
  throw new Error("Сервер вернул некорректные данные пользователя.");
}

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  // Старый GET /me не должен перезаписать более новое состояние после входа или выхода.
  const version = useRef(0);

  const loadSession = useCallback((signal?: AbortSignal): Promise<void> => {
    if (busy.current || signal?.aborted) {
      return Promise.resolve();
    }

    const current = ++version.current;

    return request("/api/auth/me", { signal })
      .then(readUser)
      .then((next) => {
        if (signal?.aborted || current !== version.current) return;

        setUser(next);
        setStatus(next ? "authenticated" : "guest");
        setError(null);
      })
      .catch((cause: unknown) => {
        if (signal?.aborted || current !== version.current) return;

        setUser(null);
        setStatus("guest");
        setError(
          cause instanceof Error
            ? cause.message
            : "Не удалось проверить сессию."
        );
      });
  }, []);

  const refresh = useCallback(() => loadSession(), [loadSession]);

  useEffect(() => {
    const controller = new AbortController();
    void loadSession(controller.signal);
    return () => controller.abort();
  }, [loadSession]);

  const mutate = useCallback(async (path: string, payload?: Record<string, string>) => {
    if (busy.current) throw new Error("Дождитесь завершения предыдущего запроса.");
    busy.current = true;
    ++version.current;
    setPending(true);
    try {
      const data = await request(path, {
        method: "POST",
        ...(payload ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) } : {}),
      });
      const next = path === "/api/auth/logout" ? null : readUser(data);
      if (path !== "/api/auth/logout" && !next) throw new Error("Сервер не вернул пользователя.");
      setUser(next);
      setStatus(next ? "authenticated" : "guest");
      setError(null);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user, status, pending, error, refresh,
    login: (email, password) => mutate("/api/auth/login", { email, password }),
    register: (name, email, password, confirmPassword) => mutate("/api/auth/register", { name, email, password, confirmPassword }),
    logout: () => mutate("/api/auth/logout"),
  }), [user, status, pending, error, refresh, mutate]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth должен использоваться внутри AuthProvider");
  return context;
}
