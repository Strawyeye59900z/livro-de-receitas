"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { CookingProvider, useCooking } from "@/lib/cooking";
import { syncPushSubscription } from "@/lib/push";
import { formatDuration } from "@/lib/units";
import { BookIcon, GearIcon, PotIcon } from "./icons";

const HIDE_NAV = ["/login", "/r/"];

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <CookingProvider>
      <ServiceWorker />
      <AlarmBanner />
      <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col">{children}</div>
      <BottomNav />
    </CookingProvider>
  );
}

function ServiceWorker() {
  useEffect(() => {
    // Guarda o convite de instalação do Android para a tela de Ajustes.
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      (window as unknown as { __lrInstall?: Event }).__lrInstall = e;
    });
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then(() => syncPushSubscription())
      .catch(() => {});
  }, []);
  return null;
}

function BottomNav() {
  const path = usePathname();
  const { activeTimers } = useCooking();
  if (HIDE_NAV.some((p) => path.startsWith(p))) return null;

  const running = activeTimers.filter((t) => t.timer.status === "running");
  const ringing = activeTimers.some((t) => t.timer.status === "done" && !t.timer.alarmDismissed);
  const next = running[0];

  const item = (href: string, label: string, icon: React.ReactNode, active: boolean, extra?: React.ReactNode) => (
    <Link
      href={href}
      className={`relative flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-medium ${
        active ? "text-brand" : "text-stone-500"
      }`}
    >
      {icon}
      {label}
      {extra}
    </Link>
  );

  return (
    <>
      <div className="h-24" />
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-xl">
          {item("/", "Receitas", <BookIcon />, path === "/" || path.startsWith("/receitas") || path === "/importar")}
          {item(
            "/cozinhar",
            next ? formatDuration(next.remaining) : "Cozinhando",
            <PotIcon />,
            path.startsWith("/cozinhar"),
            (running.length > 0 || ringing) && (
              <span
                className={`absolute top-1 left-1/2 ml-2 min-w-5 rounded-full px-1.5 text-[11px] leading-5 text-white ${
                  ringing ? "alarm-pulse bg-red-600" : "bg-brand"
                }`}
              >
                {ringing ? "!" : running.length}
              </span>
            ),
          )}
          {item("/config", "Ajustes", <GearIcon />, path.startsWith("/config"))}
        </div>
      </nav>
    </>
  );
}

function AlarmBanner() {
  const { ringing, dismissAlarm, setCurrentStep, setSelectedId } = useCooking();
  const router = useRouter();
  if (!ringing.length) return null;
  return (
    <div className="pt-safe fixed inset-x-0 top-0 z-50 px-3">
      <div className="mx-auto mt-3 max-w-xl space-y-2">
        {ringing.map((r) => (
          <div
            key={`${r.session.id}:${r.stepIndex}`}
            className="alarm-pulse flex items-center gap-3 rounded-2xl bg-red-600 p-4 text-white shadow-xl"
          >
            <span className="text-2xl">⏰</span>
            <button
              className="min-w-0 flex-1 text-left"
              onClick={() => {
                setCurrentStep(r.session.id, r.stepIndex);
                setSelectedId(r.session.id);
                router.push(`/cozinhar?s=${r.session.id}`);
              }}
            >
              <p className="truncate font-semibold">{r.session.title}</p>
              <p className="text-sm text-red-100">Etapa {r.stepIndex + 1} — tempo esgotado!</p>
            </button>
            <button
              onClick={() => dismissAlarm(r.session.id, r.stepIndex)}
              className="rounded-xl bg-white px-4 py-2 font-bold text-red-700"
            >
              OK
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
