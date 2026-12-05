import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api } from "./api";
import { clearSession, loadSession, LOGOUT_EVENT, saveSession, type Session } from "./session";
import type { User } from "./types";

interface AuthValue {
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

// wraps the whole app so any page or component can ask "who's logged in?"
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(loadSession);

  // logged out somewhere else (expired token, log out button) -> update everything
  useEffect(() => {
    const onLogout = () => setSession(null);
    window.addEventListener(LOGOUT_EVENT, onLogout);
    return () => window.removeEventListener(LOGOUT_EVENT, onLogout);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const next = await api.login(email, password);
    saveSession(next);
    setSession(next);
  }, []);

  // create the account, then log straight in so there's no second form to fill in
  const signup = useCallback(
    async (name: string, email: string, password: string) => {
      await api.signup(name, email, password);
      await login(email, password);
    },
    [login],
  );

  const logout = useCallback(() => clearSession(), []);

  const value = useMemo(
    () => ({ user: session?.user ?? null, login, signup, logout }),
    [session, login, signup, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}
