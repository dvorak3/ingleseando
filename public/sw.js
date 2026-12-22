self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  if (event.data) {
    try {
      const datos = event.data.json();
      if (!datos || typeof datos !== "object" || Array.isArray(datos)) {
        throw new TypeError("El contenido Push debe ser un objeto JSON.");
      }
      payload = datos;
    } catch (error) {
      console.error("La notificación Push recibida no contiene JSON válido:", error);
    }
  }

  const scope = self.registration.scope;
  const destinoSolicitado = typeof payload.url === "string" && payload.url.startsWith("/")
    ? new URL(payload.url.replace(/^\/+/, ""), scope).href
    : scope;
  const destino = destinoSolicitado.startsWith(scope) ? destinoSolicitado : scope;
  event.waitUntil(self.registration.showNotification(payload.title || "Tu racha está en riesgo", {
    body: payload.body || "Haz un repaso para mantener tu racha de estudio.",
    icon: new URL("./icons/ingleseando-192.png", scope).href,
    badge: new URL("./icons/ingleseando-192.png", scope).href,
    tag: payload.tag || "racha-en-riesgo",
    renotify: false,
    data: { destino }
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destino = event.notification.data && event.notification.data.destino
    ? event.notification.data.destino
    : self.registration.scope;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clientes) => {
    const cliente = clientes.find((actual) => new URL(actual.url).origin === self.location.origin);
    if (cliente) {
      await cliente.focus();
      if (cliente.url !== destino) await cliente.navigate(destino);
      return;
    }
    await self.clients.openWindow(destino);
  }));
});
