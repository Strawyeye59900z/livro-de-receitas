"use client";

import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { BookIcon } from "@/components/icons";
import {
  MIN_PASSWORD, USERNAME_RULES, isValidUsername, normalizeUsername, usernameToEmail,
} from "@/lib/username";

function readNext(): string {
  const n = new URLSearchParams(window.location.search).get("next");
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/";
}

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn(u: string) {
    const { error } = await supabaseBrowser().auth.signInWithPassword({
      email: usernameToEmail(u),
      password,
    });
    if (error) {
      setBusy(false);
      setError(/invalid/i.test(error.message) ? "Usuário ou senha incorretos." : "Não foi possível entrar. Tente de novo.");
      return;
    }
    window.location.replace(readNext());
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const u = normalizeUsername(username);
    if (!isValidUsername(u)) return setError(`Nome de usuário: ${USERNAME_RULES}.`);
    if (password.length < MIN_PASSWORD) return setError(`A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`);

    setBusy(true);
    if (mode === "signup") {
      if (password !== confirm) {
        setBusy(false);
        return setError("As senhas não conferem.");
      }
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: u, password }),
      }).catch(() => null);
      if (!res || !res.ok) {
        const data = res ? ((await res.json().catch(() => ({}))) as { error?: string }) : {};
        setBusy(false);
        return setError(data.error ?? "Sem conexão. Tente de novo.");
      }
    }
    await signIn(u);
  }

  function switchMode(m: "login" | "signup") {
    setMode(m);
    setError(null);
    setConfirm("");
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-brand text-white shadow-lg">
            <BookIcon className="h-11 w-11" />
          </div>
          <h1 className="text-3xl font-bold">Livro de receitas</h1>
          <p className="mt-2 text-stone-600">Suas receitas, porções certas e timers na cozinha.</p>
        </div>

        <div className="mb-5 grid grid-cols-2 rounded-2xl bg-stone-200/70 p-1 text-sm font-semibold">
          {(["login", "signup"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => switchMode(m)}
              className={`rounded-xl py-2.5 ${mode === m ? "bg-white text-stone-900 shadow-sm" : "text-stone-600"}`}
            >
              {m === "login" ? "Entrar" : "Criar conta"}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="label" htmlFor="username">Nome de usuário</label>
            <input
              id="username"
              required
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="input"
              placeholder="ex.: maria"
            />
            {mode === "signup" && <p className="mt-1 text-xs text-stone-500">{USERNAME_RULES}.</p>}
          </div>
          <div>
            <label className="label" htmlFor="password">Senha</label>
            <input
              id="password"
              type="password"
              required
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input"
            />
          </div>
          {mode === "signup" && (
            <div>
              <label className="label" htmlFor="confirm">Repita a senha</label>
              <input
                id="confirm"
                type="password"
                required
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="input"
              />
            </div>
          )}

          <button disabled={busy} className="btn-primary w-full">
            {busy ? "Aguarde…" : mode === "login" ? "Entrar" : "Criar conta e entrar"}
          </button>
        </form>

        {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        <p className="mt-6 text-center text-xs text-stone-500">
          Você continua conectado neste aparelho até tocar em “Sair” nos Ajustes.
        </p>
      </div>
    </main>
  );
}
