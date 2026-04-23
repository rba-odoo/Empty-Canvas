import { useEffect, useState } from "react";

const API_BASE = "/api/";
const STORAGE_KEY = "siteEngineer.session";

type SessionEmployee = {
  id: string;
  name: string;
  designation: string;
};

type Session = {
  id: string;
  username: string;
  employeeId?: string;
  employee: SessionEmployee | null;
};

function isSiteEngineer(designation: string): boolean {
  return designation.toLowerCase().includes("site engineer");
}

function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Session;
    if (!parsed?.employee || !isSiteEngineer(parsed.employee.designation)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function LoginScreen({ onLogin }: { onLogin: (s: Session) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError("Enter username and password");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}mobile-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        user?: Session;
      };
      if (!res.ok || !data.ok || !data.user) {
        setError(data.error || "Invalid credentials");
        return;
      }
      const emp = data.user.employee;
      if (!emp || !isSiteEngineer(emp.designation)) {
        setError(
          "This account is not a Site Engineer. Ask your administrator.",
        );
        return;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data.user));
      onLogin(data.user);
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gray-50 px-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm bg-white border border-gray-200 rounded-lg p-6 space-y-4 shadow-sm"
      >
        <div>
          <h1 className="text-lg font-semibold text-gray-900">
            Site Engineer
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Sign in with the credentials issued by your Principal Designer.
          </p>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-gray-700">Username</label>
          <input
            type="text"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full text-sm px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-gray-900"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-gray-700">Password</label>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full text-sm px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-gray-900"
          />
        </div>
        {error && (
          <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1.5">
            {error}
          </div>
        )}
        <button
          type="submit"
          disabled={loading}
          className="w-full text-sm font-medium px-3 py-2 rounded-md bg-gray-900 text-white hover:bg-gray-800 disabled:opacity-60"
        >
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
}

function Dashboard({ session, onLogout }: { session: Session; onLogout: () => void }) {
  return (
    <div className="min-h-screen w-full bg-gray-50 flex flex-col">
      <header className="border-b border-gray-200 bg-white px-4 py-3 flex items-center justify-between">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-gray-900 truncate">
            {session.employee?.name ?? session.username}
          </div>
          <div className="text-[11px] text-gray-500 truncate">
            {session.employee?.designation ?? "Site Engineer"}
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="text-xs px-2.5 py-1.5 rounded-md border border-gray-300 hover:bg-gray-100"
        >
          Sign out
        </button>
      </header>
      <main className="flex-1" />
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setSession(loadSession());
    setReady(true);
  }, []);

  if (!ready) return null;

  if (!session) {
    return <LoginScreen onLogin={setSession} />;
  }

  return (
    <Dashboard
      session={session}
      onLogout={() => {
        localStorage.removeItem(STORAGE_KEY);
        setSession(null);
      }}
    />
  );
}
