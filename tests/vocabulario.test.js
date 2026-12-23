import assert from "node:assert/strict";
import test from "node:test";
import {
  coincideRespuestaVocabulario,
  respuestasDesdeDefinicion
} from "../js/datos/vocabulario.js";

test("compara con los significados de la definición e ignora mayúsculas, acentos y puntuación", () => {
  assert.equal(coincideRespuestaVocabulario(
    "ENFADADO!",
    "1. (adj.) Enojado, enfadado."
  ), true);
});

test("rechaza respuestas distintas y entradas vacías", () => {
  const definicion = "1. (sus.) Banco (institución financiera).";
  assert.equal(coincideRespuestaVocabulario("financiera", definicion), false);
  assert.equal(coincideRespuestaVocabulario("   ", definicion), false);
});

test("extrae sinónimos de todos los sentidos sin incluir notas aclaratorias", () => {
  const definicion = "1. (adj.) Enojado, enfadado.\n2. (sus.) Banco (institución financiera).";
  assert.deepEqual(respuestasDesdeDefinicion(definicion), [
    "Enojado",
    "enfadado",
    "Banco"
  ]);
  assert.equal(coincideRespuestaVocabulario("banco", definicion), true);
});

test("compara la respuesta con las formas de pasado y participio del deck de verbos", () => {
  const formasIrregulares = "fell (pasado) / fallen (participio)";
  assert.equal(coincideRespuestaVocabulario("FALLEN", formasIrregulares), true);
  assert.equal(coincideRespuestaVocabulario("fell", formasIrregulares), true);
  assert.equal(coincideRespuestaVocabulario("caer", formasIrregulares), false);
});
