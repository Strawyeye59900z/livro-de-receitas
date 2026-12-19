"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { SharedRecipe } from "@/lib/types";
import { importShared } from "@/lib/sharing";
import { supabaseBrowser } from "@/lib/supabase/client";
import { RecipeBody } from "./RecipeBody";
import { DownloadIcon } from "./icons";

export function SharedPreview({ recipe, token }: { recipe: SharedRecipe; token: string }) {
  const router = useRouter();
  const [servings, setServings] = useState(recipe.servings);
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabaseBrowser()
      .auth.getUser()
      .then(({ data }) => setLoggedIn(Boolean(data.user)));
  }, []);

  async function doImport() {
    if (!loggedIn) {
      router.push(`/login?next=${encodeURIComponent(`/r/${token}`)}`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const id = await importShared(recipe);
      router.replace(`/receitas/${id}`);
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : "Não foi possível importar.");
    }
  }

  return (
    <>
      <RecipeBody recipe={recipe} servings={servings} onServings={setServings} />
      <div className="pb-safe sticky bottom-0 z-10 bg-gradient-to-t from-cream via-cream px-4 pt-6 pb-4">
        {error && <p className="mb-2 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button onClick={doImport} disabled={busy || loggedIn === null} className="btn-primary w-full text-lg shadow-lg">
          <DownloadIcon />
          {busy ? "Importando…" : loggedIn === false ? "Entrar e importar" : "Importar para meu livro"}
        </button>
      </div>
    </>
  );
}
