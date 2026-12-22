/**
 * @module
 * @remarks Mantiene al día el último día de actividad durante las sesiones de test y repaso.
 */

import { crearServicioNotificaciones } from "../../servicios/notificaciones.js";

const servicio = crearServicioNotificaciones();

async function sincronizarActividad(keepalive = false) {
  try {
    await servicio.sincronizarActividad({ keepalive });
  } catch (error) {
    console.error("No se pudo sincronizar la actividad para las notificaciones:", error);
  }
}

void sincronizarActividad();
const intervaloSincronizacion = window.setInterval(() => {
  void sincronizarActividad();
}, 60_000);

window.addEventListener("pagehide", () => {
  window.clearInterval(intervaloSincronizacion);
  void sincronizarActividad(true);
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void sincronizarActividad();
});
