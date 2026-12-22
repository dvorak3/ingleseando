/**
 * @param {string} fecha
 * @returns {boolean}
 */
function esFechaISO(fecha) {
  if (typeof fecha !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const fechaUTC = new Date(Date.UTC(anio, mes - 1, dia));
  return fechaUTC.getUTCFullYear() === anio
    && fechaUTC.getUTCMonth() === mes - 1
    && fechaUTC.getUTCDate() === dia;
}

/**
 * @param {string} ultimaActividad
 * @param {string} fechaLocal
 * @returns {number}
 */
function diasEntreFechas(ultimaActividad, fechaLocal) {
  if (!esFechaISO(ultimaActividad) || !esFechaISO(fechaLocal)) return -1;
  const instanteActividad = Date.parse(`${ultimaActividad}T00:00:00Z`);
  const instanteLocal = Date.parse(`${fechaLocal}T00:00:00Z`);
  return (instanteLocal - instanteActividad) / 86_400_000;
}

/**
 * @param {{lastActivity?: string|null, lastNotifiedDate?: string|null}} suscripcion
 * @param {{fecha: string, hora: number, minuto: number}} horaLocal
 * @returns {boolean}
 */
export function debeEnviarAvisoRacha(suscripcion, horaLocal) {
  return horaLocal.hora === 12
    && horaLocal.minuto === 0
    && esFechaISO(horaLocal.fecha)
    && esFechaISO(suscripcion.lastActivity)
    && suscripcion.lastNotifiedDate !== horaLocal.fecha
    && diasEntreFechas(suscripcion.lastActivity, horaLocal.fecha) === 2;
}

/**
 * @param {Date} ahora
 * @param {string} zonaHoraria
 * @returns {{fecha: string, hora: number, minuto: number}}
 */
export function obtenerHoraLocal(ahora, zonaHoraria) {
  const partes = new Intl.DateTimeFormat("en", {
    timeZone: zonaHoraria,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(ahora);
  const valores = Object.fromEntries(partes.map(({ type, value }) => [type, value]));
  return {
    fecha: `${valores.year}-${valores.month}-${valores.day}`,
    hora: Number(valores.hour),
    minuto: Number(valores.minute)
  };
}
