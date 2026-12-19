"use client";

import { RecipeForm } from "@/components/RecipeForm";
import { PageHeader } from "@/components/ui";

export default function NewRecipePage() {
  return (
    <main className="flex-1">
      <PageHeader title="Nova receita" back="/" />
      <RecipeForm />
    </main>
  );
}
