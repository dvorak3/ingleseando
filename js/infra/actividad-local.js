/**
 * @module
 * @remarks Lectura ligera del progreso local para el rastreador y las notificaciones.
 */

export const CLAVE_PROGRESO_LOCAL = "progreso_tests";

/**
 * @param {() => Storage} [getStorage]
 * @returns {Object<string, *>}
 */
export function obtenerProgresoLocal(getStorage = () => globalThis.localStorage) {
  const texto = getStorage().getItem(CLAVE_PROGRESO_LOCAL);
  if (texto === null) return {};
  const progreso = JSON.parse(texto);
  if (!progreso || typeof progreso !== "object" || Array.isArray(progreso)) {
    throw new TypeError("El progreso local no tiene el formato esperado.");
  }
  return progreso;
}
