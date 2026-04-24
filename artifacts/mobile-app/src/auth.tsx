import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

const API_BASE = "/api/";
const STORAGE_KEY = "xx_mobile_auth_v1";

export type AuthUser = {
  id: string;
  username: string;
  label: string;
  employeeId: string;
  employee: { id: string; name: string; designation: string } | null;
};

type AuthCtx = {
  user: AuthUser | null;
  login: (u: string, p: string) => Promise<{ ok: boolean; error?: string }>;
  loginAs: (employee: { id: string; name: string; designation: string }) => void;
  logout: () => void;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setUser(JSON.parse(raw) as AuthUser);
    } catch {
      // ignore
    }
  }, []);

  const login = useCallback(
    async (username: string, password: string) => {
      try {
        const r = await fetch(`${API_BASE}mobile-login`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ username, password }),
        });
        if (!r.ok) {
          const j = (await r.json().catch(() => ({}))) as { error?: string };
          return { ok: false, error: j?.error ?? "Login failed" };
        }
        const j = (await r.json()) as { user: AuthUser };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(j.user));
        setUser(j.user);
        return { ok: true };
      } catch {
        return { ok: false, error: "Network error" };
      }
    },
    [],
  );

  const loginAs = useCallback(
    (employee: { id: string; name: string; designation: string }) => {
      const fake: AuthUser = {
        id: `dev_${employee.id}`,
        username: employee.name,
        label: employee.name,
        employeeId: employee.id,
        employee: {
          id: employee.id,
          name: employee.name,
          designation: employee.designation,
        },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fake));
      setUser(fake);
    },
    [],
  );

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, login, loginAs, logout }),
    [user, login, loginAs, logout],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be inside AuthProvider");
  return v;
}

export function LoginScreen() {
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Please enter username and password.");
      return;
    }
    setError(null);
    setBusy(true);
    const r = await login(username.trim(), password);
    setBusy(false);
    if (!r.ok) setError(r.error ?? "Login failed");
  }

  return (
    <div className="min-h-screen w-full bg-slate-50 flex justify-center">
      <div className="w-full max-w-md flex flex-col min-h-screen bg-white">
        <div className="flex-1 flex flex-col justify-center px-6">
          <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
            XX
          </div>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">
            Sign in
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Use your mobile credentials to continue.
          </p>

          <form onSubmit={submit} className="mt-6 space-y-3">
            <div>
              <label className="text-[11px] uppercase tracking-wider text-slate-500">
                Username
              </label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoCapitalize="none"
                autoCorrect="off"
                className="mt-1 w-full h-11 px-3 rounded-lg border border-slate-200 bg-white text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] uppercase tracking-wider text-slate-500">
                Password
              </label>
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type="password"
                className="mt-1 w-full h-11 px-3 rounded-lg border border-slate-200 bg-white text-sm"
              />
            </div>
            {error && (
              <div className="text-xs text-rose-600">{error}</div>
            )}
            <button
              type="submit"
              disabled={busy}
              className="mt-2 w-full h-11 rounded-lg bg-slate-900 text-white text-sm font-medium disabled:opacity-60"
            >
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
