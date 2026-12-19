"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui";
import { InstallHint, usePushStatus } from "@/components/NotificationPrompt";
import { enablePush, getWarnBefore, isStandalone, schedulePushes, setWarnBefore } from "@/lib/push";
import { supabaseBrowser } from "@/lib/supabase/client";

const WARN_OPTIONS = [
  { v: 30, label: "30 segundos antes" },
  { v: 60, label: "1 minuto antes" },
  { v: 120, label: "2 minutos antes" },
  { v: 300, label: "5 minutos antes" },
];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

export default function SettingsPage() {
  const [status, setStatus] = usePushStatus();
  const [warn, setWarn] = useState(60);
  const [email, setEmail] = useState<string | null>(null);
  const [standalone, setStandalone] = useState(true);
  const [installEvt, setInstallEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [testMsg, setTestMsg] = useState<string | null>(null);

  useEffect(() => {
    setWarn(getWarnBefore());
    setStandalone(isStandalone());
    supabaseBrowser().auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
    const early = (window as unknown as { __lrInstall?: BeforeInstallPromptEvent }).__lrInstall;
    if (early) setInstallEvt(early);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  async function test() {
    setTestMsg(null);
    await schedulePushes("teste", [
      { timerKey: "teste", title: "🔔 Teste do Livro de receitas", body: "As notificações estão funcionando!", sendAt: Date.now() + 5000 },
    ]);
    setTestMsg("Teste agendado: bloqueie a tela — a notificação deve chegar em até ~15 segundos.");
  }

  async function signOut() {
    await supabaseBrowser().auth.signOut();
    window.location.replace("/login");
  }

  return (
    <main className="flex-1">
      <PageHeader title="Ajustes" />
      <div className="space-y-4 px-4">
        <section className="card p-4">
          <h2 className="mb-2 font-semibold">Notificações dos timers</h2>
          {status === "enabled" && (
            <>
              <p className="mb-3 text-sm text-green-700">✓ Ativadas neste aparelho.</p>
              <button onClick={test} className="btn-secondary w-full text-sm">Enviar notificação de teste</button>
              {testMsg && <p className="mt-2 text-sm text-stone-600">{testMsg}</p>}
            </>
          )}
          {status === "default" && (
            <button
              onClick={async () => setStatus(await enablePush())}
              className="btn-primary w-full"
            >
              Ativar notificações
            </button>
          )}
          {status === "denied" && (
            <p className="text-sm text-stone-600">
              Bloqueadas. Libere as notificações deste site/app nas configurações do celular.
            </p>
          )}
          {status === "needs-install" && (
            <>
              <p className="mb-2 text-sm text-stone-600">No iPhone, as notificações só funcionam com o app instalado:</p>
              <InstallHint />
            </>
          )}
          {status === "unsupported" && (
            <p className="text-sm text-stone-600">Este navegador não suporta notificações push.</p>
          )}

          <label className="label mt-4" htmlFor="warn">Aviso antes do fim do timer</label>
          <select
            id="warn"
            className="input"
            value={warn}
            onChange={(e) => {
              const v = Number(e.target.value);
              setWarn(v);
              setWarnBefore(v);
            }}
          >
            {WARN_OPTIONS.map((o) => (
              <option key={o.v} value={o.v}>{o.label}</option>
            ))}
          </select>
          <p className="mt-1 text-xs text-stone-500">Você também recebe um aviso quando o tempo acaba.</p>
        </section>

        {!standalone && (
          <section className="card p-4">
            <h2 className="mb-2 font-semibold">Instalar no celular</h2>
            {installEvt ? (
              <button onClick={() => installEvt.prompt()} className="btn-primary w-full">Instalar app</button>
            ) : (
              <InstallHint />
            )}
          </section>
        )}

        <section className="card p-4">
          <h2 className="mb-1 font-semibold">Conta</h2>
          {email && <p className="mb-3 text-sm text-stone-600">{email}</p>}
          <button onClick={signOut} className="btn-secondary w-full">Sair</button>
        </section>
      </div>
    </main>
  );
}
