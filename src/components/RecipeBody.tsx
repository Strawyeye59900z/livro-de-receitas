"use client";

import type { SharedRecipe } from "@/lib/types";
import { describeDuration, ingredientLine } from "@/lib/units";
import { photoUrl } from "@/lib/supabase/client";
import { Stepper } from "./ui";
import { ClockIcon } from "./icons";

export function RecipeBody({
  recipe,
  servings,
  onServings,
}: {
  recipe: SharedRecipe;
  servings: number;
  onServings: (n: number) => void;
}) {
  const factor = servings / recipe.servings;
  const img = photoUrl(recipe.photo_path);
  const total = recipe.steps.reduce((a, s) => a + (s.duration ?? 0), 0);

  return (
    <div className="px-4">
      {img && <img src={img} alt="" className="mb-4 aspect-[4/3] w-full rounded-2xl object-cover" />}
      {recipe.description && <p className="mb-4 whitespace-pre-line text-stone-700">{recipe.description}</p>}

      <div className="card mb-6 flex items-center justify-between p-3">
        <div>
          <p className="font-semibold">Porções</p>
          {servings !== recipe.servings && (
            <p className="text-xs text-stone-500">receita original: {recipe.servings}</p>
          )}
        </div>
        <Stepper value={servings} onChange={onServings} />
      </div>

      <section className="mb-8">
        <h2 className="mb-3 text-lg font-bold">Ingredientes</h2>
        <ul className="card divide-y divide-stone-100">
          {recipe.ingredients.map((ing) => {
            const { qty, name } = ingredientLine(ing, factor);
            return (
              <li key={ing.id} className="flex items-baseline gap-3 px-4 py-3">
                <span className="w-24 shrink-0 text-right font-semibold tabular-nums text-brand">{qty}</span>
                <span className="min-w-0 flex-1">
                  {name}
                  {ing.original && factor === 1 && (
                    <span className="block text-xs text-stone-400">{ing.original}</span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 flex items-center justify-between text-lg font-bold">
          Modo de preparo
          {total > 0 && (
            <span className="flex items-center gap-1 text-sm font-normal text-stone-500">
              <ClockIcon className="h-4 w-4" /> {describeDuration(total)} de timers
            </span>
          )}
        </h2>
        <ol className="space-y-3">
          {recipe.steps.map((s, i) => (
            <li key={s.id} className="card flex gap-3 p-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="whitespace-pre-line">{s.text}</p>
                {s.duration ? (
                  <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600">
                    <ClockIcon className="h-3.5 w-3.5" /> {describeDuration(s.duration)}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
