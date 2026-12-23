import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
globalThis.WebSocket = require("ws");

const {
  calcularNivelesDesbloqueadosOxford,
  obtenerProgresoDesbloqueoOxford
} = await import("../js/servicios/mazo-oxford.js");
import { claveTarjeta } from "../js/datos/tarjeta.js";

function crearTarjetas(nivel, cantidad) {
  return Array.from({ length: cantidad }, (_, indice) => ({
    word: `${nivel}-${indice}`,
    translation: "traducción",
    level: nivel
  }));
}

function progresoMaduroPorNivel(tarjetas, niveles) {
  const progreso = {};
  tarjetas.forEach((tarjeta, preguntaIdx) => {
    if (niveles.includes(tarjeta.level)) {
      progreso[claveTarjeta(92, preguntaIdx)] = { madurez: "madura" };
    }
  });
  return progreso;
}

test("Oxford solo abre A2 al alcanzar el 90% de madurez en A1", () => {
  const deck = [
    ...crearTarjetas("A1", 100),
    ...crearTarjetas("A2", 100),
    ...crearTarjetas("B1", 100),
    ...crearTarjetas("B2", 100)
  ];
  const progreso89 = progresoMaduroPorNivel(deck, ["A1"]);
  for (let indice = 0; indice < 11; indice += 1) {
    delete progreso89[claveTarjeta(92, indice)];
  }
  assert.deepEqual(calcularNivelesDesbloqueadosOxford(deck, progreso89), ["A1"]);

  const progreso90 = progresoMaduroPorNivel(deck, ["A1"]);
  for (let indice = 0; indice < 10; indice += 1) {
    delete progreso90[claveTarjeta(92, indice)];
  }
  assert.deepEqual(calcularNivelesDesbloqueadosOxford(deck, progreso90), ["A1", "A2"]);
});

test("cada nivel siguiente espera a que el nivel anterior alcance su propio umbral", () => {
  const deck = [
    ...crearTarjetas("A1", 10),
    ...crearTarjetas("A2", 10),
    ...crearTarjetas("B1", 10),
    ...crearTarjetas("B2", 10)
  ];
  const progreso = progresoMaduroPorNivel(deck, ["A1", "A2"]);
  delete progreso[claveTarjeta(92, 10)];
  delete progreso[claveTarjeta(92, 11)];

  assert.deepEqual(calcularNivelesDesbloqueadosOxford(deck, progreso), ["A1", "A2"]);

  progreso[claveTarjeta(92, 10)] = { madurez: "madura" };
  assert.deepEqual(calcularNivelesDesbloqueadosOxford(deck, progreso), ["A1", "A2", "B1"]);
  assert.deepEqual(obtenerProgresoDesbloqueoOxford(deck, progreso), {
    nivelesDesbloqueados: ["A1", "A2", "B1"],
    siguienteNivel: "B2",
    nivelRequerido: "B1",
    maduras: 0,
    total: 10,
    porcentaje: 0,
    umbral: 0.9
  });
});
