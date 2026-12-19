"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PageHeader, Spinner } from "@/components/ui";
import { NotificationPrompt } from "@/components/NotificationPrompt";
import {
  BookIcon, CheckIcon, ClockIcon, PauseIcon, PlayIcon, PotIcon, ResetIcon,
} from "@/components/icons";
import { remainingOf, useCooking, type CookingSession, type TimerStatus } from "@/lib/cooking";
import { formatAmount, formatDuration } from "@/lib/units";

function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        if (document.visibilityState === "visible" && !cancelled) {
          lock = await navigator.wakeLock.request("screen");
        }
      } catch {
        /* sem suporte / bateria fraca */
      }
    };
    void acquire();
    const onVis = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVis);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}

export default function CookingPage() {
  const { sessions, ready, activeTimers, selectedId: selected, setSelectedId: setSelected } = useCooking();

  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get("s");
    if (s) setSelected(s);
  }, [setSelected]);

  useWakeLock(sessions.length > 0);

  const current = sessions.find((s) => s.id === selected) ?? sessions[sessions.length - 1];

  if (!ready) return <Spinner />;

  return (
    <main className="flex-1">
      <PageHeader title="Cozinhando" />

      {sessions.length === 0 ? (
        <div className="mt-12 flex flex-col items-center px-6 text-center">
          <div className="mb-4 rounded-3xl bg-brand-soft p-5 text-brand">
            <PotIcon className="h-10 w-10" />
          </div>
          <h2 className="text-lg font-semibold">Nada no fogo</h2>
          <p className="mt-1 max-w-xs text-stone-600">
            Abra uma receita e toque em “Começar a cozinhar”. Você pode fazer várias ao mesmo tempo.
          </p>
          <Link href="/" className="btn-primary mt-6">
            <BookIcon className="h-5 w-5" /> Ver receitas
          </Link>
        </div>
      ) : (
        <>
          <div className="px-4">
            <NotificationPrompt />
          </div>

          {/* Todos os timers, de todas as receitas */}
          {activeTimers.length > 0 && (
            <div className="mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
              {activeTimers.map((t) => (
                <button
                  key={`${t.session.id}:${t.stepIndex}`}
                  onClick={() => {
                    setSelected(t.session.id);
                    document.getElementById(`step-${t.session.id}-${t.stepIndex}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
                  }}
                  className={`shrink-0 rounded-2xl border px-3 py-2 text-left ${
                    t.timer.status === "done"
                      ? t.timer.alarmDismissed
                        ? "border-red-300 bg-red-50 text-red-700"
                        : "alarm-pulse border-red-600 bg-red-600 text-white"
                      : t.timer.status === "paused"
                        ? "border-stone-300 bg-white text-stone-500"
                        : "border-brand bg-brand-soft text-brand-dark"
                  }`}
                >
                  <p className="max-w-36 truncate text-xs">
                    {t.session.title} · {t.stepIndex + 1}
                  </p>
                  <p className="font-mono text-lg font-bold tabular-nums">
                    {t.timer.status === "done" ? "Pronto!" : formatDuration(Math.ceil(t.remaining))}
                  </p>
                </button>
              ))}
            </div>
          )}

          {/* Abas das receitas em andamento */}
          {sessions.length > 1 && (
            <div className="mb-3 flex gap-2 overflow-x-auto px-4">
              {sessions.map((s) => {
                const ring = Object.values(s.timers).some((t) => t.status === "done" && !t.alarmDismissed);
                const run = Object.values(s.timers).some((t) => t.status === "running");
                return (
                  <button
                    key={s.id}
                    onClick={() => setSelected(s.id)}
                    className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ${
                      s.id === current?.id ? "bg-stone-900 text-white" : "bg-white text-stone-700 border border-stone-300"
                    }`}
                  >
                    {(ring || run) && (
                      <span className={`h-2 w-2 rounded-full ${ring ? "bg-red-500" : "bg-orange-400"}`} />
                    )}
                    <span className="max-w-40 truncate">{s.title}</span>
                  </button>
                );
              })}
            </div>
          )}

          {current && <SessionView key={current.id} session={current} />}
        </>
      )}
    </main>
  );
}

function SessionView({ session }: { session: CookingSession }) {
  const { endSession, toggleIngredient, completeStep, setCurrentStep } = useCooking();
  const [showIngredients, setShowIngredients] = useState(session.completedSteps.length === 0);
  const currentRef = useRef<HTMLLIElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    currentRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [session.currentStep]);

  const doneCount = session.completedSteps.length;
  const allDone = doneCount === session.steps.length;

  return (
    <div className="px-4 pb-6">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold leading-tight">{session.title}</h2>
          <p className="text-sm text-stone-500">
            {session.servings} {session.servings === 1 ? "porção" : "porções"} · etapa{" "}
            {Math.min(doneCount + 1, session.steps.length)} de {session.steps.length}
          </p>
        </div>
        <button
          onClick={() => {
            const running = Object.values(session.timers).some((t) => t.status === "running");
            if (confirm(running ? "Há timers rodando. Encerrar esta receita?" : "Encerrar esta receita?")) {
              endSession(session.id);
            }
          }}
          className="btn-secondary shrink-0 py-2 text-sm"
        >
          Encerrar
        </button>
      </div>

      <div className="mb-4 h-2 overflow-hidden rounded-full bg-stone-200">
        <div
          className="h-full rounded-full bg-brand transition-all"
          style={{ width: `${(doneCount / Math.max(1, session.steps.length)) * 100}%` }}
        />
      </div>

      {/* Ingredientes */}
      <section className="card mb-4">
        <button
          onClick={() => setShowIngredients((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 font-semibold"
        >
          Ingredientes ({session.checkedIngredients.length}/{session.ingredients.length})
          <span className="text-sm font-normal text-brand">{showIngredients ? "Ocultar" : "Mostrar"}</span>
        </button>
        {showIngredients && (
          <ul className="divide-y divide-stone-100 border-t border-stone-100">
            {session.ingredients.map((ing) => {
              const checked = session.checkedIngredients.includes(ing.id);
              return (
                <li key={ing.id}>
                  <button
                    onClick={() => toggleIngredient(session.id, ing.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left"
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${
                        checked ? "border-brand bg-brand text-white" : "border-stone-300"
                      }`}
                    >
                      {checked && <CheckIcon className="h-4 w-4" />}
                    </span>
                    <span className={checked ? "text-stone-400 line-through" : ""}>
                      <strong className="font-semibold">{formatAmount(ing.amount, ing.unit)}</strong> {ing.name}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Etapas */}
      <ol className="space-y-3">
        {session.steps.map((step, i) => {
          const done = session.completedSteps.includes(i);
          const isCurrent = i === session.currentStep && !done;
          return (
            <li
              key={step.id}
              id={`step-${session.id}-${i}`}
              ref={isCurrent ? currentRef : undefined}
              className={`card scroll-mt-20 p-4 transition ${
                isCurrent ? "border-brand ring-2 ring-brand/30" : done ? "opacity-55" : ""
              }`}
              onClick={() => !isCurrent && !done && setCurrentStep(session.id, i)}
            >
              <div className="flex gap-3">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    done ? "bg-green-600 text-white" : isCurrent ? "bg-brand text-white" : "bg-stone-100 text-stone-500"
                  }`}
                >
                  {done ? <CheckIcon className="h-4 w-4" /> : i + 1}
                </span>
                <p className={`min-w-0 flex-1 whitespace-pre-line ${isCurrent ? "text-lg" : ""}`}>{step.text}</p>
              </div>

              {(step.duration || session.timers[i]) && (
                <StepTimer session={session} stepIndex={i} />
              )}

              {(isCurrent || done) && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    completeStep(session.id, i);
                  }}
                  className={`mt-3 w-full ${done ? "btn-ghost text-sm" : "btn-secondary"}`}
                >
                  {done ? "Desmarcar etapa" : (
                    <>
                      <CheckIcon /> Concluir etapa
                    </>
                  )}
                </button>
              )}
            </li>
          );
        })}
      </ol>

      {allDone && (
        <div className="mt-6 rounded-2xl bg-green-50 p-5 text-center">
          <p className="text-2xl">🎉</p>
          <p className="mt-1 font-semibold text-green-800">Receita concluída!</p>
          <button onClick={() => endSession(session.id)} className="btn-primary mt-4">
            Encerrar receita
          </button>
        </div>
      )}
    </div>
  );
}

function StepTimer({ session, stepIndex }: { session: CookingSession; stepIndex: number }) {
  const { now, startTimer, pauseTimer, resetTimer, addTime, dismissAlarm } = useCooking();
  const timer = session.timers[stepIndex];
  const base = session.steps[stepIndex].duration ?? 0;
  const status = (timer?.status ?? "idle") as TimerStatus | "idle";
  const remaining = timer ? remainingOf(timer, now) : base;
  const total = timer?.duration || base || 1;
  const pct = status === "idle" ? 0 : 1 - remaining / total;

  const stop = (e: React.MouseEvent) => e.stopPropagation();

  return (
    <div
      onClick={stop}
      className={`mt-3 rounded-2xl p-3 ${
        status === "done" ? "bg-red-50" : status === "running" ? "bg-brand-soft" : "bg-stone-50"
      }`}
    >
      <div className="flex items-center gap-3">
        <div className="relative h-14 w-14 shrink-0">
          <svg viewBox="0 0 36 36" className="h-14 w-14 -rotate-90">
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeWidth="3" className="text-stone-200" />
            <circle
              cx="18" cy="18" r="15.5" fill="none" strokeWidth="3" strokeLinecap="round"
              stroke="currentColor"
              className={status === "done" ? "text-red-600" : "text-brand"}
              strokeDasharray={`${Math.max(0, Math.min(1, pct)) * 97.4} 97.4`}
            />
          </svg>
          <ClockIcon className={`absolute inset-0 m-auto h-5 w-5 ${status === "done" ? "text-red-600" : "text-brand"}`} />
        </div>

        <div className="min-w-0 flex-1">
          <p
            className={`font-mono text-3xl font-bold tabular-nums ${
              status === "done" ? "text-red-600" : status === "paused" ? "text-stone-400" : "text-stone-900"
            }`}
          >
            {status === "done" ? "00:00" : formatDuration(Math.ceil(remaining))}
          </p>
          <p className="text-xs text-stone-500">
            {status === "idle" && "pronto para iniciar"}
            {status === "running" && "rodando"}
            {status === "paused" && "pausado"}
            {status === "done" && "tempo esgotado!"}
          </p>
        </div>

        {status === "running" ? (
          <button
            onClick={() => pauseTimer(session.id, stepIndex)}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-stone-900 text-white"
            aria-label="Pausar"
          >
            <PauseIcon className="h-7 w-7" />
          </button>
        ) : status === "done" ? (
          !timer?.alarmDismissed ? (
            <button
              onClick={() => dismissAlarm(session.id, stepIndex)}
              className="alarm-pulse h-14 rounded-full bg-red-600 px-5 font-bold text-white"
            >
              OK
            </button>
          ) : null
        ) : (
          <button
            onClick={() => startTimer(session.id, stepIndex)}
            disabled={remaining <= 0}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white disabled:opacity-40"
            aria-label="Iniciar"
          >
            <PlayIcon className="h-7 w-7 translate-x-0.5" />
          </button>
        )}
      </div>

      {status !== "idle" && (
        <div className="mt-2 flex gap-2">
          <button onClick={() => addTime(session.id, stepIndex, 60)} className="btn-secondary flex-1 py-2 text-sm">
            +1 min
          </button>
          <button onClick={() => addTime(session.id, stepIndex, 300)} className="btn-secondary flex-1 py-2 text-sm">
            +5 min
          </button>
          <button
            onClick={() => resetTimer(session.id, stepIndex)}
            className="btn-secondary py-2 text-sm"
            aria-label="Zerar timer"
          >
            <ResetIcon className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}
