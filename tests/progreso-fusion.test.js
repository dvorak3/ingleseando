/**
 * Pruebas de integración de la fusión del progreso antes de guardarlo localmente.
 * @module
 */

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
globalThis.WebSocket = require("ws");

/**
 * Crea un almacén local en memoria para aislar las pruebas.
 * @param {Object<string, string>} datos Valores iniciales indexados por clave.
 * @returns {Object} Implementación mínima de localStorage.
 */
function crearAlmacen(datos) {
  const valores = new Map(Object.entries(datos));
  return {
    getItem(clave) {
      return valores.has(clave) ? valores.get(clave) : null;
    },
    setItem(clave, valor) {
      valores.set(clave, String(valor));
    },
    removeItem(clave) {
      valores.delete(clave);
    }
  };
}

test("la sincronización conserva notas y resultados locales más recientes", async () => {
  const { STORAGE_KEY, STORAGE_SYNC_KEY } = await import("../js/infra/almacen-local.js");
  const storage = crearAlmacen({
    [STORAGE_KEY]: JSON.stringify({
      test_017: { intentos: 2, aciertos: 25, fallos: 5, total: 30 },
      _tarjetas: {
        "001_01": { testId: 1, preguntaIdx: 0, nota: "local", notaActualizadaEn: 50 }
      }
    }),
    [STORAGE_SYNC_KEY]: "2026-12-02T12:00:00.000Z"
  });
  globalThis.localStorage = storage;

  const { supabaseClient } = await import("../js/infra/supabase.js");
  supabaseClient.auth.getSession = async () => ({
    data: { session: { access_token: "test-token", user: { id: "usuario-test" } } },
    error: null
  });
  const filaRemota = {
    updated_at: "2026-12-02T13:00:00.000Z",
    datos: {
      test_017: { intentos: 1, aciertos: 20, fallos: 10, total: 30 },
      _tarjetas: {
        "001_01": { testId: 1, preguntaIdx: 0, nota: "nube", notaActualizadaEn: 40 }
      }
    }
  };
  const subidas = [];
  supabaseClient.from = () => {
    let columnas;
    return {
      select(seleccion) {
        columnas = seleccion;
        return this;
      },
      eq() {
        return this;
      },
      async maybeSingle() {
        return {
          data: columnas === "updated_at"
            ? { updated_at: filaRemota.updated_at }
            : filaRemota,
          error: null
        };
      },
      async upsert(datos) {
        subidas.push(datos);
        return { error: null };
      }
    };
  };

  await import("../js/servicios/progreso.js");
  const { sincronizarDesdeNube } = await import("../js/servicios/parches.js");
  const { esperarGuardadoProgreso } = await import("../js/infra/almacen-local.js");
  await sincronizarDesdeNube();
  assert.equal(await esperarGuardadoProgreso(), true);

  const guardado = JSON.parse(storage.getItem(STORAGE_KEY));
  assert.equal(guardado._tarjetas["001_01"].nota, "local");
  assert.equal(guardado.test_017.intentos, 2);
  assert.equal(guardado.test_017.aciertos, 25);
  assert.equal(subidas.length, 1);
  assert.equal(subidas[0].datos.test_017.intentos, 2);
  assert.equal(subidas[0].datos._tarjetas["001_01"].nota, "local");
  assert.ok(Date.parse(subidas[0].updated_at) > Date.parse(filaRemota.updated_at));
  assert.equal(storage.getItem(STORAGE_SYNC_KEY), subidas[0].updated_at);
});
