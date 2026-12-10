import React, { useState } from "react";
import { Lock, User as UserIcon } from "lucide-react";
import { api, ApiError } from "../lib/api";
import type { User } from "../types";

interface LoginPageProps {
  onSuccess: (token: string, user: User) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess }) => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError("Please enter both username and password.");
      return;
    }
    setLoading(true);
    try {
      const data = await api.login(username.trim(), password);
      onSuccess(data.access_token, data.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Unable to reach server. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-charcoal-950 px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-charcoal-800 bg-white shadow-2xl overflow-hidden">
        <div className="bg-charcoal-900 px-8 py-7 border-b border-gold-500/40">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md border border-gold-400/50 bg-gold-500/15 text-gold-300 font-serif text-lg font-bold">
              M
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-wide text-white">MANNA</h1>
              <p className="text-xs font-medium uppercase tracking-widest text-gold-300">
                Gold Processing Records
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs text-charcoal-300">
            Gold Processing &amp; Record Management System
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 px-8 py-7">
          <div>
            <h2 className="text-lg font-semibold text-charcoal-900">Employee Sign In</h2>
            <p className="mt-0.5 text-xs text-charcoal-500">
              Sign in with your authorized MANNA credentials.
            </p>
          </div>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-700">
              Username
            </label>
            <div className="relative">
              <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-500" />
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                className="w-full rounded-md border border-ivory-200 bg-ivory-50 py-2.5 pl-9 pr-3 text-sm text-charcoal-900 outline-none focus:border-gold-500 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-700">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-500" />
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-md border border-ivory-200 bg-ivory-50 py-2.5 pl-9 pr-3 text-sm text-charcoal-900 outline-none focus:border-gold-500 focus:bg-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-charcoal-900 px-4 py-2.5 text-sm font-semibold text-gold-200 transition hover:bg-charcoal-800 disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign In to MANNA"}
          </button>
        </form>
      </div>
    </div>
  );
};

