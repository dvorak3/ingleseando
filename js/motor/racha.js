/**
 * @module
 * @remarks Cálculo puro de la racha de estudio a partir del progreso y una fecha de referencia.
 */

export const DIAS_SIN_PRACTICA_PARA_PERDER_RACHA = 2;

/**
 * Convierte una fecha de actividad DD/MM/AAAA a AAAA-MM-DD si es válida.
 * @param {*} fecha Fecha almacenada.
 * @returns {string|null} Fecha ISO o null si el valor no es válido.
 */
function convertirFechaActividad(fecha) {
  if (typeof fecha !== "string" || !/^\d{2}\/\d{2}\/\d{4}$/.test(fecha)) return null;
  const [dia, mes, anio] = fecha.split("/").map(Number);
  if (mes < 1 || mes > 12 || dia < 1) return null;
  const bisiesto = anio % 4 === 0 && (anio % 100 !== 0 || anio % 400 === 0);
  const diasPorMes = [31, bisiesto ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (dia > diasPorMes[mes - 1]) return null;
  return `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/**
 * Extrae las fechas únicas con actividad de tests y repasos inteligentes.
 * @param {Object<string, *>} progreso Estado completo del progreso.
 * @returns {Set<string>} Fechas de actividad en formato AAAA-MM-DD.
 */
export function obtenerFechasActividad(progreso) {
  const fechas = new Set();
  const agregar = (fecha) => {
    const iso = convertirFechaActividad(fecha);
    if (iso) fechas.add(iso);
  };

  Object.keys(progreso).forEach((clave) => {
    if (!clave.startsWith("test_")) return;
    const item = progreso[clave];
    if (!item || typeof item !== "object") return;
    agregar(item.ultimo);
    if (Array.isArray(item.historial)) {
      item.historial.forEach((registro) => agregar(registro && registro.fecha));
    }
  });

  const diasRepaso = progreso._meta && Array.isArray(progreso._meta.diasRepasoInteligente)
    ? progreso._meta.diasRepasoInteligente
    : [];
  diasRepaso.forEach(agregar);
  return fechas;
}

/**
 * Retrocede un día de calendario en formato DD/MM/AAAA.
 * @param {string} fecha Fecha de actividad.
 * @returns {string} Fecha del día anterior.
 */
function diaAnterior(fecha) {
  let [dia, mes, anio] = fecha.split("/").map(Number);
  if (dia > 1) {
    dia--;
  } else {
    if (mes > 1) {
      mes--;
    } else {
      mes = 12;
      anio--;
    }
    const bisiesto = anio % 4 === 0 && (anio % 100 !== 0 || anio % 400 === 0);
    const diasPorMes = [31, bisiesto ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    dia = diasPorMes[mes - 1];
  }
  return `${String(dia).padStart(2, "0")}/${String(mes).padStart(2, "0")}/${anio}`;
}

/**
 * Calcula la racha vigente y los días incluidos, dejando pasar un único día sin actividad.
 * @param {Set<string>} fechasActividad Fechas de actividad en formato AAAA-MM-DD.
 * @param {string} hoy Fecha de referencia en formato AAAA-MM-DD.
 * @returns {{dias: number, practicoHoy: boolean, fechasRachaActual: Set<string>}} Resumen de racha y fechas incluidas.
 */
export function calcularRachaActiva(fechasActividad, hoy) {
  const fechasDDMMAAAA = new Set(
    Array.from(fechasActividad, (fecha) => {
      if (typeof fecha !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null;
      const [anio, mes, dia] = fecha.split("-");
      return `${dia}/${mes}/${anio}`;
    }).filter(Boolean)
  );
  const [anio, mes, dia] = hoy.split("-");
  const hoyActividad = `${dia}/${mes}/${anio}`;
  let cursor = hoyActividad;
  let diasSinPracticar = 0;
  let dias = 0;
  const fechasRachaActual = new Set();

  while (diasSinPracticar < DIAS_SIN_PRACTICA_PARA_PERDER_RACHA) {
    if (fechasDDMMAAAA.has(cursor)) {
      dias += 1;
      diasSinPracticar = 0;
      const [fechaDia, fechaMes, fechaAnio] = cursor.split("/");
      fechasRachaActual.add(`${fechaAnio}-${fechaMes}-${fechaDia}`);
    } else {
      diasSinPracticar += 1;
      if (diasSinPracticar === 1) {
        const [fechaDia, fechaMes, fechaAnio] = cursor.split("/");
        fechasRachaActual.add(`${fechaAnio}-${fechaMes}-${fechaDia}`);
      }
    }
    cursor = diaAnterior(cursor);
  }

  return {
    dias,
    practicoHoy: fechasDDMMAAAA.has(hoyActividad),
    fechasRachaActual
  };
}

/**
 * Calcula la racha vigente y si hubo práctica hoy.
 * @param {Object<string, *>} progreso Estado completo del progreso.
 * @param {string} hoy Fecha de referencia en formato AAAA-MM-DD.
 * @returns {{dias: number, practicoHoy: boolean}} Días practicados en la racha vigente y actividad de hoy.
 */
export function rachaEstudio(progreso, hoy) {
  const { dias, practicoHoy } = calcularRachaActiva(obtenerFechasActividad(progreso), hoy);
  return { dias, practicoHoy };
}
