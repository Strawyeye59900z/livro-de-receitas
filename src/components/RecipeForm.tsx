"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Ingredient, Recipe, Step } from "@/lib/types";
import { INPUT_UNITS, formatAmount, toBase, toFormValues } from "@/lib/units";
import { photoUrl, supabaseBrowser } from "@/lib/supabase/client";
import { deletePhoto, uploadPhoto } from "@/lib/photos";
import { Stepper } from "./ui";
import { CameraIcon, DownIcon, PlusIcon, TrashIcon, UpIcon, XIcon } from "./icons";

interface IngRow {
  key: string;
  quantity: string;
  unitId: string;
  name: string;
  original?: string;
}

interface StepRow {
  key: string;
  text: string;
  minutes: string;
  seconds: string;
}

const uid = () => crypto.randomUUID();

function ingToRow(i: Ingredient): IngRow {
  const f = toFormValues(i);
  return { key: i.id || uid(), quantity: f.quantity, unitId: f.unitId, name: i.name, original: i.original };
}

function stepToRow(s: Step): StepRow {
  const d = s.duration ?? 0;
  return {
    key: s.id || uid(),
    text: s.text,
    minutes: d ? String(Math.floor(d / 60)) : "",
    seconds: d % 60 ? String(d % 60) : "",
  };
}

const emptyIng = (): IngRow => ({ key: uid(), quantity: "", unitId: "g", name: "" });
const emptyStep = (): StepRow => ({ key: uid(), text: "", minutes: "", seconds: "" });

function move<T>(arr: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (j < 0 || j >= arr.length) return arr;
  const copy = [...arr];
  [copy[i], copy[j]] = [copy[j], copy[i]];
  return copy;
}

const GROUPS = ["Métrico", "Medidas caseiras", "Imperial", "Outros"] as const;

export function RecipeForm({ recipe }: { recipe?: Recipe }) {
  const router = useRouter();
  const [title, setTitle] = useState(recipe?.title ?? "");
  const [description, setDescription] = useState(recipe?.description ?? "");
  const [servings, setServings] = useState(recipe?.servings ?? 4);
  const [ings, setIngs] = useState<IngRow[]>(
    recipe?.ingredients.length ? recipe.ingredients.map(ingToRow) : [emptyIng()],
  );
  const [steps, setSteps] = useState<StepRow[]>(recipe?.steps.length ? recipe.steps.map(stepToRow) : [emptyStep()]);
  const [photoPath, setPhotoPath] = useState<string | null>(recipe?.photo_path ?? null);
  const [newPhoto, setNewPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const preview = useMemo(() => (newPhoto ? URL.createObjectURL(newPhoto) : photoUrl(photoPath)), [newPhoto, photoPath]);

  const setIng = (i: number, patch: Partial<IngRow>) =>
    setIngs((prev) => prev.map((r, k) => (k === i ? { ...r, ...patch, original: undefined } : r)));
  const setStep = (i: number, patch: Partial<StepRow>) =>
    setSteps((prev) => prev.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const ingredients: Ingredient[] = [];
    for (const r of ings) {
      if (!r.name.trim() && !r.quantity.trim()) continue;
      if (!r.name.trim()) return setError("Há um ingrediente sem nome.");
      const conv = toBase(r.quantity, r.unitId, r.name);
      if (!conv) return setError(`Quantidade inválida em “${r.name}”.`);
      const unit = INPUT_UNITS.find((u) => u.id === r.unitId)!;
      const isMetricBase = ["g", "ml", "un", "a_gosto"].includes(r.unitId);
      ingredients.push({
        id: r.key,
        name: r.name.trim(),
        amount: conv.amount,
        unit: conv.unit,
        original: r.original ?? (isMetricBase ? undefined : `${r.quantity.trim()} ${unit.label.replace(/\s*\(.*\)$/, "")}`),
      });
    }

    const stepList: Step[] = [];
    for (const r of steps) {
      if (!r.text.trim()) continue;
      const secs = (Number(r.minutes) || 0) * 60 + (Number(r.seconds) || 0);
      stepList.push({ id: r.key, text: r.text.trim(), duration: secs > 0 ? Math.round(secs) : null });
    }

    if (!title.trim()) return setError("Dê um nome para a receita.");
    if (!stepList.length) return setError("Adicione pelo menos uma etapa.");

    setBusy(true);
    try {
      let finalPhoto = photoPath;
      if (newPhoto) {
        finalPhoto = await uploadPhoto(newPhoto);
      }
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        servings,
        ingredients,
        steps: stepList,
        photo_path: finalPhoto,
      };
      const sb = supabaseBrowser();
      let id = recipe?.id;
      if (id) {
        const { error } = await sb.from("recipes").update(payload).eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await sb.from("recipes").insert(payload).select("id").single();
        if (error) throw error;
        id = data.id as string;
      }
      if (recipe?.photo_path && recipe.photo_path !== finalPhoto) await deletePhoto(recipe.photo_path);
      router.replace(`/receitas/${id}`);
      router.refresh();
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : "Não foi possível salvar.");
    }
  }

  return (
    <form onSubmit={save} className="space-y-6 px-4 pb-8">
      {/* Foto */}
      <div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setNewPhoto(f);
            e.target.value = "";
          }}
        />
        {preview ? (
          <div className="relative overflow-hidden rounded-2xl">
            <img src={preview} alt="" className="aspect-[4/3] w-full object-cover" />
            <div className="absolute right-2 bottom-2 flex gap-2">
              <button type="button" onClick={() => fileRef.current?.click()} className="btn-secondary py-2 text-sm">
                Trocar
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewPhoto(null);
                  setPhotoPath(null);
                }}
                className="btn-secondary py-2 text-sm"
                aria-label="Remover foto"
              >
                <XIcon />
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex aspect-[16/7] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-300 text-stone-500 active:bg-stone-100"
          >
            <CameraIcon className="h-8 w-8" />
            Adicionar foto
          </button>
        )}
      </div>

      <div>
        <label className="label" htmlFor="title">Nome da receita</label>
        <input id="title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Bolo de cenoura" />
      </div>

      <div>
        <label className="label" htmlFor="desc">Descrição (opcional)</label>
        <textarea
          id="desc"
          rows={2}
          className="input"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Uma observação, a origem da receita…"
        />
      </div>

      <div className="flex items-center justify-between">
        <span className="label mb-0">Rende</span>
        <Stepper value={servings} onChange={setServings} label={servings === 1 ? "porção" : "porções"} />
      </div>

      {/* Ingredientes */}
      <section>
        <h2 className="mb-1 text-lg font-bold">Ingredientes</h2>
        <p className="mb-3 text-sm text-stone-500">
          Pode usar xícaras e colheres: o app converte para g/ml automaticamente.
        </p>
        <ul className="space-y-3">
          {ings.map((r, i) => {
            const conv = r.name || r.quantity ? toBase(r.quantity, r.unitId, r.name) : null;
            const showConv = conv && !["g", "ml", "un", "a_gosto"].includes(r.unitId) && r.unitId !== "kg" && r.unitId !== "l";
            return (
              <li key={r.key} className="card p-3">
                <div className="flex gap-2">
                  {r.unitId !== "a_gosto" && (
                    <input
                      className="input w-20 shrink-0 px-2 text-center"
                      inputMode="decimal"
                      placeholder="Qtd"
                      value={r.quantity}
                      onChange={(e) => setIng(i, { quantity: e.target.value })}
                      aria-label="Quantidade"
                    />
                  )}
                  <select
                    className="input min-w-0 flex-1 px-2"
                    value={r.unitId}
                    onChange={(e) => setIng(i, { unitId: e.target.value })}
                    aria-label="Unidade"
                  >
                    {GROUPS.map((g) => (
                      <optgroup key={g} label={g}>
                        {INPUT_UNITS.filter((u) => u.group === g).map((u) => (
                          <option key={u.id} value={u.id}>{u.label}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    className="input flex-1"
                    placeholder="Ingrediente (ex.: farinha de trigo)"
                    value={r.name}
                    onChange={(e) => setIng(i, { name: e.target.value })}
                    aria-label="Nome do ingrediente"
                  />
                  <RowActions
                    onUp={() => setIngs((p) => move(p, i, -1))}
                    onDown={() => setIngs((p) => move(p, i, 1))}
                    onRemove={() => setIngs((p) => (p.length > 1 ? p.filter((_, k) => k !== i) : [emptyIng()]))}
                  />
                </div>
                {showConv && (
                  <p className="mt-1.5 text-sm text-brand">
                    = {formatAmount(conv.amount, conv.unit)}
                    {conv.approximate && <span className="text-stone-500"> (aprox.)</span>}
                  </p>
                )}
                {r.original && <p className="mt-1.5 text-xs text-stone-500">Original: {r.original}</p>}
              </li>
            );
          })}
        </ul>
        <button type="button" onClick={() => setIngs((p) => [...p, emptyIng()])} className="btn-secondary mt-3 w-full">
          <PlusIcon className="h-5 w-5" /> Ingrediente
        </button>
      </section>

      {/* Etapas */}
      <section>
        <h2 className="mb-1 text-lg font-bold">Modo de preparo</h2>
        <p className="mb-3 text-sm text-stone-500">Defina um tempo nas etapas que precisam de timer.</p>
        <ol className="space-y-3">
          {steps.map((r, i) => (
            <li key={r.key} className="card p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
                  {i + 1}
                </span>
                <RowActions
                  onUp={() => setSteps((p) => move(p, i, -1))}
                  onDown={() => setSteps((p) => move(p, i, 1))}
                  onRemove={() => setSteps((p) => (p.length > 1 ? p.filter((_, k) => k !== i) : [emptyStep()]))}
                />
              </div>
              <textarea
                rows={3}
                className="input"
                placeholder="Descreva a etapa…"
                value={r.text}
                onChange={(e) => setStep(i, { text: e.target.value })}
                aria-label={`Etapa ${i + 1}`}
              />
              <div className="mt-2 flex items-center gap-2 text-sm text-stone-600">
                <span>Timer:</span>
                <input
                  className="input w-20 px-2 text-center"
                  inputMode="numeric"
                  placeholder="0"
                  value={r.minutes}
                  onChange={(e) => setStep(i, { minutes: e.target.value.replace(/\D/g, "") })}
                  aria-label="Minutos"
                />
                <span>min</span>
                <input
                  className="input w-16 px-2 text-center"
                  inputMode="numeric"
                  placeholder="0"
                  value={r.seconds}
                  onChange={(e) => setStep(i, { seconds: e.target.value.replace(/\D/g, "").slice(0, 2) })}
                  aria-label="Segundos"
                />
                <span>s</span>
              </div>
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => setSteps((p) => [...p, emptyStep()])} className="btn-secondary mt-3 w-full">
          <PlusIcon className="h-5 w-5" /> Etapa
        </button>
      </section>

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="sticky bottom-24 z-10">
        <button disabled={busy} className="btn-primary w-full shadow-lg">
          {busy ? "Salvando…" : "Salvar receita"}
        </button>
      </div>
    </form>
  );
}

function RowActions({ onUp, onDown, onRemove }: { onUp: () => void; onDown: () => void; onRemove: () => void }) {
  return (
    <div className="flex shrink-0 items-center text-stone-500">
      <button type="button" onClick={onUp} className="p-2" aria-label="Mover para cima"><UpIcon /></button>
      <button type="button" onClick={onDown} className="p-2" aria-label="Mover para baixo"><DownIcon /></button>
      <button type="button" onClick={onRemove} className="p-2 text-red-600" aria-label="Remover"><TrashIcon className="h-5 w-5" /></button>
    </div>
  );
}
