import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { API_BASE_URL, AUTH_TOKEN_KEY } from "../lib/api";
import { AuthContext, type User } from "./useAuth";

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(AUTH_TOKEN_KEY)
  );
  const [user, setUser] = useState<User | null>(null);
  const [resolvedToken, setResolvedToken] = useState<string | null>(null);

  useEffect(() => {
    if (!token || (user !== null && resolvedToken === token)) {
      return;
    }

    const controller = new AbortController();

    const fetchCurrUser = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/users/me`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        });

        // clean out expired or invalid tokens from localStorage
        // this way, the app cleanly resets to logged out state
        if (!response.ok) {
          localStorage.removeItem(AUTH_TOKEN_KEY);
          setToken(null);
          setUser(null);
          setResolvedToken(null);
          return;
        }
        const data: User = await response.json();
        setUser(data);
        setResolvedToken(token);
      } catch {
        if (controller.signal.aborted) {
          return;
        }
        setUser(null);
        setResolvedToken(token);
      }
    };

    fetchCurrUser();

    return () => {
      controller.abort();
    };
  }, [token, user, resolvedToken]);

  const logout = useCallback(() => {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    setToken(null);
    setUser(null);
    setResolvedToken(null);
  }, []);

  const login = useCallback((newToken: string, newUser: User) => {
    localStorage.setItem(AUTH_TOKEN_KEY, newToken);
    setUser(newUser);
    setResolvedToken(newToken);
    setToken(newToken);
  }, []);

  const activeUser = token ? user : null;
  const isLoading = Boolean(token) && user === null && resolvedToken !== token;

  return (
    <AuthContext.Provider
      value={{ user: activeUser, token, isLoading, login, logout, setUser }}
    >
      {children}
    </AuthContext.Provider>
  );
};