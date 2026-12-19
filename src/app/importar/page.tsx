"use client";

import { useState } from "react";
import { SharedPreview } from "@/components/SharedPreview";
import { PageHeader } from "@/components/ui";
import { extractToken, fetchShared } from "@/lib/sharing";
import type { SharedRecipe } from "@/lib/types";

export default function ImportPage() {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<{ recipe: SharedRecipe; token: string } | null>(null);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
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

  return (
    <main className="flex-1">
      <PageHeader title={found ? found.recipe.title : "Importar receita"} back={found ? undefined : "/"} />
      {found ? (
        <>
          <div className="px-4 pb-3">
            <button onClick={() => setFound(null)} className="text-sm text-brand">← Procurar outra</button>
          </div>
          <SharedPreview recipe={found.recipe} token={found.token} />
        </>
      ) : (
        <form onSubmit={search} className="space-y-3 px-4">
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
            <button type="button" onClick={paste} className="btn-secondary px-3 text-sm">
              Colar
            </button>
          </div>
          <button disabled={busy} className="btn-primary w-full">
            {busy ? "Procurando…" : "Ver receita"}
          </button>
          {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        </form>
      )}
    </main>
  );
}
