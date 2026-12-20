"use client";

import { useState } from "react";
import { SharedPreview } from "@/components/SharedPreview";
import { PageHeader } from "@/components/ui";
import { extractToken, fetchShared } from "@/lib/sharing";
import { AI_PROMPT, parseRecipeText } from "@/lib/recipeText";
import type { SharedRecipe } from "@/lib/types";

type Mode = "link" | "ia";

export default function ImportPage() {
  const [mode, setMode] = useState<Mode>("link");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [found, setFound] = useState<{ recipe: SharedRecipe; token: string } | null>(null);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (mode === "ia") {
      try {
        setFound({ recipe: parseRecipeText(input), token: "" });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Não foi possível ler a receita.");
      }
      return;
    }
    const token = extractToken(input);
    if (!token) return setError("Cole o link completo ou o código da receita.");
    setBusy(true);
    const recipe = await fetchShared(token);
    setBusy(false);
    if (!recipe) return setError("Não encontramos uma receita com esse link ou código.");
    setFound({ recipe, token });
  }

  async function paste() {
    try {
      const t = await navigator.clipboard.readText();
      if (t) setInput(t);
    } catch {
      /* sem permissão */
    }
  }

  async function copyPrompt() {
    await navigator.clipboard.writeText(AI_PROMPT);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function switchMode(m: Mode) {
    setMode(m);
    setInput("");
    setError(null);
  }

  return (
    <main className="flex-1">
      <PageHeader title={found ? found.recipe.title : "Importar receita"} back={found ? undefined : "/"} />
      {found ? (
        <>
          <div className="px-4 pb-3">
            <button onClick={() => setFound(null)} className="text-sm text-brand">← Voltar</button>
          </div>
          <SharedPreview recipe={found.recipe} token={found.token} />
        </>
      ) : (
        <form onSubmit={search} className="space-y-3 px-4">
          <div className="grid grid-cols-2 rounded-2xl bg-stone-200/70 p-1 text-sm font-semibold">
            {([["link", "Link ou código"], ["ia", "Texto da IA"]] as const).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className={`rounded-xl py-2.5 ${mode === m ? "bg-white text-stone-900 shadow-sm" : "text-stone-600"}`}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === "link" ? (
            <>
              <p className="text-stone-600">
                Cole o link que alguém compartilhou com você (ou só o código) para ver a receita e salvar uma cópia.
              </p>
              <div className="flex gap-2">
                <input
                  className="input flex-1"
                  placeholder="https://…/r/abc123 ou abc123"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  autoCapitalize="off"
                  autoCorrect="off"
                />
                <button type="button" onClick={paste} className="btn-secondary px-3 text-sm">Colar</button>
              </div>
            </>
          ) : (
            <>
              <ol className="list-decimal space-y-1 pl-5 text-sm text-stone-700">
                <li>Copie o prompt abaixo e cole no chat da IA (Claude, ChatGPT…).</li>
                <li>No fim do prompt, escreva a receita que você quer.</li>
                <li>Copie a resposta inteira da IA e cole aqui.</li>
              </ol>
              <button type="button" onClick={copyPrompt} className="btn-secondary w-full">
                {copied ? "Prompt copiado!" : "Copiar prompt para a IA"}
              </button>
              <div className="relative">
                <textarea
                  rows={8}
                  className="input font-mono text-xs"
                  placeholder='{ "titulo": "…", "porcoes": 4, "ingredientes": [ … ], "etapas": [ … ] }'
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                />
                <button type="button" onClick={paste} className="btn-secondary absolute right-2 bottom-3 px-3 py-1.5 text-sm">
                  Colar
                </button>
              </div>
            </>
          )}

          <button disabled={busy || !input.trim()} className="btn-primary w-full">
            {busy ? "Procurando…" : "Ver receita"}
          </button>
          {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        </form>
      )}
    </main>
  );
}
