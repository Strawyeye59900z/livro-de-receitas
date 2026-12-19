export type BaseUnit = "g" | "ml" | "un" | "a_gosto";

export interface Ingredient {
  id: string;
  name: string;
  /** Quantidade na unidade base, para `servings` porções. null quando "a gosto". */
  amount: number | null;
  unit: BaseUnit;
  /** Como o usuário digitou (ex.: "1 ½ xícara"), só para referência. */
  original?: string;
}

export interface Step {
  id: string;
  text: string;
  /** Duração do timer em segundos, ou null se a etapa não tem timer. */
  duration: number | null;
}

export interface Recipe {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  servings: number;
  ingredients: Ingredient[];
  steps: Step[];
  photo_path: string | null;
  share_token: string | null;
  imported_from: string | null;
  created_at: string;
  updated_at: string;
}

export type SharedRecipe = Pick<
  Recipe,
  "id" | "title" | "description" | "servings" | "ingredients" | "steps" | "photo_path"
>;
