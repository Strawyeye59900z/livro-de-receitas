import type { BaseUnit, Ingredient } from "./types";

type Kind = "mass" | "volume" | "count" | "none";

export interface InputUnit {
  id: string;
  label: string;
  kind: Kind;
  /** gramas (mass) ou mililitros (volume) por 1 unidade */
  factor: number;
  group: "Métrico" | "Medidas caseiras" | "Imperial" | "Outros";
}

export const INPUT_UNITS: InputUnit[] = [
  { id: "g", label: "g", kind: "mass", factor: 1, group: "Métrico" },
  { id: "kg", label: "kg", kind: "mass", factor: 1000, group: "Métrico" },
  { id: "ml", label: "ml", kind: "volume", factor: 1, group: "Métrico" },
  { id: "l", label: "L", kind: "volume", factor: 1000, group: "Métrico" },
  { id: "un", label: "unidade(s)", kind: "count", factor: 1, group: "Outros" },
  { id: "a_gosto", label: "a gosto", kind: "none", factor: 0, group: "Outros" },
  { id: "xicara", label: "xícara (240 ml)", kind: "volume", factor: 240, group: "Medidas caseiras" },
  { id: "copo_americano", label: "copo americano (190 ml)", kind: "volume", factor: 190, group: "Medidas caseiras" },
  { id: "colher_sopa", label: "colher de sopa (15 ml)", kind: "volume", factor: 15, group: "Medidas caseiras" },
  { id: "colher_sobremesa", label: "colher de sobremesa (10 ml)", kind: "volume", factor: 10, group: "Medidas caseiras" },
  { id: "colher_cha", label: "colher de chá (5 ml)", kind: "volume", factor: 5, group: "Medidas caseiras" },
  { id: "colher_cafe", label: "colher de café (2,5 ml)", kind: "volume", factor: 2.5, group: "Medidas caseiras" },
  { id: "pitada", label: "pitada (≈0,5 g)", kind: "mass", factor: 0.5, group: "Medidas caseiras" },
  { id: "cup", label: "cup (US, 237 ml)", kind: "volume", factor: 236.6, group: "Imperial" },
  { id: "tbsp", label: "tbsp (15 ml)", kind: "volume", factor: 14.79, group: "Imperial" },
  { id: "tsp", label: "tsp (5 ml)", kind: "volume", factor: 4.93, group: "Imperial" },
  { id: "oz", label: "oz (28 g)", kind: "mass", factor: 28.35, group: "Imperial" },
  { id: "lb", label: "lb (454 g)", kind: "mass", factor: 453.6, group: "Imperial" },
  { id: "fl_oz", label: "fl oz (30 ml)", kind: "volume", factor: 29.57, group: "Imperial" },
];

export const UNIT_BY_ID = Object.fromEntries(INPUT_UNITS.map((u) => [u.id, u])) as Record<string, InputUnit>;

/**
 * Densidades aproximadas (g/ml) para ingredientes secos/pastosos comuns.
 * Se o ingrediente bater com uma chave, medidas de volume viram gramas.
 * Ordem importa: as chaves mais específicas vêm primeiro.
 */
const DENSITIES: [string, number][] = [
  ["acucar mascavo", 0.62],
  ["acucar demerara", 0.8],
  ["acucar de confeiteiro", 0.5],
  ["acucar", 0.8],
  ["farinha de rosca", 0.45],
  ["farinha de mandioca", 0.6],
  ["farinha de milho", 0.4],
  ["farinha de amendoa", 0.4],
  ["farinha", 0.5],
  ["fuba", 0.55],
  ["amido de milho", 0.6],
  ["maisena", 0.6],
  ["polvilho", 0.6],
  ["tapioca", 0.6],
  ["chocolate em po", 0.4],
  ["cacau", 0.4],
  ["achocolatado", 0.5],
  ["gotas de chocolate", 0.7],
  ["chocolate picado", 0.6],
  ["aveia", 0.35],
  ["granola", 0.45],
  ["arroz", 0.8],
  ["feijao", 0.8],
  ["lentilha", 0.8],
  ["grao de bico", 0.8],
  ["quinoa", 0.75],
  ["leite em po", 0.45],
  ["leite condensado", 1.3],
  ["doce de leite", 1.3],
  ["coco ralado", 0.35],
  ["queijo ralado", 0.4],
  ["parmesao", 0.4],
  ["manteiga", 0.95],
  ["margarina", 0.95],
  ["banha", 0.9],
  ["mel", 1.4],
  ["melado", 1.4],
  ["requeijao", 1.0],
  ["cream cheese", 1.0],
  ["sal", 1.2],
  ["fermento", 0.8],
  ["bicarbonato", 0.9],
  ["canela", 0.55],
  ["castanha", 0.5],
  ["nozes", 0.45],
  ["amendoim", 0.6],
  ["amendoas", 0.6],
  ["uva passa", 0.6],
  ["gergelim", 0.6],
  ["chia", 0.65],
  ["linhaca", 0.65],
];

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function densityFor(name: string): number | null {
  const n = normalize(name);
  if (!n) return null;
  for (const [key, d] of DENSITIES) {
    if (n.includes(key)) return d;
  }
  return null;
}

const UNICODE_FRACTIONS: Record<string, number> = {
  "½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 0.25, "¾": 0.75, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875,
};

/** Aceita "2", "0,5", "1.5", "1/2", "1 1/2", "1½", "½". */
export function parseQuantity(input: string): number | null {
  let s = input.trim();
  if (!s) return null;
  let extra = 0;
  for (const [ch, val] of Object.entries(UNICODE_FRACTIONS)) {
    if (s.includes(ch)) {
      extra += val;
      s = s.replace(ch, " ").trim();
    }
  }
  s = s.replace(",", ".");
  if (!s) return extra > 0 ? extra : null;
  const mixed = s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) {
    const den = Number(mixed[3]);
    if (!den) return null;
    return Number(mixed[1]) + Number(mixed[2]) / den + extra;
  }
  const frac = s.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) {
    const den = Number(frac[2]);
    if (!den) return null;
    return Number(frac[1]) / den + extra;
  }
  if (/^\d*\.?\d+$/.test(s) || /^\d+\.$/.test(s)) {
    const v = Number(s);
    return Number.isFinite(v) ? v + extra : null;
  }
  return null;
}

export interface Converted {
  amount: number | null;
  unit: BaseUnit;
  approximate: boolean;
}

/** Converte o que o usuário digitou para a unidade base métrica. */
export function toBase(quantityText: string, unitId: string, name: string): Converted | null {
  const unit = UNIT_BY_ID[unitId];
  if (!unit) return null;
  if (unit.kind === "none") return { amount: null, unit: "a_gosto", approximate: false };
  const q = parseQuantity(quantityText);
  if (q === null || q <= 0) return null;
  if (unit.kind === "count") return { amount: q, unit: "un", approximate: false };
  if (unit.kind === "mass") return { amount: q * unit.factor, unit: "g", approximate: unit.id === "pitada" };
  // volume
  const ml = q * unit.factor;
  const density = densityFor(name);
  const isHousehold = unit.group !== "Métrico";
  if (density !== null && isHousehold) {
    return { amount: ml * density, unit: "g", approximate: true };
  }
  return { amount: ml, unit: "ml", approximate: false };
}

const nf = (digits: number) =>
  new Intl.NumberFormat("pt-BR", { maximumFractionDigits: digits, minimumFractionDigits: 0 });

function roundNice(v: number): number {
  if (v >= 100) return Math.round(v / 5) * 5;
  if (v >= 10) return Math.round(v);
  return Math.round(v * 10) / 10;
}

const FRACTIONS: [number, string][] = [
  [0, ""], [0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"], [1, ""],
];

function formatCount(v: number): string {
  const whole = Math.floor(v);
  const rest = v - whole;
  let best = FRACTIONS[0];
  for (const f of FRACTIONS) {
    if (Math.abs(f[0] - rest) < Math.abs(best[0] - rest)) best = f;
  }
  const w = best[0] === 1 ? whole + 1 : whole;
  if (w === 0 && best[1] === "") return v > 0 ? "¼" : "0";
  if (w === 0) return best[1];
  return `${w}${best[1]}`;
}

/** Formata uma quantidade métrica (com troca automática g→kg, ml→L). */
export function formatAmount(amount: number | null, unit: BaseUnit): string {
  if (unit === "a_gosto" || amount === null) return "a gosto";
  if (unit === "un") return formatCount(amount);
  if (unit === "g") {
    if (amount >= 1000) return `${nf(2).format(Math.round(amount / 10) / 100)} kg`;
    return `${nf(1).format(roundNice(amount))} g`;
  }
  if (amount >= 1000) return `${nf(2).format(Math.round(amount / 10) / 100)} L`;
  return `${nf(1).format(roundNice(amount))} ml`;
}

export function scaleIngredient(ing: Ingredient, factor: number): Ingredient {
  if (ing.amount === null) return ing;
  return { ...ing, amount: ing.amount * factor };
}

/** Linha completa, ex.: "240 g de farinha de trigo" / "2 ovos" / "sal a gosto". */
export function ingredientLine(ing: Ingredient, factor = 1): { qty: string; name: string } {
  const s = scaleIngredient(ing, factor);
  return { qty: formatAmount(s.amount, s.unit), name: ing.name };
}

/** Valores iniciais do formulário para editar um ingrediente já salvo. */
export function toFormValues(ing: Ingredient): { quantity: string; unitId: string } {
  if (ing.unit === "a_gosto" || ing.amount === null) return { quantity: "", unitId: "a_gosto" };
  const rounded = Math.round(ing.amount * 100) / 100;
  return { quantity: nf(2).format(rounded).replace(/\./g, ""), unitId: ing.unit };
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/** Tempo total compacto: "2h 30min", "1h", "45min". */
export function formatTotalTime(totalSeconds: number): string {
  const totalMin = Math.max(1, Math.round(totalSeconds / 60));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (!h) return `${m}min`;
  return m ? `${h}h ${m}min` : `${h}h`;
}

export function describeDuration(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const parts: string[] = [];
  if (h) parts.push(`${h} h`);
  if (m) parts.push(`${m} min`);
  if (s) parts.push(`${s} s`);
  return parts.join(" ") || "0 s";
}
