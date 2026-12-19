import { sendNotification } from "web-push";
import { isAuthorizedCron, supabaseAdmin } from "@/lib/supabase/server";

/**
 * Chamado pelo pg_cron do Supabase (a cada 10 s, só quando há aviso vencido).
 * Marca os avisos vencidos como enviados e manda o Web Push para os aparelhos do usuário.
 */
export async function POST(request: Request) {
  if (!isAuthorizedCron(request)) return new Response("Unauthorized", { status: 401 });

  const vapidDetails = {
    subject: process.env.VAPID_SUBJECT || "mailto:admin@example.com",
    publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    privateKey: process.env.VAPID_PRIVATE_KEY!,
  };

  const db = supabaseAdmin();
  const dueBefore = new Date(Date.now() + 3000).toISOString();

  // "Reivindica" os avisos: o update só pega linhas ainda não enviadas,
  // então duas execuções simultâneas nunca enviam o mesmo aviso.
  const { data: due, error } = await db
    .from("scheduled_notifications")
    .update({ sent_at: new Date().toISOString() })
    .is("sent_at", null)
    .lte("send_at", dueBefore)
    .select("id,user_id,timer_key,title,body,url");

  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!due?.length) return Response.json({ sent: 0 });

  const userIds = [...new Set(due.map((n) => n.user_id as string))];
  const { data: subs } = await db
    .from("push_subscriptions")
    .select("id,user_id,endpoint,p256dh,auth")
    .in("user_id", userIds);

  let sent = 0;
  const dead: number[] = [];

  await Promise.all(
    due.flatMap((n) =>
      (subs ?? [])
        .filter((s) => s.user_id === n.user_id)
        .map(async (s) => {
          try {
            await sendNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              JSON.stringify({
                title: n.title,
                body: n.body,
                url: n.url,
                tag: n.timer_key,
                done: !String(n.title).startsWith("⏳"),
              }),
              { TTL: 120, urgency: "high", vapidDetails },
            );
            sent++;
          } catch (err) {
            const code = (err as { statusCode?: number }).statusCode;
            if (code === 404 || code === 410) dead.push(s.id as number);
          }
        }),
    ),
  );

  if (dead.length) await db.from("push_subscriptions").delete().in("id", dead);

  return Response.json({ notifications: due.length, sent, removed: dead.length });
}
