import { supabaseAdmin } from "@/lib/supabase/server";
import { MIN_PASSWORD, isValidUsername, normalizeUsername, usernameToEmail } from "@/lib/username";

/**
 * Cria a conta (usuário + senha) já confirmada, sem enviar e-mail.
 * Depois o app entra com signInWithPassword no próprio navegador.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { username?: string; password?: string };
  const username = normalizeUsername(body.username ?? "");
  const password = body.password ?? "";

  if (!isValidUsername(username)) {
    return Response.json({ error: "Nome de usuário inválido." }, { status: 400 });
  }
  if (password.length < MIN_PASSWORD) {
    return Response.json({ error: `A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.` }, { status: 400 });
  }

  const { error } = await supabaseAdmin().auth.admin.createUser({
    email: usernameToEmail(username),
    password,
    email_confirm: true,
    user_metadata: { username },
  });

  if (error) {
    const taken = error.code === "email_exists" || /already|registered|exists/i.test(error.message);
    return Response.json(
      { error: taken ? "Esse nome de usuário já está em uso." : "Não foi possível criar a conta." },
      { status: taken ? 409 : 400 },
    );
  }

  return Response.json({ ok: true });
}
