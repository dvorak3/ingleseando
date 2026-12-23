import assert from "node:assert/strict";
import test from "node:test";

import { calcularObjetivoDiario } from "../js/ui/dashboard/paneles.js";

test("calcula el objetivo de hoy solo con decks de inglés activos", () => {
  const progreso = calcularObjetivoDiario({
    oxford1: { testId: 92, ultimaRevision: "2026-12-23" },
    oxford2: { testId: 92, ultimaRevision: "2026-12-22" },
    verbs1: { testId: 9300, ultimaRevision: "2026-12-23" },
    oldDgt: { testId: 12, ultimaRevision: "2026-12-23" }
  }, [
    { colaHoy: [{ clave: "oxford-pending" }, { clave: "verb-pending" }] },
    { colaHoy: [{ clave: "verb-pending-2" }] }
  ], "2026-12-23", [92, 9300]);

  assert.deepEqual(progreso, {
    completadas: 2,
    objetivo: 5,
    pendientes: 3,
    porcentaje: 40
  });
});

test("un día sin tarjetas pendientes muestra progreso en cero", () => {
  assert.deepEqual(calcularObjetivoDiario({}, [
    { colaHoy: [] },
    { colaHoy: [] }
  ], "2026-12-23", [92, 9300]), {
    completadas: 0,
    objetivo: 0,
    pendientes: 0,
    porcentaje: 0
  });
});
