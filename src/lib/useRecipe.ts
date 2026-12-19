"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "./supabase/client";
import type { Recipe } from "./types";

export function useRecipe(id: string | undefined) {
  const [recipe, setRecipe] = useState<Recipe | null | undefined>(undefined);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    supabaseBrowser()
      .from("recipes")
      .select("*")
      .eq("id", id)
      .maybeSingle()
      .then(({ data }) => {
        if (alive) setRecipe((data as Recipe) ?? null);
      });
    return () => {
      alive = false;
    };
  }, [id]);
  return { recipe, setRecipe };
}
