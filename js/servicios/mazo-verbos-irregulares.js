/**
 * @module
 * @remarks Carga e inicializa el mazo English Irregular Verbs para repaso Anki.
 */

import { claveTarjeta } from "../datos/tarjeta.js";
import { hoyISO } from "../motor/fechas.js";
import { obtenerProgreso, guardarProgreso } from "../infra/almacen-local.js";
import { crearTarjeta } from "./mazo.js";

const IRREGULAR_VERBS_TEST_ID = 9300;
const IRREGULAR_VERBS_CARD_COUNT = 140;

function validarMazoVerbosIrregulares(mazo) {
  if (
    !mazo
    || mazo.deckId !== "English_Irregular_verbs"
    || !Array.isArray(mazo.cards)
    || !mazo.cards.length
  ) {
    throw new Error("El archivo English Irregular Verbs no tiene un formato válido.");
  }
  for (const [indice, tarjeta] of mazo.cards.entries()) {
    if (
      !tarjeta
      || typeof tarjeta.word !== "string"
      || typeof tarjeta.definition !== "string"
      || !tarjeta.definition.trim()
    ) {
      throw new Error(`La tarjeta de verbo ${indice + 1} no contiene palabra y definición válidas.`);
    }
  }
  return mazo;
}

async function cargarMazoVerbosIrregulares(fetchImpl = globalThis.fetch) {
  const baseUrl = import.meta.env?.BASE_URL || "/";
  const respuesta = await fetchImpl(`${baseUrl}data/irregular-verbs.json`);
  if (!respuesta.ok) {
    throw new Error(`No se pudo cargar English Irregular Verbs (${respuesta.status}).`);
  }
  return validarMazoVerbosIrregulares(await respuesta.json());
}

async function inicializarProgresoMazoVerbosIrregulares(cantidad = IRREGULAR_VERBS_CARD_COUNT) {
  if (!Number.isSafeInteger(cantidad) || cantidad < 1) {
    throw new Error("La cantidad de tarjetas de verbos irregulares no es válida.");
  }
  const progreso = obtenerProgreso();
  if (!progreso._tarjetas || typeof progreso._tarjetas !== "object") {
    progreso._tarjetas = {};
  }

  let cambio = false;
  for (let preguntaIdx = 0; preguntaIdx < cantidad; preguntaIdx += 1) {
    const clave = claveTarjeta(IRREGULAR_VERBS_TEST_ID, preguntaIdx);
    if (!progreso._tarjetas[clave]) {
      progreso._tarjetas[clave] = crearTarjeta(
        IRREGULAR_VERBS_TEST_ID,
        preguntaIdx,
        hoyISO(),
        "Verbos irregulares"
      );
      cambio = true;
    }
  }
  if (cambio) await guardarProgreso(progreso);
}

async function inicializarMazoVerbosIrregulares(mazo = null) {
  const datos = validarMazoVerbosIrregulares(
    mazo || await cargarMazoVerbosIrregulares()
  );
  await inicializarProgresoMazoVerbosIrregulares(datos.cards.length);
  return datos;
}

export {
  IRREGULAR_VERBS_TEST_ID,
  IRREGULAR_VERBS_CARD_COUNT,
  validarMazoVerbosIrregulares,
  cargarMazoVerbosIrregulares,
  inicializarProgresoMazoVerbosIrregulares,
  inicializarMazoVerbosIrregulares
};
