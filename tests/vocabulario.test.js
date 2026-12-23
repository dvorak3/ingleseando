import assert from "node:assert/strict";
import test from "node:test";
import { coincideRespuestaVocabulario } from "../js/datos/vocabulario.js";

test("compara traducciones ignorando mayúsculas, acentos y puntuación", () => {
  assert.equal(coincideRespuestaVocabulario(
    "¿POR QUE estas tan enojado!",
    "¿Por qué estás tan enojado?"
  ), true);
});

test("rechaza respuestas distintas y entradas vacías", () => {
  assert.equal(coincideRespuestaVocabulario("enfadado", "enojado"), false);
  assert.equal(coincideRespuestaVocabulario("   ", "enojado"), false);
});
