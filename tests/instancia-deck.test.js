import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  coincideRespuestaDeck,
  crearInstanciaDeck,
  evaluarTraduccionDeck,
  validarDeckPlantillas
} from "../js/datos/instancia-deck.js";

const deck = validarDeckPlantillas(JSON.parse(
  await readFile(new URL("../deck_survival_motores.json", import.meta.url), "utf8")
));

function tarjetaPorRegla(ruleId) {
  return deck.cards.find((tarjeta) => tarjeta.rule_id === ruleId);
}

function usarAleatoriedad(...valores) {
  let actual = 0;
  return () => valores[actual++];
}

test("una instancia conserva una frase y una respuesta generadas con los mismos valores", () => {
  const tarjeta = tarjetaPorRegla("pc_aff_3rd");
  const instancia = crearInstanciaDeck(tarjeta, deck, usarAleatoriedad(0.5, 0.11, 0.9));

  assert.equal(instancia.deckId, "survival_motores_a1_a2");
  assert.equal(instancia.last_instance.prompt, "Look! My sister ______ (eat) pizza at the moment.");
  assert.equal(instancia.last_instance.answer_template, "is eating");
  assert.deepEqual(tarjeta.last_instance, undefined);
});

test("la comparación acepta alternativas e ignora mayúsculas y espacios repetidos", () => {
  const instancia = crearInstanciaDeck(
    tarjetaPorRegla("ps_neg_3rd"),
    deck,
    usarAleatoriedad(0.01, 0.01, 0.01)
  ).last_instance;

  assert.equal(coincideRespuestaDeck([" DOES   NOT   PLAY "], instancia), true);
  assert.equal(coincideRespuestaDeck(["doesn't play"], instancia), true);
  assert.equal(coincideRespuestaDeck(["doesn't plays"], instancia), false);
});

test("las reglas con barra exigen un campo por segmento de respuesta", () => {
  const instancia = crearInstanciaDeck(
    tarjetaPorRegla("contrast_ps_vs_pc"),
    deck,
    usarAleatoriedad(0.01, 0.01)
  ).last_instance;

  assert.equal(instancia.answer_template, "plays / isn't playing");
  assert.equal(coincideRespuestaDeck(["PLAYS", " ISN'T   PLAYING "], instancia), true);
  assert.equal(coincideRespuestaDeck(["plays / isn't playing"], instancia), false);
});

test("una respuesta segmentada puede mostrarse en un solo hueco", () => {
  const regla = {
    rule_id: "test",
    template: "Complete ______.",
    answer_template: "plays / isn't playing",
    source_pools: {}
  };
  const deckPrueba = { ...deck, cards: [regla] };

  assert.equal(validarDeckPlantillas(deckPrueba), deckPrueba);
});

test("las traducciones aceptan una errata aislada y devuelven su palabra y posición", () => {
  const evaluacion = evaluarTraduccionDeck(
    ["He can plau football very well"],
    {
      answer_template: "He can play football very well.",
      accepted_alternatives: []
    }
  );

  assert.deepEqual(evaluacion, {
    correcta: true,
    tipo: "errata",
    diferencias: [{
      segmento: 1,
      palabra: 3,
      escrita: "plau",
      esperada: "play",
      tipo: "errata"
    }]
  });
});

test("las traducciones no aceptan frases con varios errores e indican cada palabra", () => {
  const evaluacion = evaluarTraduccionDeck(
    ["She can run fast"],
    {
      answer_template: "He can play football very well.",
      accepted_alternatives: []
    }
  );

  assert.equal(evaluacion.correcta, false);
  assert.equal(evaluacion.tipo, "incorrecta");
  assert.deepEqual(
    evaluacion.diferencias.map(({ palabra, escrita, esperada, tipo }) => (
      { palabra, escrita, esperada, tipo }
    )),
    [
      { palabra: 1, escrita: "she", esperada: "he", tipo: "errata" },
      { palabra: 3, escrita: "run", esperada: "play", tipo: "errata" },
      { palabra: 4, escrita: "fast", esperada: "football", tipo: "errata" },
      { palabra: 5, escrita: null, esperada: "very", tipo: "ausente" },
      { palabra: 6, escrita: null, esperada: "well", tipo: "ausente" }
    ]
  );
});

test("las plantillas normalizan espacios cuando el verbo no tiene objeto", () => {
  const instancia = crearInstanciaDeck(
    tarjetaPorRegla("can_aff"),
    deck,
    usarAleatoriedad(0.01, 0.51)
  );

  assert.equal(instancia.last_instance.prompt, "He can ______ (sleep) very well.");
  assert.doesNotMatch(instancia.last_instance.prompt, /\s{2,}/);
});

test("el validador rechaza una regla con huecos que no corresponden a su respuesta", () => {
  const regla = tarjetaPorRegla("contrast_ps_vs_pc");
  const deckInvalido = {
    ...deck,
    cards: [{ ...regla, template: "They ______ ______ ______." }]
  };

  assert.throws(() => validarDeckPlantillas(deckInvalido), /un hueco por cada segmento/);
});
