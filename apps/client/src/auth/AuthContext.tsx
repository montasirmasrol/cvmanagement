import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api } from "../api/client";

type RoleName = "CANDIDATE" | "RECRUITER" | "ADMIN";

type User = {
  id: string;
  email: string;
  displayName?: string;
  roles: RoleName[];
  preferredLanguage?: string;
  preferredTheme?: string;
  emailVerified?: boolean;
};

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName?: string) => Promise<{ requiresVerification?: boolean; message?: string }>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  hasRole: (...roles: RoleName[]) => boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    try {
      const res = await api.get("/auth/me");
      setUser(res.data);
      if (res.data.preferredTheme) document.documentElement.setAttribute("data-bs-theme", res.data.preferredTheme);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }

  async function login(email: string, password: string) {
    const res = await api.post("/auth/login", { email, password });
    setUser(res.data);
    if (res.data.preferredTheme) document.documentElement.setAttribute("data-bs-theme", res.data.preferredTheme);
  }

  async function register(email: string, password: string, displayName?: string) {
    const res = await api.post("/auth/register", { email, password, displayName });
    if (res.data.requiresVerification) return res.data;
    setUser(res.data);
    return res.data;
  }

  async function logout() {
    await api.post("/auth/logout");
    setUser(null);
  }

  function hasRole(...roles: RoleName[]) {
    if (!user) return false;
    if (user.roles.includes("ADMIN")) return true;
    return roles.some((r) => user.roles.includes(r));
  }

  useEffect(() => {
    const theme = localStorage.getItem("theme");
    if (theme) document.documentElement.setAttribute("data-bs-theme", theme);
    refresh();
  }, []);

  const value = useMemo(() => ({ user, loading, login, register, logout, refresh, hasRole }), [user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
