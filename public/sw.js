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

  const destino = typeof payload.url === "string" && payload.url.startsWith("/")
    ? new URL(payload.url, self.location.origin).href
    : new URL("/", self.location.origin).href;
  event.waitUntil(self.registration.showNotification(payload.title || "Tu racha está en riesgo", {
    body: payload.body || "Haz un repaso para mantener tu racha de estudio.",
    icon: "/icons/ingleseando.svg",
    badge: "/icons/ingleseando.svg",
    tag: payload.tag || "racha-en-riesgo",
    renotify: false,
    data: { destino }
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destino = event.notification.data && event.notification.data.destino
    ? event.notification.data.destino
    : new URL("/", self.location.origin).href;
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
