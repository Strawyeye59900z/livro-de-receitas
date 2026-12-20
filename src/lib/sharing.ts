"use client";

import { supabaseBrowser } from "./supabase/client";
import { copyPhoto } from "./photos";
import type { SharedRecipe } from "./types";

/** Aceita o link completo (…/r/TOKEN) ou só o código. */
export function extractToken(input: string): string | null {
  const s = input.trim();
  const m = s.match(/\/r\/([A-Za-z0-9_-]+)/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{6,64}$/.test(s) ? s : null;
}

export async function fetchShared(token: string): Promise<SharedRecipe | null> {
  const { data, error } = await supabaseBrowser().rpc("get_shared_recipe", { p_token: token });
  if (error || !data || !Array.isArray(data) || !data.length) return null;
  return data[0] as SharedRecipe;
}

export async function importShared(r: SharedRecipe): Promise<string> {
  const photo = await copyPhoto(r.photo_path);
  const { data, error } = await supabaseBrowser()
    .from("recipes")
    .insert({
      title: r.title,
      description: r.description,
      servings: r.servings,
      ingredients: r.ingredients,
      steps: r.steps,
      photo_path: photo,
      imported_from: r.id || null,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}
