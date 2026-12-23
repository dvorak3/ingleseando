import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import test from "node:test";

const require = createRequire(import.meta.url);
globalThis.WebSocket = require("ws");

const {
  IRREGULAR_VERBS_TEST_ID,
  IRREGULAR_VERBS_CARD_COUNT,
  validarMazoVerbosIrregulares,
  cargarMazoVerbosIrregulares
} = await import("../js/servicios/mazo-verbos-irregulares.js");

const deck = {
  deckId: "English_Irregular_verbs",
  deckName: "English Irregular Verbs",
  schemaVersion: 1,
  cards: [{
    word: "fall",
    definition: "caer",
    translation: "Una manzana cayó.",
    audio: { word: ["audio/irregular-verbs/word_fall.mp3"] }
  }]
};

test("el mazo de verbos valida sus campos requeridos", () => {
  assert.equal(validarMazoVerbosIrregulares(deck), deck);
  assert.throws(() => validarMazoVerbosIrregulares({ ...deck, cards: [] }), /formato válido/);
  assert.throws(
    () => validarMazoVerbosIrregulares({ ...deck, cards: [{ word: "fall" }] }),
    /palabra y definición válidas/
  );
  assert.equal(IRREGULAR_VERBS_TEST_ID, 9300);
});

test("el objetivo diario usa el mismo número de tarjetas que el deck", async () => {
  const contenido = await readFile(new URL("../data/irregular-verbs.json", import.meta.url), "utf8");
  assert.equal(IRREGULAR_VERBS_CARD_COUNT, JSON.parse(contenido).cards.length);
});

test("el cargador obtiene el JSON del mazo y falla explícitamente ante un HTTP fallido", async () => {
  const respuesta = await cargarMazoVerbosIrregulares(async (url) => {
    assert.equal(url, "/data/irregular-verbs.json");
    return { ok: true, json: async () => deck };
  });
  assert.equal(respuesta.deckId, "English_Irregular_verbs");
  await assert.rejects(
    cargarMazoVerbosIrregulares(async () => ({ ok: false, status: 404 })),
    /English Irregular Verbs \(404\)/
  );
});
