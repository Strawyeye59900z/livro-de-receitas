"use client";

import { useEffect, useState } from "react";
import { enablePush, isIOS, pushStatus, type PushStatus } from "@/lib/push";
import { BellIcon } from "./icons";

export function usePushStatus() {
  const [status, setStatus] = useState<PushStatus | null>(null);
  useEffect(() => {
    setStatus(pushStatus());
  }, []);
  return [status, setStatus] as const;
}

export function InstallHint() {
  return isIOS() ? (
    <ol className="list-decimal space-y-1 pl-5 text-sm text-stone-700">
      <li>Abra este site no <strong>Safari</strong>.</li>
      <li>Toque em <strong>Compartilhar</strong> (quadrado com seta para cima).</li>
      <li>Escolha <strong>Adicionar à Tela de Início</strong>.</li>
      <li>Abra o app pelo ícone e ative as notificações.</li>
    </ol>
  ) : (
    <ol className="list-decimal space-y-1 pl-5 text-sm text-stone-700">
      <li>No Chrome, toque no menu <strong>⋮</strong>.</li>
      <li>Escolha <strong>Instalar app</strong> (ou “Adicionar à tela inicial”).</li>
    </ol>
  );
}

/** Aviso compacto exibido no modo cozinhando quando o push não está ativo. */
export function NotificationPrompt() {
  const [status, setStatus] = usePushStatus();
  const [busy, setBusy] = useState(false);

  if (!status || status === "enabled" || status === "unsupported") return null;

  return (
    <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-4">
      <div className="flex gap-3">
        <BellIcon className="h-6 w-6 shrink-0 text-amber-600" />
        <div className="min-w-0 flex-1">
          {status === "needs-install" ? (
            <>
              <p className="mb-2 font-semibold text-amber-900">
                Instale o app para ser avisado com a tela bloqueada
              </p>
              <InstallHint />
            </>
          ) : status === "denied" ? (
            <p className="text-sm text-amber-900">
              As notificações estão bloqueadas. Libere nas configurações do navegador/celular para receber os avisos
              dos timers com o app fechado.
            </p>
          ) : (
            <>
              <p className="text-sm text-amber-900">
                Ative as notificações para ser avisado 1 minuto antes e quando cada timer acabar — mesmo com o
                celular bloqueado.
              </p>
              <button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setStatus(await enablePush());
                  setBusy(false);
                }}
                className="btn-primary mt-3 py-2.5 text-sm"
              >
                {busy ? "Ativando…" : "Ativar notificações"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
