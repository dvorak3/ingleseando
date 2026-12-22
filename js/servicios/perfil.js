/**
 * @module
 * @remarks Calcula el resumen de perfil a partir del progreso local existente.
 */

import { hoyISO } from '../motor/fechas.js';
import { rachaEstudio } from '../motor/racha.js';

const TOTAL_TESTS = 90;
const FECHA_ACTIVIDAD = /^\d{2}\/\d{2}\/\d{4}$/;

function numeroNoNegativo(valor) {
  if ((typeof valor !== 'number' && typeof valor !== 'string') || String(valor).trim() === '') return null;
  const numero = Number(valor);
  return Number.isFinite(numero) && numero >= 0 ? numero : null;
}

function fallosUltimoIntento(resultado) {
  const fallosActuales = numeroNoNegativo(resultado.fallos);
  if (fallosActuales !== null) return fallosActuales;
  if (!Array.isArray(resultado.historial) || !resultado.historial.length) return null;
  return numeroNoNegativo(resultado.historial.at(-1)?.fallos);
}

function tieneActividadFechada(progreso) {
  const tieneActividadTest = Object.entries(progreso).some(([clave, resultado]) => {
    if (!/^test_\d{3}$/.test(clave) || !resultado || typeof resultado !== 'object') return false;
    if (typeof resultado.ultimo === 'string' && FECHA_ACTIVIDAD.test(resultado.ultimo)) return true;
    return Array.isArray(resultado.historial)
      && resultado.historial.some((intento) =>
        intento && typeof intento.fecha === 'string' && FECHA_ACTIVIDAD.test(intento.fecha)
      );
  });
  if (tieneActividadTest) return true;

  const fechasRepaso = progreso._meta && progreso._meta.diasRepasoInteligente;
  return Array.isArray(fechasRepaso)
    && fechasRepaso.some((fecha) => typeof fecha === 'string' && FECHA_ACTIVIDAD.test(fecha));
}

/**
 * Calcula métricas de los últimos resultados de los tests disponibles.
 * @param {Object<string, *>} progreso Estado guardado de la aplicación.
 * @param {string} hoy Fecha de referencia en formato AAAA-MM-DD.
 * @returns {{testsHechos: number|null, aprobadosPorcentaje: number|null, mediaFallos: number|null, rachaDias: number|null}}
 */
function calcularResumenPerfil(progreso, hoy) {
  const estado = progreso && typeof progreso === 'object' ? progreso : {};
  const resultados = [];

  for (let numero = 1; numero <= TOTAL_TESTS; numero += 1) {
    const resultado = estado[`test_${String(numero).padStart(3, '0')}`];
    if (!resultado || typeof resultado !== 'object' || !(Number(resultado.intentos) > 0)) continue;
    resultados.push(fallosUltimoIntento(resultado));
  }

  const resultadosConFallos = resultados.filter((fallos) => fallos !== null);
  const aprobados = resultadosConFallos.filter((fallos) => fallos <= 3).length;
  const racha = tieneActividadFechada(estado) ? rachaEstudio(estado, hoy).dias : null;

  return {
    testsHechos: resultados.length || null,
    aprobadosPorcentaje: resultadosConFallos.length
      ? Math.round((aprobados / resultadosConFallos.length) * 100)
      : null,
    mediaFallos: resultadosConFallos.length
      ? resultadosConFallos.reduce((total, fallos) => total + fallos, 0) / resultadosConFallos.length
      : null,
    rachaDias: racha
  };
}

/**
 * Devuelve el resumen calculado desde el progreso leído en el momento de uso.
 * @param {() => Object<string, *>} leerProgreso Lector del estado actual del progreso.
 * @returns {{testsHechos: number|null, aprobadosPorcentaje: number|null, mediaFallos: number|null, rachaDias: number|null}}
 */
function obtenerResumenPerfil(leerProgreso) {
  if (typeof leerProgreso !== 'function') {
    throw new TypeError('Se necesita una función para leer el progreso actual.');
  }
  return calcularResumenPerfil(leerProgreso(), hoyISO());
}

/**
 * Punto único para conectar la sesión cuando existan cuentas reales.
 * @returns {null} No hay autenticación implementada todavía.
 */
function obtenerUsuario() {
  return null;
}

export { calcularResumenPerfil, obtenerResumenPerfil, obtenerUsuario };
