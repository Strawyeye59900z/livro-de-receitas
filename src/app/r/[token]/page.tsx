"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { SharedPreview } from "@/components/SharedPreview";
import { PageHeader, Spinner } from "@/components/ui";
import { fetchShared } from "@/lib/sharing";
import type { SharedRecipe } from "@/lib/types";

export default function SharedRecipePage() {
  const { token } = useParams<{ token: string }>();
  const [recipe, setRecipe] = useState<SharedRecipe | null | undefined>(undefined);

  useEffect(() => {
    fetchShared(token).then(setRecipe);
  }, [token]);

  return (
    <main className="flex-1">
      <PageHeader title={recipe?.title ?? "Receita compartilhada"} />
      {recipe === undefined ? (
        <Spinner />
      ) : recipe === null ? (
        <div className="px-4 text-center">
          <p className="mt-10 text-stone-600">Este link não existe mais ou o dono parou de compartilhar.</p>
          <Link href="/" className="btn-secondary mt-6">Ir para meu livro</Link>
        </div>
      ) : (
        <SharedPreview recipe={recipe} token={token} />
      )}
    </main>
  );
}
