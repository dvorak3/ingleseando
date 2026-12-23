/**
 * @module
 * @remarks Lógica pura de repetición espaciada para el mazo Anki.
 */

/**
 * @typedef {Object} TarjetaAnki Estado de repetición de una pregunta.
 * @property {number} testId Test de origen.
 * @property {number} preguntaIdx Índice de pregunta desde cero.
 * @property {'nueva'|'aprendiendo'|'joven'|'madura'} madurez Nivel actual.
 * @property {number} fallos Número acumulado de fallos.
 * @property {number} aciertosSeguidos Número de aciertos consecutivos.
 * @property {number} intervaloDias Intervalo actual en días.
 * @property {number} [estabilidad] Estado FSRS S, conservado si está presente.
 * @property {number} [dificultad] Estado FSRS D, conservado si está presente.
 * @property {number} stability Estado FSRS S.
 * @property {number} difficulty Estado FSRS D.
 * @property {number} elapsed_days Días transcurridos desde la última revisión.
 * @property {number} scheduled_days Intervalo FSRS en días.
 * @property {number} reps Revisiones según FSRS.
 * @property {number} lapses Olvidos durante Review según FSRS.
 * @property {number} learning_steps Paso actual de aprendizaje.
 * @property {'New'|'Learning'|'Review'|'Relearning'} state Estado FSRS.
 * @property {string|undefined} last_review Fecha ISO de última revisión.
 * @property {string} proximaRevision Fecha AAAA-MM-DD o instante ISO de próxima revisión.
 * @property {string} [categoria] Categoría DGT.
 * @property {string} [introducida] Fecha ISO de primera revisión.
 * @property {string} [ultimaRevision] Fecha ISO de última revisión.
 * @property {number} [revisiones] Número de revisiones.
 * @property {number} [ultimoTiempoSeg] Último tiempo de respuesta.
 * @property {number} [tiempoMedioSeg] Tiempo medio de respuesta.
 * @property {number} [nTiempos] Número de tiempos medidos.
 * @property {number} [mejorTiempoSeg] Mejor tiempo de respuesta acertada.
 */

/**
 * @typedef {Object} ContextoFsrs
 * @property {Date} [ahora] Instante de la respuesta, necesario para pasos de aprendizaje cortos.
 * @property {number} [requestRetention] Retención deseada configurada para FSRS.
 */

import { diasEntreISO, sumarDiasISO } from "./fechas.js";
import { tarjetaDesdeJSON } from "../datos/tarjeta.js";

const RETENCION_FSRS_POR_DEFECTO = 0.9;

function fechaFsrs(fecha) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    const [anio, mes, dia] = fecha.split("-").map(Number);
    const resultado = new Date(anio, mes - 1, dia, 12);
    if (resultado.getFullYear() === anio && resultado.getMonth() === mes - 1 && resultado.getDate() === dia) {
      return resultado;
    }
    throw new Error(`Fecha FSRS no válida: ${fecha}`);
  }
  const resultado = new Date(fecha);
  if (Number.isFinite(resultado.getTime())) return resultado;
  throw new Error(`Fecha FSRS no válida: ${fecha}`);
}

function fechaProgramadaFsrs(valor, respaldo) {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(valor)) {
    return fechaFsrs(respaldo);
  }
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(valor)
    ? new Date(`${valor}T12:00:00`)
    : new Date(valor);
  return Number.isFinite(fecha.getTime()) ? fechaFsrs(valor) : fechaFsrs(respaldo);
}

// Función pura: devuelve el nuevo estado de la tarjeta sin modificar la original
/**
 * Calcula el próximo estado de una tarjeta sin mutar el objeto original.
 * @param {TarjetaAnki} tarjeta Estado actual.
 * @param {'again'|'hard'|'medium'|'easy'} nivelConfianza Calificación elegida.
 * @param {string} hoy Fecha de referencia AAAA-MM-DD.
 * @param {ContextoFsrs|null} [contextoFsrs=null] Opciones de FSRS.
 * @param {(tarjeta: Object<string, *>, ahora: Date, nivel: string, requestRetention: number) => Object<string, *>} calcularSiguienteEstadoFsrs Adaptador FSRS inyectado.
 * @returns {TarjetaAnki} Copia actualizada de la tarjeta.
 * @throws {Error} Si el nivel de confianza no está admitido.
 */
function calcularNuevoEstadoTarjeta(tarjeta, nivelConfianza, hoy, contextoFsrs = null, calcularSiguienteEstadoFsrs) {
  if (!["again", "hard", "medium", "easy"].includes(nivelConfianza)) {
    throw new Error(`Nivel de confianza no válido: ${nivelConfianza}`);
  }
  if (typeof calcularSiguienteEstadoFsrs !== "function") {
    throw new Error("Se requiere inyectar el adaptador de FSRS.");
  }

  const original = tarjetaDesdeJSON(tarjeta);
  const asi = Number(tarjeta.aciertosSeguidos) || 0;
  const ultimaRevisionInferida = original.last_review
    || (original.intervaloDias > 0 && /^\d{4}-\d{2}-\d{2}(?:$|T)/.test(original.proximaRevision)
      ? sumarDiasISO(original.proximaRevision.slice(0, 10), -original.intervaloDias)
      : original.introducida);
  const due = fechaProgramadaFsrs(original.proximaRevision, hoy);
  const ahora = contextoFsrs?.ahora instanceof Date
    && Number.isFinite(contextoFsrs.ahora.getTime())
    ? contextoFsrs.ahora
    : fechaFsrs(hoy);
  const tarjetaFsrs = calcularSiguienteEstadoFsrs({
    due,
    stability: original.stability,
    difficulty: original.difficulty,
    elapsed_days: ultimaRevisionInferida ? Math.max(0, diasEntreISO(ultimaRevisionInferida, hoy)) : original.elapsed_days,
    scheduled_days: original.scheduled_days,
    learning_steps: original.learning_steps,
    reps: original.reps,
    lapses: original.lapses,
    state: original.state,
    last_review: ultimaRevisionInferida ? fechaFsrs(ultimaRevisionInferida) : undefined
  }, ahora, nivelConfianza, contextoFsrs?.requestRetention ?? RETENCION_FSRS_POR_DEFECTO);
  const estadoFsrs = tarjetaFsrs.state;
  const intervaloFinal = Math.max(0, tarjetaFsrs.scheduled_days);
  const pasoIntradiario = ["Learning", "Relearning"].includes(estadoFsrs)
    && Number(tarjetaFsrs.scheduled_days) === 0;
  const proximaRevision = pasoIntradiario
    ? tarjetaFsrs.dueAt
    : sumarDiasISO(hoy, intervaloFinal);

  const nueva = {
    ...original,
    estabilidad: tarjetaFsrs.stability,
    dificultad: tarjetaFsrs.difficulty,
    stability: tarjetaFsrs.stability,
    difficulty: tarjetaFsrs.difficulty,
    elapsed_days: 0,
    scheduled_days: intervaloFinal,
    reps: tarjetaFsrs.reps,
    lapses: tarjetaFsrs.lapses,
    learning_steps: tarjetaFsrs.learning_steps,
    state: estadoFsrs,
    last_review: hoy,
    fallos: (Number(tarjeta.fallos) || 0) + (nivelConfianza === "again" ? 1 : 0),
    aciertosSeguidos: nivelConfianza === "again"
      ? 0
      : nivelConfianza === "hard"
        ? Math.max(1, asi)
        : nivelConfianza === "easy"
          ? asi + 2
          : asi + 1,
    intervaloDias: intervaloFinal,
    proximaRevision
  };
  nueva.madurez = estadoFsrs === "Review"
    ? (original.state === "Review" && original.madurez === "madura" ? "madura" : "joven")
    : "aprendiendo";

  if (!tarjeta.introducida && tarjeta.madurez === "nueva") nueva.introducida = hoy; // día en que se estudió por 1ª vez
  nueva.ultimaRevision = hoy;
  nueva.proximaRevision = proximaRevision;
  return tarjetaDesdeJSON(nueva);
}

const ANKI_TOPE_TIEMPO_SEG = 60; // tope para estadísticas (ausencias, pausas...)

// Tiempo válido (segundos, con tope y 1 decimal) o null si no es un número utilizable
/**
 * Valida y limita un tiempo de respuesta para estadísticas.
 * @param {*} tiempoSegundos Valor recibido.
 * @returns {?number} Tiempo normalizado o null si no es utilizable.
 */
function normalizarTiempoSeg(tiempoSegundos) {
  const t = Number(tiempoSegundos);
  if (tiempoSegundos === null || tiempoSegundos === undefined || !Number.isFinite(t) || t < 0) return null;
  return Math.round(Math.min(ANKI_TOPE_TIEMPO_SEG, t) * 10) / 10;
}

/**
 * Calcula una calificación de tarjeta y devuelve el progreso actualizado sin mutar el original.
 * @param {Object<string, *>} progreso Estado completo previo.
 * @param {string} clave Clave de tarjeta.
 * @param {'again'|'hard'|'medium'|'easy'} nivelConfianza Nivel elegido.
 * @param {*} tiempoSegundos Duración de la respuesta en segundos.
 * @param {boolean|undefined} acierto Si la respuesta fue correcta.
 * @param {string} hoy Fecha de referencia AAAA-MM-DD.
 * @param {Object<string, *> | null} [config=null] Configuración Anki actual.
 * @param {(tarjeta: Object<string, *>, ahora: Date, nivel: string, requestRetention: number) => Object<string, *>} calcularSiguienteEstadoFsrs Adaptador FSRS inyectado.
 * @param {Date|null} [ahora=null] Instante de la respuesta para pasos de aprendizaje intradiarios.
 * @returns {Object<string, *>} Copia actualizada del progreso.
 * @throws {Error} Si la tarjeta no existe o el nivel, los días o la configuración son inválidos.
 */
function calcularProgresoCalificarTarjetaAnki(progreso, clave, nivelConfianza, tiempoSegundos, acierto, hoy, config = null, calcularSiguienteEstadoFsrs, ahora = null) {
  const tarjeta = progreso._tarjetas && progreso._tarjetas[clave];
  if (!tarjeta) throw new Error(`La tarjeta ${clave} no existe en el mazo`);

  const contextoFsrs = config
    ? {
      ...(ahora instanceof Date && Number.isFinite(ahora.getTime()) ? { ahora } : {}),
      ...(Number.isFinite(config.requestRetention)
        ? { requestRetention: config.requestRetention }
        : {})
    }
    : null;
  const nueva = calcularNuevoEstadoTarjeta(
    tarjeta,
    nivelConfianza,
    hoy,
    contextoFsrs,
    calcularSiguienteEstadoFsrs
  );

  const revisionesPrevias = Number(tarjeta.revisiones) || 0;
  nueva.revisiones = revisionesPrevias + 1;

  const t = normalizarTiempoSeg(tiempoSegundos);
  if (t !== null) {
    const mediaPrevia = Number(tarjeta.tiempoMedioSeg);
    const nPrevias = Number(tarjeta.nTiempos) || (mediaPrevia > 0 ? revisionesPrevias : 0);

    nueva.ultimoTiempoSeg = t;
    nueva.tiempoMedioSeg = nPrevias > 0 && mediaPrevia > 0
      ? Math.round(((mediaPrevia * nPrevias + t) / (nPrevias + 1)) * 100) / 100
      : t;
    nueva.nTiempos = nPrevias + 1;

    const fueAcierto = acierto === undefined ? nivelConfianza !== "again" : acierto === true;
    if (fueAcierto) {
      const mejorPrevio = Number(tarjeta.mejorTiempoSeg);
      nueva.mejorTiempoSeg = mejorPrevio > 0 ? Math.min(mejorPrevio, t) : t;
    }
  }

  const tarjetas = Array.isArray(progreso._tarjetas)
    ? Object.assign([...progreso._tarjetas], progreso._tarjetas)
    : { ...progreso._tarjetas };
  tarjetas[clave] = tarjetaDesdeJSON(nueva);

  return {
    ...progreso,
    _tarjetas: tarjetas
  };
}

// Revisiones de una tarjeta (con estimación para tarjetas antiguas sin el campo "revisiones")
/**
 * Obtiene el número de revisiones, estimándolo para tarjetas de versiones antiguas.
 * @param {TarjetaAnki} t Tarjeta que se consulta.
 * @returns {number} Revisiones estimadas o almacenadas.
 */
function revisionesDeTarjeta(t) {
  const fallos = Number(t.fallos) || 0;
  const rev = Number(t.revisiones);
  if (rev > 0) return Math.max(rev, fallos);
  return Math.max(fallos + (Number(t.aciertosSeguidos) || 0), fallos, t.madurez !== "nueva" ? 1 : 0);
}

export {
  calcularNuevoEstadoTarjeta,
  normalizarTiempoSeg,
  calcularProgresoCalificarTarjetaAnki,
  revisionesDeTarjeta
};
