/* Service worker do Livro de receitas: recebe os pushes dos timers. */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Livro de receitas", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Livro de receitas";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      requireInteraction: Boolean(data.done),
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      vibrate: data.done ? [400, 200, 400, 200, 400] : [200],
      data: { url: data.url || "/cozinhar" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/cozinhar", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of all) {
        if (new URL(client.url).origin === self.location.origin) {
          await client.focus();
          if ("navigate" in client) {
            try {
              await client.navigate(target);
            } catch {
              /* ignora */
            }
          }
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
