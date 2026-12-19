import { isAuthorizedCron, supabaseAdmin } from "@/lib/supabase/server";

/**
 * Cron diário do Vercel (vercel.json): faz uma consulta real no Supabase
 * para o projeto gratuito nunca ser pausado por inatividade.
 */
export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) return new Response("Unauthorized", { status: 401 });

  const db = supabaseAdmin();
  const { count, error } = await db.from("recipes").select("id", { count: "exact", head: true });
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  return Response.json({ ok: true, recipes: count, at: new Date().toISOString() });
}
