/**
 * @module
 * @remarks Carga e inicializa el deck de gramática basado en plantillas.
 */

import { claveTarjeta } from "../datos/tarjeta.js";
import {
  crearInstanciaDeck as crearInstanciaDeckPura,
  validarDeckPlantillas
} from "../datos/instancia-deck.js";
import { hoyISO } from "../motor/fechas.js";
import { obtenerProgreso, guardarProgreso } from "../infra/almacen-local.js";
import { crearTarjeta } from "./mazo.js";

const PLANTILLAS_DECK_ID = "survival_motores_a1_a2";
const PLANTILLAS_TEST_ID = 9400;

async function cargarMazoPlantillas(fetchImpl = globalThis.fetch) {
  const baseUrl = import.meta.env?.BASE_URL || "/";
  const respuesta = await fetchImpl(`${baseUrl}deck_survival_motores.json`);
  if (!respuesta.ok) {
    throw new Error(`No se pudo cargar Present Simple vs Continuous (${respuesta.status}).`);
  }
  return validarDeckPlantillas(await respuesta.json());
}

async function inicializarMazoPlantillas(mazo = null) {
  const datos = validarDeckPlantillas(mazo || await cargarMazoPlantillas());
  if (datos.deck_id !== PLANTILLAS_DECK_ID) {
    throw new Error("El archivo cargado no corresponde al deck Present Simple vs Continuous.");
  }

  const progreso = obtenerProgreso();
  if (!progreso._tarjetas || typeof progreso._tarjetas !== "object") {
    progreso._tarjetas = {};
  }

  let cambio = false;
  datos.cards.forEach((tarjeta, preguntaIdx) => {
    const clave = claveTarjeta(PLANTILLAS_TEST_ID, preguntaIdx);
    if (!progreso._tarjetas[clave]) {
      progreso._tarjetas[clave] = crearTarjeta(
        PLANTILLAS_TEST_ID,
        preguntaIdx,
        hoyISO(),
        tarjeta.skill_tag || "gramatica"
      );
      cambio = true;
    }
  });
  if (cambio) await guardarProgreso(progreso);
  return datos;
}

function crearInstanciaMazoPlantillas(tarjeta, deck, azar) {
  return crearInstanciaDeckPura(tarjeta, deck, azar);
}

export {
  PLANTILLAS_DECK_ID,
  PLANTILLAS_TEST_ID,
  validarDeckPlantillas,
  cargarMazoPlantillas,
  inicializarMazoPlantillas,
  crearInstanciaMazoPlantillas
};
