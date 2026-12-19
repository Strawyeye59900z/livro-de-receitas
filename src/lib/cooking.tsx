"use client";

import {
  createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState,
} from "react";
import type { Ingredient, Recipe, Step } from "./types";
import { cancelPushes, getWarnBefore, schedulePushes } from "./push";
import { describeDuration } from "./units";

export type TimerStatus = "running" | "paused" | "done";

export interface TimerState {
  duration: number; // segundos (total atual, inclui +1 min)
  endsAt: number | null; // epoch ms quando rodando
  remaining: number; // segundos restantes quando pausado
  status: TimerStatus;
  warned: boolean;
  alarmDismissed: boolean;
}

export interface CookingSession {
  id: string;
  recipeId: string;
  title: string;
  servings: number;
  baseServings: number;
  ingredients: Ingredient[];
  steps: Step[];
  currentStep: number;
  completedSteps: number[];
  checkedIngredients: string[];
  timers: Record<number, TimerState>;
  startedAt: number;
}

export interface ActiveTimer {
  session: CookingSession;
  stepIndex: number;
  timer: TimerState;
  remaining: number;
}

const STORAGE_KEY = "lr:cooking:v1";

function load(): CookingSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as CookingSession[]) : [];
  } catch {
    return [];
  }
}

export function timerKey(sessionId: string, stepIndex: number) {
  return `${sessionId}:${stepIndex}`;
}

export function remainingOf(t: TimerState, now: number): number {
  if (t.status === "running" && t.endsAt) return Math.max(0, (t.endsAt - now) / 1000);
  if (t.status === "done") return 0;
  return t.remaining;
}

// ---------------------------------------------------------------------------
// Som do alarme (Web Audio, sem arquivos)
// ---------------------------------------------------------------------------
let audioCtx: AudioContext | null = null;
function ctx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  return audioCtx;
}
function beep(freq: number, start: number, dur: number) {
  const c = ctx();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "sine";
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, c.currentTime + start);
  g.gain.exponentialRampToValueAtTime(0.35, c.currentTime + start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + start);
  o.stop(c.currentTime + start + dur + 0.05);
}
function playAlarm() {
  for (let i = 0; i < 3; i++) {
    beep(880, i * 0.5, 0.18);
    beep(1175, i * 0.5 + 0.2, 0.18);
  }
  navigator.vibrate?.([300, 150, 300, 150, 300]);
}
function playWarn() {
  beep(660, 0, 0.25);
  navigator.vibrate?.(200);
}

// ---------------------------------------------------------------------------

interface CookingContextValue {
  sessions: CookingSession[];
  now: number;
  ready: boolean;
  startSession: (recipe: Recipe, servings: number) => string;
  endSession: (id: string) => void;
  setCurrentStep: (id: string, step: number) => void;
  completeStep: (id: string, step: number) => void;
  toggleIngredient: (id: string, ingredientId: string) => void;
  startTimer: (id: string, step: number) => void;
  pauseTimer: (id: string, step: number) => void;
  resetTimer: (id: string, step: number) => void;
  addTime: (id: string, step: number, seconds: number) => void;
  dismissAlarm: (id: string, step: number) => void;
  activeTimers: ActiveTimer[];
  ringing: ActiveTimer[];
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
}

const CookingContext = createContext<CookingContextValue | null>(null);

export function useCooking() {
  const v = useContext(CookingContext);
  if (!v) throw new Error("useCooking fora do CookingProvider");
  return v;
}

function pushTexts(s: CookingSession, step: number, warnBefore: number) {
  const n = step + 1;
  const stepText = s.steps[step]?.text ?? "";
  const short = stepText.length > 80 ? `${stepText.slice(0, 77)}…` : stepText;
  return {
    warn: {
      title: `⏳ ${s.title} — falta ${describeDuration(warnBefore)}`,
      body: `Etapa ${n}: ${short}`,
    },
    done: {
      title: `⏰ ${s.title} — etapa ${n} pronta!`,
      body: short || "O timer terminou.",
    },
  };
}

export function CookingProvider({ children }: { children: React.ReactNode }) {
  const [sessions, setSessions] = useState<CookingSession[]>([]);
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const sessionsRef = useRef(sessions);
  useLayoutEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);

  useEffect(() => {
    setSessions(load());
    setNow(Date.now());
    setReady(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setSessions(load());
    };
    window.addEventListener("storage", onStorage);
    // Destrava o áudio no primeiro toque (exigência do iOS).
    const unlock = () => {
      const c = ctx();
      if (c && c.state === "suspended") void c.resume();
    };
    window.addEventListener("pointerdown", unlock);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pointerdown", unlock);
    };
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  }, [sessions, ready]);

  const update = useCallback((id: string, fn: (s: CookingSession) => CookingSession) => {
    setSessions((prev) => prev.map((s) => (s.id === id ? fn(s) : s)));
  }, []);

  const updateTimer = useCallback(
    (id: string, step: number, fn: (t: TimerState | undefined, s: CookingSession) => TimerState | undefined) => {
      update(id, (s) => {
        const next = fn(s.timers[step], s);
        const timers = { ...s.timers };
        if (next) timers[step] = next;
        else delete timers[step];
        return { ...s, timers };
      });
    },
    [update],
  );

  const scheduleFor = useCallback((s: CookingSession, step: number, endsAt: number) => {
    const warnBefore = getWarnBefore();
    const texts = pushTexts(s, step, warnBefore);
    const key = timerKey(s.id, step);
    const items = [{ timerKey: key, ...texts.done, sendAt: endsAt }];
    if (endsAt - Date.now() > (warnBefore + 5) * 1000) {
      items.unshift({ timerKey: key, ...texts.warn, sendAt: endsAt - warnBefore * 1000 });
    }
    void schedulePushes(key, items).catch(() => {});
  }, []);

  // ---- relógio + detecção de alarmes ----
  const hasRunning = sessions.some((s) => Object.values(s.timers).some((t) => t.status === "running"));
  const hasRinging = sessions.some((s) =>
    Object.values(s.timers).some((t) => t.status === "done" && !t.alarmDismissed),
  );

  useEffect(() => {
    if (!hasRunning) return;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const warnBefore = getWarnBefore();
      const patches: { sid: string; step: string; endsAt: number; patch: Partial<TimerState> }[] = [];
      let alarm = false;
      let warn = false;
      for (const s of sessionsRef.current) {
        for (const [k, timer] of Object.entries(s.timers)) {
          if (timer.status !== "running" || !timer.endsAt) continue;
          const left = (timer.endsAt - t) / 1000;
          if (left <= 0) {
            patches.push({ sid: s.id, step: k, endsAt: timer.endsAt, patch: { status: "done", remaining: 0, endsAt: null, alarmDismissed: false } });
            alarm = true;
          } else if (!timer.warned && left <= warnBefore && timer.duration > warnBefore + 5) {
            patches.push({ sid: s.id, step: k, endsAt: timer.endsAt, patch: { warned: true } });
            warn = true;
          }
        }
      }
      if (!patches.length) return;
      if (document.visibilityState === "visible") {
        if (alarm) playAlarm();
        else if (warn) playWarn();
      }
      setSessions((prev) =>
        prev.map((s) => {
          const mine = patches.filter((p) => p.sid === s.id);
          if (!mine.length) return s;
          const timers = { ...s.timers };
          for (const p of mine) {
            const cur = timers[Number(p.step)];
            // só aplica se o timer não mudou desde a leitura
            if (cur && cur.status === "running" && cur.endsAt === p.endsAt) {
              timers[Number(p.step)] = { ...cur, ...p.patch };
            }
          }
          return { ...s, timers };
        }),
      );
    };
    tick();
    const i = setInterval(tick, 250);
    return () => clearInterval(i);
  }, [hasRunning]);

  // Repete o som enquanto houver alarme tocando e a tela estiver visível.
  useEffect(() => {
    if (!hasRinging) return;
    const i = setInterval(() => {
      if (document.visibilityState === "visible") playAlarm();
    }, 4000);
    return () => clearInterval(i);
  }, [hasRinging]);

  // ---- ações ----
  const startSession = useCallback((recipe: Recipe, servings: number) => {
    const factor = servings / recipe.servings;
    const id = crypto.randomUUID();
    const session: CookingSession = {
      id,
      recipeId: recipe.id,
      title: recipe.title,
      servings,
      baseServings: recipe.servings,
      ingredients: recipe.ingredients.map((i) => ({
        ...i,
        amount: i.amount === null ? null : i.amount * factor,
      })),
      steps: recipe.steps,
      currentStep: 0,
      completedSteps: [],
      checkedIngredients: [],
      timers: {},
      startedAt: Date.now(),
    };
    setSessions((prev) => [...prev, session]);
    setSelectedId(id);
    return id;
  }, []);

  const endSession = useCallback((id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    void cancelPushes(`${id}:`).catch(() => {});
  }, []);

  const setCurrentStep = useCallback(
    (id: string, step: number) => update(id, (s) => ({ ...s, currentStep: step })),
    [update],
  );

  const completeStep = useCallback(
    (id: string, step: number) =>
      update(id, (s) => {
        const done = s.completedSteps.includes(step)
          ? s.completedSteps.filter((x) => x !== step)
          : [...s.completedSteps, step];
        const isNowDone = done.includes(step);
        let nextStep = s.currentStep;
        if (isNowDone) {
          const after = s.steps.findIndex((_, i) => i > step && !done.includes(i));
          nextStep = after === -1 ? s.steps.findIndex((_, i) => !done.includes(i)) : after;
          if (nextStep === -1) nextStep = step;
        } else {
          nextStep = step;
        }
        return { ...s, completedSteps: done, currentStep: nextStep };
      }),
    [update],
  );

  const toggleIngredient = useCallback(
    (id: string, ingredientId: string) =>
      update(id, (s) => ({
        ...s,
        checkedIngredients: s.checkedIngredients.includes(ingredientId)
          ? s.checkedIngredients.filter((x) => x !== ingredientId)
          : [...s.checkedIngredients, ingredientId],
      })),
    [update],
  );

  const startTimer = useCallback(
    (id: string, step: number) => {
      const s = sessionsRef.current.find((x) => x.id === id);
      if (!s) return;
      const existing = s.timers[step];
      const base = s.steps[step]?.duration ?? 0;
      let remaining: number;
      let duration: number;
      if (existing && existing.status === "paused") {
        remaining = existing.remaining;
        duration = existing.duration;
      } else {
        remaining = base;
        duration = base;
      }
      if (remaining <= 0) return;
      const endsAt = Date.now() + remaining * 1000;
      const warnBefore = getWarnBefore();
      updateTimer(id, step, () => ({
        duration,
        endsAt,
        remaining,
        status: "running",
        warned: remaining <= warnBefore,
        alarmDismissed: false,
      }));
      setNow(Date.now());
      scheduleFor(s, step, endsAt);
    },
    [scheduleFor, updateTimer],
  );

  const pauseTimer = useCallback(
    (id: string, step: number) => {
      updateTimer(id, step, (t) =>
        t && t.status === "running"
          ? { ...t, status: "paused", remaining: remainingOf(t, Date.now()), endsAt: null }
          : t,
      );
      void schedulePushes(timerKey(id, step), []).catch(() => {});
    },
    [updateTimer],
  );

  const resetTimer = useCallback(
    (id: string, step: number) => {
      updateTimer(id, step, () => undefined);
      void schedulePushes(timerKey(id, step), []).catch(() => {});
    },
    [updateTimer],
  );

  const addTime = useCallback(
    (id: string, step: number, seconds: number) => {
      const s = sessionsRef.current.find((x) => x.id === id);
      if (!s) return;
      const t = s.timers[step];
      const warnBefore = getWarnBefore();
      if (!t || t.status === "done") {
        // timer terminado (ou nunca iniciado): começa um novo com +N
        const endsAt = Date.now() + seconds * 1000;
        updateTimer(id, step, () => ({
          duration: seconds, endsAt, remaining: seconds, status: "running",
          warned: seconds <= warnBefore, alarmDismissed: false,
        }));
        scheduleFor(s, step, endsAt);
      } else if (t.status === "running" && t.endsAt) {
        const endsAt = t.endsAt + seconds * 1000;
        const left = (endsAt - Date.now()) / 1000;
        updateTimer(id, step, () => ({ ...t, endsAt, duration: t.duration + seconds, warned: left <= warnBefore }));
        scheduleFor(s, step, endsAt);
      } else {
        updateTimer(id, step, () => ({ ...t, remaining: t.remaining + seconds, duration: t.duration + seconds }));
      }
      setNow(Date.now());
    },
    [scheduleFor, updateTimer],
  );

  const dismissAlarm = useCallback(
    (id: string, step: number) =>
      updateTimer(id, step, (t) => (t ? { ...t, alarmDismissed: true } : t)),
    [updateTimer],
  );

  const activeTimers = useMemo(() => {
    const list: ActiveTimer[] = [];
    for (const s of sessions) {
      for (const [k, timer] of Object.entries(s.timers)) {
        list.push({ session: s, stepIndex: Number(k), timer, remaining: remainingOf(timer, now) });
      }
    }
    const order = { done: 0, running: 1, paused: 2 } as const;
    return list.sort((a, b) => order[a.timer.status] - order[b.timer.status] || a.remaining - b.remaining);
  }, [sessions, now]);

  const ringing = useMemo(
    () => activeTimers.filter((a) => a.timer.status === "done" && !a.timer.alarmDismissed),
    [activeTimers],
  );

  const value: CookingContextValue = {
    sessions, now, ready, startSession, endSession, setCurrentStep, completeStep, toggleIngredient,
    startTimer, pauseTimer, resetTimer, addTime, dismissAlarm, activeTimers, ringing,
    selectedId, setSelectedId,
  };

  return <CookingContext.Provider value={value}>{children}</CookingContext.Provider>;
}
