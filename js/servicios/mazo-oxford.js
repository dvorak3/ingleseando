/**
 * @module
 * @remarks Carga y prepara el mazo Oxford 3000 con progresión CEFR.
 */

import { claveTarjeta } from "../datos/tarjeta.js";
import { hoyISO } from "../motor/fechas.js";
import { obtenerProgreso, guardarProgreso } from "../infra/almacen-local.js";
import { crearTarjeta, obtenerTarjetas } from "./mazo.js";

const OXFORD_TEST_ID = 92;
const NIVELES_CEFR = ["A1", "A2", "B1", "B2"];

function validarMazoOxford(mazo) {
  if (
    !mazo
    || mazo.deckId !== "oxford3000"
    || !Array.isArray(mazo.cards)
    || !mazo.cards.length
    || !Array.isArray(mazo.levels)
    || !Number.isFinite(mazo.unlockMatureThreshold)
    || mazo.unlockMatureThreshold <= 0
    || mazo.unlockMatureThreshold > 1
  ) {
    throw new Error("El archivo Oxford 3000 no tiene un formato válido.");
  }
  for (const [indice, tarjeta] of mazo.cards.entries()) {
    if (
      !tarjeta
      || typeof tarjeta.word !== "string"
      || !NIVELES_CEFR.includes(tarjeta.level)
      || !tarjeta.translation
    ) {
      throw new Error(`La tarjeta Oxford ${indice + 1} no contiene palabra, traducción y nivel válidos.`);
    }
  }
  return mazo;
}

async function cargarMazoOxford3000(fetchImpl = globalThis.fetch) {
  const baseUrl = import.meta.env?.BASE_URL || "/";
  const respuesta = await fetchImpl(`${baseUrl}data/oxford3000.json`);
  if (!respuesta.ok) {
    throw new Error(`No se pudo cargar Oxford 3000 (${respuesta.status}).`);
  }
  return validarMazoOxford(await respuesta.json());
}

function calcularNivelesDesbloqueadosOxford(tarjetasDeck, tarjetasProgreso, umbral = 0.9) {
  const desbloqueados = [];
  let tarjetasNivelAnterior = null;
  for (let indiceNivel = 0; indiceNivel < NIVELES_CEFR.length; indiceNivel += 1) {
    const nivel = NIVELES_CEFR[indiceNivel];
    const tarjetasNivel = tarjetasDeck
      .map((tarjeta, preguntaIdx) => ({ tarjeta, preguntaIdx }))
      .filter(({ tarjeta }) => tarjeta.level === nivel);
    if (!tarjetasNivel.length) break;

    if (tarjetasNivelAnterior) {
      const maduras = tarjetasNivelAnterior.filter(({ preguntaIdx }) => (
        tarjetasProgreso[claveTarjeta(OXFORD_TEST_ID, preguntaIdx)]?.madurez === "madura"
      )).length;
      if (maduras / tarjetasNivelAnterior.length < umbral) break;
    }

    desbloqueados.push(nivel);
    tarjetasNivelAnterior = tarjetasNivel;
  }
  return desbloqueados;
}

function obtenerProgresoDesbloqueoOxford(tarjetasDeck, tarjetasProgreso, umbral = 0.9) {
  const nivelesDesbloqueados = calcularNivelesDesbloqueadosOxford(
    tarjetasDeck, tarjetasProgreso, umbral
  );
  const siguienteNivel = NIVELES_CEFR[nivelesDesbloqueados.length] || null;
  const nivelRequerido = siguienteNivel
    ? NIVELES_CEFR[nivelesDesbloqueados.length - 1]
    : null;
  const grupo = nivelRequerido
    ? tarjetasDeck
      .map((tarjeta, preguntaIdx) => ({ tarjeta, preguntaIdx }))
      .filter(({ tarjeta }) => tarjeta.level === nivelRequerido)
    : [];
  const maduras = grupo.filter(({ preguntaIdx }) => (
    tarjetasProgreso[claveTarjeta(OXFORD_TEST_ID, preguntaIdx)]?.madurez === "madura"
  )).length;
  return {
    nivelesDesbloqueados,
    siguienteNivel,
    nivelRequerido,
    maduras,
    total: grupo.length,
    porcentaje: grupo.length ? Math.floor((maduras / grupo.length) * 100) : 100,
    umbral
  };
}

async function inicializarMazoOxford3000(mazo = null) {
  const datos = validarMazoOxford(mazo || await cargarMazoOxford3000());
  const progreso = obtenerProgreso();
  if (!progreso._tarjetas || typeof progreso._tarjetas !== "object") {
    progreso._tarjetas = {};
  }
  if (!progreso._meta || typeof progreso._meta !== "object") {
    progreso._meta = {};
  }

  let cambio = false;
  datos.cards.forEach((tarjeta, preguntaIdx) => {
    const clave = claveTarjeta(OXFORD_TEST_ID, preguntaIdx);
    const existente = progreso._tarjetas[clave];
    if (!existente) {
      progreso._tarjetas[clave] = crearTarjeta(
        OXFORD_TEST_ID, preguntaIdx, hoyISO(), tarjeta.level
      );
      cambio = true;
    } else if (existente.categoria !== tarjeta.level) {
      progreso._tarjetas[clave] = { ...existente, categoria: tarjeta.level };
      cambio = true;
    }
  });

  if (progreso._meta.oxford3000Version !== datos.schemaVersion) {
    progreso._meta.oxford3000Version = datos.schemaVersion;
    cambio = true;
  }
  if (cambio) await guardarProgreso(progreso);

  const tarjetasProgreso = obtenerTarjetas();
  return {
    mazo: datos,
    ...obtenerProgresoDesbloqueoOxford(
      datos.cards,
      tarjetasProgreso,
      datos.unlockMatureThreshold
    )
  };
}

export {
  OXFORD_TEST_ID,
  NIVELES_CEFR,
  validarMazoOxford,
  cargarMazoOxford3000,
  calcularNivelesDesbloqueadosOxford,
  obtenerProgresoDesbloqueoOxford,
  inicializarMazoOxford3000
};
