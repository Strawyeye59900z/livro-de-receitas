"use client";

import { useParams } from "next/navigation";
import { RecipeForm } from "@/components/RecipeForm";
import { PageHeader, Spinner } from "@/components/ui";
import { useRecipe } from "@/lib/useRecipe";

export default function EditRecipePage() {
  const { id } = useParams<{ id: string }>();
  const { recipe } = useRecipe(id);
  return (
    <main className="flex-1">
      <PageHeader title="Editar receita" back={`/receitas/${id}`} />
      {recipe === undefined ? (
        <Spinner />
      ) : recipe === null ? (
        <p className="px-4 text-stone-600">Receita não encontrada.</p>
      ) : (
        <RecipeForm recipe={recipe} />
      )}
    </main>
  );
}
