"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { RecipeBody } from "@/components/RecipeBody";
import { PageHeader, Spinner } from "@/components/ui";
import { EditIcon, PotIcon, ShareIcon, TrashIcon } from "@/components/icons";
import { useRecipe } from "@/lib/useRecipe";
import { useCooking } from "@/lib/cooking";
import { supabaseBrowser } from "@/lib/supabase/client";
import { deletePhoto } from "@/lib/photos";

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
}

export default function RecipePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { recipe, setRecipe } = useRecipe(id);
  const { startSession, sessions } = useCooking();
  const [servings, setServings] = useState(4);
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (recipe) setServings(recipe.servings);
  }, [recipe]);

  if (recipe === undefined) return <Spinner />;
  if (recipe === null)
    return (
      <main className="flex-1">
        <PageHeader title="Receita" back="/" />
        <p className="px-4 text-stone-600">Receita não encontrada.</p>
      </main>
    );

  const shareUrl = recipe.share_token ? `${window.location.origin}/r/${recipe.share_token}` : null;
  const alreadyCooking = sessions.filter((s) => s.recipeId === recipe.id).length;

  async function ensureShare() {
    if (!recipe) return;
    let token = recipe.share_token;
    if (!token) {
      token = newToken();
      const { error } = await supabaseBrowser().from("recipes").update({ share_token: token }).eq("id", recipe.id);
      if (error) return alert("Não foi possível gerar o link.");
      setRecipe({ ...recipe, share_token: token });
    }
    setShareOpen(true);
  }

  async function sendLink(url: string) {
    try {
      await navigator.share({ title: recipe!.title, text: `Receita: ${recipe!.title}`, url });
    } catch {
      /* cancelado */
    }
  }

  async function stopSharing() {
    if (!recipe) return;
    await supabaseBrowser().from("recipes").update({ share_token: null }).eq("id", recipe.id);
    setRecipe({ ...recipe, share_token: null });
    setShareOpen(false);
  }

  async function remove() {
    if (!recipe || !confirm(`Apagar “${recipe.title}”? Isso não pode ser desfeito.`)) return;
    const { error } = await supabaseBrowser().from("recipes").delete().eq("id", recipe.id);
    if (error) return alert("Não foi possível apagar.");
    await deletePhoto(recipe.photo_path);
    router.replace("/");
  }

  function cook() {
    if (!recipe) return;
    const sid = startSession(recipe, servings);
    router.push(`/cozinhar?s=${sid}`);
  }

  return (
    <main className="flex-1">
      <PageHeader
        title={recipe.title}
        back="/"
        right={
          <>
            <button onClick={ensureShare} className="btn-ghost px-2" aria-label="Compartilhar">
              <ShareIcon />
            </button>
            <Link href={`/receitas/${recipe.id}/editar`} className="btn-ghost px-2" aria-label="Editar">
              <EditIcon />
            </Link>
          </>
        }
      />

      <RecipeBody recipe={recipe} servings={servings} onServings={setServings} />

      <div className="px-4 pb-6">
        <button onClick={remove} className="btn-ghost w-full text-red-600">
          <TrashIcon className="h-5 w-5" /> Apagar receita
        </button>
      </div>

      <div className="sticky bottom-24 z-10 px-4">
        <button onClick={cook} className="btn-primary w-full text-lg shadow-lg">
          <PotIcon /> Começar a cozinhar
        </button>
        {alreadyCooking > 0 && (
          <p className="mt-1 text-center text-xs text-stone-500">
            Você já está fazendo esta receita — isso abre mais uma.
          </p>
        )}
      </div>

      {shareOpen && shareUrl && (
        <div className="fixed inset-0 z-40 flex items-end bg-black/40" onClick={() => setShareOpen(false)}>
          <div
            className="pb-safe w-full rounded-t-3xl bg-white p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-1 text-lg font-bold">Compartilhar receita</h2>
            <p className="mb-4 text-sm text-stone-600">
              Quem tiver este link pode ver a receita e importar uma cópia para o próprio livro.
            </p>
            <div className="mb-3 break-all rounded-xl bg-stone-100 p-3 font-mono text-sm">{shareUrl}</div>
            <p className="mb-4 text-sm text-stone-600">
              Código: <strong className="font-mono">{recipe.share_token}</strong>
            </p>
            <div className="mb-2 flex gap-2">
              {"share" in navigator && (
                <button onClick={() => sendLink(shareUrl)} className="btn-primary flex-1">
                  <ShareIcon className="h-5 w-5" /> Enviar
                </button>
              )}
              <button
                onClick={async () => {
                  await navigator.clipboard.writeText(shareUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="btn-secondary flex-1"
              >
                {copied ? "Copiado!" : "Copiar link"}
              </button>
            </div>
            <button onClick={stopSharing} className="btn-ghost w-full text-red-600">
              Parar de compartilhar
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
