/**
 * @module
 * @remarks Presenta el consentimiento Push y el rastreador semanal de actividad.
 */

import { crearServicioNotificaciones } from "../../servicios/notificaciones.js";

const servicio = crearServicioNotificaciones();
const aviso = document.getElementById("avisoNotificaciones");
const botonActivar = document.getElementById("btnActivarNotificaciones");
const botonRechazar = document.getElementById("btnRechazarNotificaciones");
const botonCerrar = document.getElementById("btnCerrarAvisoNotificaciones");
const estadoAviso = document.getElementById("estadoNotificaciones");
const textoRacha = document.getElementById("rachaActualTexto");
const pastillaRacha = document.getElementById("rachaPill");
const indicadores = document.querySelectorAll("[data-actividad-dia]");
const PREFERENCIA_AVISO = "ingleseando_aviso_notificaciones";

function mostrarError(error) {
  console.error("No se pudieron inicializar las notificaciones:", error);
  if (estadoAviso) {
    estadoAviso.textContent = error instanceof Error ? error.message : "No se pudo completar la operación.";
    estadoAviso.hidden = false;
  }
}

function renderizarRastreador() {
  const resumen = servicio.obtenerResumen();
  textoRacha.textContent = `Racha ${resumen.dias} ${resumen.dias === 1 ? "día" : "días"}`;
  pastillaRacha.classList.toggle("is-active", resumen.dias > 0);
  pastillaRacha.setAttribute("aria-label", `Racha actual: ${resumen.dias} ${resumen.dias === 1 ? "día" : "días"}`);

  indicadores.forEach((indicador) => {
    const indiceDia = Number(indicador.dataset.actividadDia);
    const dia = resumen.semana[indiceDia];
    const indiceHoy = (new Date().getDay() + 6) % 7;
    indicador.classList.toggle("is-today", indiceDia === indiceHoy);
    indicador.classList.toggle("is-completed", dia.completado);
    indicador.classList.toggle("is-rest-day", dia.descanso);
  });
}

function ocultarAviso() {
  try {
    localStorage.setItem(PREFERENCIA_AVISO, "descartado");
  } catch (error) {
    console.error("No se pudo guardar la preferencia del aviso de notificaciones:", error);
  }
  aviso.hidden = true;
}

async function inicializarAviso() {
  try {
    if (await servicio.tieneSuscripcion()) {
      aviso.hidden = true;
      return;
    }

    if (localStorage.getItem(PREFERENCIA_AVISO) === "descartado") {
      aviso.hidden = true;
      return;
    }

    if (!("Notification" in window) || !("PushManager" in window) || !("serviceWorker" in navigator)) {
      estadoAviso.textContent = "Este navegador no admite notificaciones Push.";
      estadoAviso.hidden = false;
      botonActivar.disabled = true;
      return;
    }

    if (Notification.permission === "denied") {
      estadoAviso.textContent = "Las notificaciones están bloqueadas. Puedes permitirlas en los ajustes del navegador.";
      estadoAviso.hidden = false;
    }
  } catch (error) {
    mostrarError(error);
  }
}

botonActivar.addEventListener("click", async () => {
  botonActivar.disabled = true;
  estadoAviso.hidden = true;
  try {
    await servicio.activar();
    localStorage.setItem(PREFERENCIA_AVISO, "activado");
    aviso.hidden = true;
  } catch (error) {
    mostrarError(error);
  } finally {
    botonActivar.disabled = false;
  }
});

botonRechazar.addEventListener("click", ocultarAviso);
botonCerrar.addEventListener("click", ocultarAviso);

try {
  renderizarRastreador();
  void servicio.sincronizarActividad().catch(mostrarError);
  void inicializarAviso();
  window.addEventListener("storage", (evento) => {
    if (evento.key !== "progreso_tests") return;
    try {
      renderizarRastreador();
      void servicio.sincronizarActividad().catch(mostrarError);
    } catch (error) {
      mostrarError(error);
    }
  });
} catch (error) {
  mostrarError(error);
}
