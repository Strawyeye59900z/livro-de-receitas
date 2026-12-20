import type { Ingredient, SharedRecipe, Step } from "./types";
import { UNIT_BY_ID, normalize, toBase } from "./units";

/** Prompt para colar num chat de IA: a resposta vem no formato que o app importa. */
export const AI_PROMPT = `Você é meu assistente de culinária. Quando eu pedir uma receita, responda SOMENTE com um bloco JSON válido (sem nenhum texto antes ou depois), exatamente neste formato:

{
  "titulo": "Nome da receita",
  "descricao": "Uma frase curta sobre a receita",
  "porcoes": 4,
  "ingredientes": [
    { "quantidade": 240, "unidade": "g", "nome": "farinha de trigo" },
    { "quantidade": 200, "unidade": "ml", "nome": "leite" },
    { "quantidade": 3, "unidade": "un", "nome": "ovos" },
    { "quantidade": null, "unidade": "a_gosto", "nome": "sal" }
  ],
  "etapas": [
    { "texto": "Misture os ingredientes secos.", "minutos": null },
    { "texto": "Asse em forno preaquecido a 180 °C.", "minutos": 40 }
  ]
}

Regras:
- Use sempre o sistema métrico: "g" para sólidos, "ml" para líquidos, "un" para itens contados (ovos, dentes de alho, folhas) e "a_gosto" com quantidade null para temperos a gosto. Converta xícaras e colheres para g ou ml.
- "porcoes" é quantas porções a receita rende; as quantidades valem para esse número.
- Cada etapa é uma ação. Se a etapa tem tempo de espera (forno, cozimento, fervura, descanso, geladeira), coloque esse tempo em "minutos"; senão use null.
- Escreva em português do Brasil.

A receita que eu quero é: `;

const UNIT_ALIASES: Record<string, string> = {
  grama: "g", gramas: "g", gr: "g", quilo: "kg", quilos: "kg", kilo: "kg",
  mililitro: "ml", mililitros: "ml", litro: "l", litros: "l",
  unidade: "un", unidades: "un", unid: "un", u: "un",
  "a gosto": "a_gosto", agosto: "a_gosto",
  xicara: "xicara", xicaras: "xicara", "colher de sopa": "colher_sopa", "colheres de sopa": "colher_sopa",
  "colher de cha": "colher_cha", "colheres de cha": "colher_cha",
  "colher de sobremesa": "colher_sobremesa", "colher de cafe": "colher_cafe",
  "copo americano": "copo_americano", pitada: "pitada",
};

function resolveUnit(raw: unknown): string {
  const u = normalize(String(raw ?? ""));
  if (!u) return "un";
  if (UNIT_BY_ID[u]) return u;
  if (UNIT_BY_ID[u.replace(/ /g, "_")]) return u.replace(/ /g, "_");
  return UNIT_ALIASES[u] ?? "";
}

function pick(o: Record<string, unknown>, ...keys: string[]): unknown {
  for (const k of keys) if (o[k] !== undefined) return o[k];
  return undefined;
}

/** Lê o JSON gerado pela IA (tolera ```json e texto em volta). Lança erro em português. */
export function parseRecipeText(text: string): SharedRecipe {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("Não encontrei a receita no texto. Cole a resposta inteira da IA.");

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error("O texto não está no formato certo (JSON inválido). Peça à IA para responder só com o JSON.");
  }

  const title = String(pick(data, "titulo", "title", "nome") ?? "").trim();
  if (!title) throw new Error("A receita está sem título.");

  const servingsRaw = Number(pick(data, "porcoes", "servings", "rendimento"));
  const servings = Number.isFinite(servingsRaw) ? Math.min(100, Math.max(1, Math.round(servingsRaw))) : 4;

  const rawIngs = pick(data, "ingredientes", "ingredients");
  const ingredients: Ingredient[] = [];
  for (const item of Array.isArray(rawIngs) ? rawIngs : []) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const name = String(pick(o, "nome", "name", "ingrediente") ?? "").trim();
    if (!name) continue;
    const qty = pick(o, "quantidade", "quantity", "qtd");
    let unitId = resolveUnit(pick(o, "unidade", "unit"));
    if (qty === null || qty === undefined || qty === "") unitId = "a_gosto";
    if (!unitId) throw new Error(`Unidade desconhecida no ingrediente “${name}”.`);
    const conv = toBase(String(qty ?? "").replace(".", ","), unitId, name);
    if (!conv) throw new Error(`Quantidade inválida no ingrediente “${name}”.`);
    ingredients.push({ id: crypto.randomUUID(), name, amount: conv.amount, unit: conv.unit });
  }

  const rawSteps = pick(data, "etapas", "steps", "modo_de_preparo", "preparo");
  const steps: Step[] = [];
  for (const item of Array.isArray(rawSteps) ? rawSteps : []) {
    const o = (typeof item === "string" ? { texto: item } : item) as Record<string, unknown> | null;
    if (!o) continue;
    const textStep = String(pick(o, "texto", "text", "descricao") ?? "").trim();
    if (!textStep) continue;
    const min = Number(pick(o, "minutos", "minutes", "tempo"));
    const duration = Number.isFinite(min) && min > 0 ? Math.round(min * 60) : null;
    steps.push({ id: crypto.randomUUID(), text: textStep, duration });
  }
  if (!steps.length) throw new Error("A receita está sem etapas.");

  const description = String(pick(data, "descricao", "description") ?? "").trim() || null;
  return { id: "", title, description, servings, ingredients, steps, photo_path: null };
}
