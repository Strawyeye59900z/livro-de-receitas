"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BackIcon, MinusIcon, PlusIcon } from "./icons";

export function PageHeader({
  title,
  back,
  right,
}: {
  title: string;
  back?: string | true;
  right?: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <header className="pt-safe sticky top-0 z-20 bg-cream/95 backdrop-blur">
      <div className="flex min-h-14 items-center gap-1 px-2">
        {back ? (
          typeof back === "string" ? (
            <Link href={back} className="btn-ghost -ml-1 px-2" aria-label="Voltar">
              <BackIcon />
            </Link>
          ) : (
            <button onClick={() => router.back()} className="btn-ghost -ml-1 px-2" aria-label="Voltar">
              <BackIcon />
            </button>
          )
        ) : (
          <div className="w-2" />
        )}
        <h1 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h1>
        <div className="flex items-center gap-1">{right}</div>
      </div>
    </header>
  );
}

export function Stepper({
  value,
  onChange,
  min = 1,
  max = 100,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  label?: string;
}) {
  return (
    <div className="inline-flex items-center rounded-2xl border border-stone-300 bg-white">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        className="flex h-11 w-11 items-center justify-center text-brand disabled:text-stone-300"
        aria-label="Diminuir"
      >
        <MinusIcon className="h-5 w-5" />
      </button>
      <span className="min-w-16 text-center font-semibold tabular-nums">
        {value}
        {label && <span className="ml-1 font-normal text-stone-500">{label}</span>}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        className="flex h-11 w-11 items-center justify-center text-brand disabled:text-stone-300"
        aria-label="Aumentar"
      >
        <PlusIcon className="h-5 w-5" />
      </button>
    </div>
  );
}

export function Spinner() {
  return (
    <div className="flex justify-center py-16">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-soft border-t-brand" />
    </div>
  );
}
