"use client";

import { supabaseBrowser } from "./supabase/client";

const BUCKET = "recipe-photos";

/** Reduz a foto para no máximo 1280 px e converte para JPEG. */
async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const max = 1280;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Falha ao processar a foto"))), "image/jpeg", 0.82),
  );
}

async function userId(): Promise<string> {
  const { data } = await supabaseBrowser().auth.getUser();
  if (!data.user) throw new Error("Faça login novamente.");
  return data.user.id;
}

export async function uploadPhoto(file: File): Promise<string> {
  const blob = await compress(file);
  const path = `${await userId()}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabaseBrowser().storage.from(BUCKET).upload(path, blob, {
    contentType: "image/jpeg",
    cacheControl: "31536000",
  });
  if (error) throw error;
  return path;
}

export async function deletePhoto(path: string | null | undefined) {
  if (!path) return;
  await supabaseBrowser().storage.from(BUCKET).remove([path]);
}

/** Copia a foto de uma receita compartilhada para a pasta do usuário. */
export async function copyPhoto(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  const dest = `${await userId()}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabaseBrowser().storage.from(BUCKET).copy(path, dest);
  return error ? null : dest;
}
