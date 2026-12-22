/**
 * @module
 * @remarks Coordina el resumen de racha y la suscripción a notificaciones Push.
 */

import { obtenerProgresoLocal } from "../infra/actividad-local.js";
import { crearClienteNotificacionesPush } from "../infra/notificaciones-push.js";
import { calcularRachaActiva, obtenerFechasActividad } from "../motor/racha.js";

function formatearFechaLocal(fecha) {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}-${String(fecha.getDate()).padStart(2, "0")}`;
}

/**
 * @param {{getProgreso?: () => Object<string, *>, getAhora?: () => Date, getZonaHoraria?: () => string, push?: ReturnType<typeof crearClienteNotificacionesPush>}} [deps]
 * @returns {{obtenerResumen: () => {dias: number, practicoHoy: boolean, semana: Array<{fecha: string, completado: boolean, descanso: boolean}>}, activar: () => Promise<void>, sincronizarActividad: (opciones?: {keepalive?: boolean}) => Promise<boolean>, tieneSuscripcion: () => Promise<boolean>}}
 */
export function crearServicioNotificaciones({
  getProgreso = obtenerProgresoLocal,
  getAhora = () => new Date(),
  getZonaHoraria = () => Intl.DateTimeFormat().resolvedOptions().timeZone,
  push = crearClienteNotificacionesPush()
} = {}) {
  function obtenerResumen() {
    const ahora = getAhora();
    const fechasActividad = obtenerFechasActividad(getProgreso());
    const hoy = formatearFechaLocal(ahora);
    const resumenRacha = calcularRachaActiva(fechasActividad, hoy);
    const lunes = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - ((ahora.getDay() + 6) % 7));
    const semana = Array.from({ length: 7 }, (_, indice) => {
      const fecha = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + indice);
      const claveFecha = formatearFechaLocal(fecha);
      const anterior = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() - 1);
      const siguiente = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + 1);
      const completado = fechasActividad.has(claveFecha);
      const descanso = !completado
        && resumenRacha.fechasRachaActual.has(claveFecha)
        && fechasActividad.has(formatearFechaLocal(anterior))
        && fechasActividad.has(formatearFechaLocal(siguiente));
      return { fecha: claveFecha, completado, descanso };
    });

    return {
      dias: resumenRacha.dias,
      practicoHoy: resumenRacha.practicoHoy,
      semana
    };
  }

  function obtenerUltimaActividad() {
    const fechas = Array.from(obtenerFechasActividad(getProgreso()));
    return fechas.sort().at(-1) || null;
  }

  function activar() {
    return push.activar({
      ultimaActividad: obtenerUltimaActividad(),
      zonaHoraria: getZonaHoraria()
    });
  }

  function sincronizarActividad({ keepalive = false } = {}) {
    return push.sincronizarActividad({
      ultimaActividad: obtenerUltimaActividad(),
      zonaHoraria: getZonaHoraria(),
      keepalive
    });
  }

  return {
    obtenerResumen,
    activar,
    sincronizarActividad,
    tieneSuscripcion: push.tieneSuscripcion
  };
}
