"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { photoUrl, supabaseBrowser } from "@/lib/supabase/client";
import { formatTotalTime, normalize } from "@/lib/units";
import type { Recipe } from "@/lib/types";
import { PageHeader, Spinner } from "@/components/ui";
import { BookIcon, ClockIcon, DownloadIcon, PlusIcon, UsersIcon } from "@/components/icons";

type Row = Pick<Recipe, "id" | "title" | "servings" | "photo_path" | "steps" | "ingredients">;

export default function HomePage() {
  const [recipes, setRecipes] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    supabaseBrowser()
      .from("recipes")
      .select("id,title,servings,photo_path,steps,ingredients")
      .order("updated_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) setError(error.message);
        setRecipes((data as Row[]) ?? []);
      });
  }, []);

  const filtered = useMemo(() => {
    if (!recipes) return null;
    const n = normalize(q);
    if (!n) return recipes;
    return recipes.filter(
      (r) => normalize(r.title).includes(n) || r.ingredients.some((i) => normalize(i.name).includes(n)),
    );
  }, [recipes, q]);

  return (
    <main className="flex-1">
      <PageHeader
        title="Minhas receitas"
        right={
          <Link href="/importar" className="btn-ghost text-sm" aria-label="Importar receita">
            <DownloadIcon className="h-5 w-5" /> Importar
          </Link>
        }
      />

      <div className="px-4">
        {recipes && recipes.length > 3 && (
          <input
            type="search"
            placeholder="Buscar por nome ou ingrediente"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="input mb-4"
          />
        )}

        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {!filtered ? (
          <Spinner />
        ) : recipes!.length === 0 ? (
          <div className="mt-12 flex flex-col items-center text-center">
            <div className="mb-4 rounded-3xl bg-brand-soft p-5 text-brand">
              <BookIcon className="h-10 w-10" />
            </div>
            <h2 className="text-lg font-semibold">Seu livro está vazio</h2>
            <p className="mt-1 max-w-xs text-stone-600">
              Cadastre sua primeira receita ou importe uma que alguém compartilhou com você.
            </p>
            <div className="mt-6 flex gap-3">
              <Link href="/receitas/nova" className="btn-primary">
                <PlusIcon className="h-5 w-5" /> Nova receita
              </Link>
              <Link href="/importar" className="btn-secondary">
                Importar
              </Link>
            </div>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3">
            {filtered.map((r) => {
              const total = r.steps.reduce((acc, s) => acc + (s.duration ?? 0), 0);
              const img = photoUrl(r.photo_path);
              return (
                <li key={r.id}>
                  <Link href={`/receitas/${r.id}`} className="card block overflow-hidden active:scale-[0.98] transition">
                    <div className="aspect-[4/3] bg-brand-soft">
                      {img ? (
                        <img src={img} alt="" className="h-full w-full object-cover" loading="lazy" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-4xl font-bold text-brand/40">
                          {r.title.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <h3 className="line-clamp-2 font-semibold leading-tight">{r.title}</h3>
                      <div className="mt-1.5 flex items-center gap-3 text-xs text-stone-500">
                        <span className="flex items-center gap-1">
                          <UsersIcon className="h-3.5 w-3.5" /> {r.servings}
                        </span>
                        {total > 0 && (
                          <span className="flex items-center gap-1">
                            <ClockIcon className="h-3.5 w-3.5" /> {formatTotalTime(total)}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {recipes && recipes.length > 0 && (
        <Link
          href="/receitas/nova"
          className="fixed right-5 bottom-24 z-20 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-lg active:bg-brand-dark mb-[env(safe-area-inset-bottom)]"
          aria-label="Nova receita"
        >
          <PlusIcon className="h-7 w-7" />
        </Link>
      )}
    </main>
  );
}
