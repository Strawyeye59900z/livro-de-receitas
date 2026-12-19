/**
 * Login por nome de usuário + senha.
 * O Supabase Auth exige um e-mail, então cada usuário recebe um e-mail interno
 * (nunca usado para enviar nada): "<usuario>@usuarios.livro-de-receitas.app".
 */
const DOMAIN = "usuarios.livro-de-receitas.app";

export const USERNAME_RULES = "3 a 30 caracteres: letras, números, ponto, hífen ou _";
export const MIN_PASSWORD = 6;

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

export function isValidUsername(u: string): boolean {
  return /^[a-z0-9._-]{3,30}$/.test(u);
}

export function usernameToEmail(u: string): string {
  return `${normalizeUsername(u)}@${DOMAIN}`;
}

export function emailToUsername(email: string | null | undefined): string | null {
  if (!email) return null;
  return email.endsWith(`@${DOMAIN}`) ? email.slice(0, -DOMAIN.length - 1) : email;
}

/** Sessão salva no aparelho por ~1 ano (renovada a cada uso). */
export const AUTH_COOKIE_OPTIONS = {
  maxAge: 60 * 60 * 24 * 400,
  sameSite: "lax" as const,
  path: "/",
};
