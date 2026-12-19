"use client";

import { supabaseBrowser } from "./supabase/client";

const WARN_KEY = "lr:warnBefore";

export function getWarnBefore(): number {
  if (typeof window === "undefined") return 60;
  const v = Number(localStorage.getItem(WARN_KEY));
  return Number.isFinite(v) && v > 0 ? v : 60;
}

export function setWarnBefore(seconds: number) {
  localStorage.setItem(WARN_KEY, String(seconds));
}

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function pushSupported(): boolean {
  return typeof window !== "undefined" &&
    "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export type PushStatus = "enabled" | "default" | "denied" | "unsupported" | "needs-install";

export function pushStatus(): PushStatus {
  if (typeof window === "undefined") return "unsupported";
  if (isIOS() && !isStandalone()) return "needs-install";
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "granted") return "enabled";
  if (Notification.permission === "denied") return "denied";
  return "default";
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Pede permissão, inscreve este aparelho e salva a inscrição no Supabase. */
export async function enablePush(): Promise<PushStatus> {
  const status = pushStatus();
  if (status === "needs-install" || status === "unsupported") return status;
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "default";
  await syncPushSubscription();
  return "enabled";
}

/** Garante que a inscrição atual está salva (chamado também ao abrir o app). */
export async function syncPushSubscription(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key) return false;
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key),
    });
  }
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return false;
  const { error } = await supabaseBrowser().rpc("save_push_subscription", {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth: json.keys.auth,
    p_user_agent: navigator.userAgent.slice(0, 300),
  });
  return !error;
}

export interface ScheduledPush {
  timerKey: string;
  title: string;
  body: string;
  sendAt: number; // epoch ms
  url?: string;
}

/** Substitui os avisos pendentes de um timer pelos novos. */
export async function schedulePushes(timerKey: string, items: ScheduledPush[]) {
  if (pushStatus() !== "enabled") return;
  const sb = supabaseBrowser();
  await sb.from("scheduled_notifications").delete().eq("timer_key", timerKey).is("sent_at", null);
  if (!items.length) return;
  await sb.from("scheduled_notifications").insert(
    items.map((i) => ({
      timer_key: i.timerKey,
      title: i.title,
      body: i.body,
      url: i.url ?? "/cozinhar",
      send_at: new Date(i.sendAt).toISOString(),
    })),
  );
}

export async function cancelPushes(timerKeyPrefix: string) {
  if (pushStatus() !== "enabled") return;
  await supabaseBrowser()
    .from("scheduled_notifications")
    .delete()
    .like("timer_key", `${timerKeyPrefix}%`)
    .is("sent_at", null);
}
