import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
globalThis.WebSocket = require("ws");
const USER_ID = "usuario-test";
const {
  crearAlmacenLocal,
  STORAGE_KEY,
  STORAGE_OWNER_KEY,
  STORAGE_PENDING_KEY,
  STORAGE_SYNC_KEY
} = await import("../js/infra/almacen-local.js");

function crearAlmacenMemoria(datos = {}) {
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

function crearReloj(inicial = Date.parse("2026-12-02T12:00:00.000Z")) {
  return { getNow: () => inicial };
}

function crearEventos() {
  const listeners = new Map();
  return {
    visibilityState: "visible",
    addEventListener(tipo, listener) {
      listeners.set(tipo, listener);
    },
    emitir(tipo) {
      const listener = listeners.get(tipo);
      if (listener) listener();
    }
  };
}

function crearCliente({
  fila = null,
  userId = USER_ID,
  sesion = { access_token: "token-test", user: { id: USER_ID } },
  erroresSubida = [],
  alFallarSubida = () => {},
  antesDeSubir = async () => {}
} = {}) {
  const consultas = [];
  const subidas = [];
  let iniciosAnonimos = 0;
  const cliente = {
    auth: {
      async getSession() {
        return { data: { session: sesion }, error: null };
      },
      async signInAnonymously() {
        iniciosAnonimos += 1;
        sesion = { access_token: "token-test", user: { id: userId } };
        return { data: { session: sesion }, error: null };
      }
    },
    from(tabla) {
      let seleccion = "";
      return {
        select(columnas) {
          seleccion = columnas;
          return this;
        },
        eq(columna, valor) {
          assert.equal(tabla, "progreso");
          assert.equal(columna, "user_id");
          assert.equal(valor, userId);
          return this;
        },
        async maybeSingle() {
          consultas.push(seleccion);
          if (seleccion === "updated_at") {
            return { data: fila ? { updated_at: fila.updated_at } : null, error: null };
          }
          return { data: fila, error: null };
        },
        async upsert(datos) {
          subidas.push(datos);
          await antesDeSubir(datos, subidas.length);
          const error = erroresSubida.shift();
          if (error) {
            alFallarSubida(error, datos, (nuevaFila) => {
              fila = nuevaFila;
            });
            return { error };
          }
          fila = datos;
          return { error: null };
        }
      };
    }
  };
  return {
    cliente,
    consultas,
    subidas,
    obtenerIniciosAnonimos: () => iniciosAnonimos,
    obtenerFila: () => fila,
    reemplazarFila: (nuevaFila) => {
      fila = nuevaFila;
    }
  };
}

function crearPrueba({
  datosLocales = {},
  filaNube = null,
  sesionInicial,
  userId = USER_ID,
  erroresSubida = [],
  alFallarSubida,
  antesDeSubir,
  getFusionarProgreso
} = {}) {
  const almacen = crearAlmacenMemoria(datosLocales);
  const reloj = crearReloj();
  const nube = crearCliente({
    fila: filaNube,
    userId,
    sesion: sesionInicial === undefined
      ? { access_token: "token-test", user: { id: userId } }
      : sesionInicial,
    erroresSubida,
    alFallarSubida,
    antesDeSubir
  });
  const ventana = crearEventos();
  const solicitudesKeepalive = [];
  const errores = [];
  const temporizadores = new Map();
  let siguienteTemporizador = 0;
  const api = crearAlmacenLocal({
    getSupabaseClient: () => nube.cliente,
    getLocalStorage: () => almacen,
    getFetch: () => async (url, opciones) => {
      solicitudesKeepalive.push({ url, opciones });
      return { ok: true, status: 204 };
    },
    getSetTimeout: () => (callback) => {
      siguienteTemporizador += 1;
      temporizadores.set(siguienteTemporizador, callback);
      return siguienteTemporizador;
    },
    getClearTimeout: () => (id) => temporizadores.delete(id),
    getNow: reloj.getNow,
    getWindow: () => ventana,
    getFusionarProgreso,
    logError: (...args) => errores.push(args)
  });
  return {
    almacen,
    reloj,
    nube,
    ventana,
    api,
    solicitudesKeepalive,
    errores,
    temporizadores,
    async ejecutarSincronizacionProgramada() {
      const entrada = temporizadores.entries().next().value;
      if (!entrada) return false;
      const [id, callback] = entrada;
      temporizadores.delete(id);
      callback();
      return await api.esperarGuardadoProgreso();
    }
  };
}

async function asentarPromesas() {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
}

function datosLocales(progreso, marca = "2026-12-02T12:00:00.000Z") {
  return {
    [STORAGE_KEY]: JSON.stringify(progreso),
    [STORAGE_SYNC_KEY]: marca
  };
}

test("guardarProgreso conserva localmente y programa una sincronización agrupada", async () => {
  const prueba = crearPrueba({
    datosLocales: datosLocales({ valor: 0 }),
    filaNube: { updated_at: "2026-12-02T12:00:00.000Z", datos: {} }
  });
  assert.equal(await prueba.api.guardarProgreso({ valor: 1 }), true);
  assert.equal(await prueba.api.guardarProgreso({ valor: 2 }), true);
  assert.deepEqual(JSON.parse(prueba.almacen.getItem(STORAGE_KEY)), { valor: 2 });
  assert.equal(prueba.temporizadores.size, 1);
  assert.deepEqual(prueba.nube.consultas, []);
  assert.equal(prueba.nube.subidas.length, 0);

  assert.equal(await prueba.ejecutarSincronizacionProgramada(), true);
  assert.equal(prueba.nube.subidas.length, 1);
  assert.deepEqual(prueba.nube.subidas[0].datos, { valor: 2 });
});

test("esperarGuardadoProgreso sincroniza los cambios locales pendientes", async () => {
  const prueba = crearPrueba({
    datosLocales: datosLocales({}),
    filaNube: { updated_at: "2026-12-02T12:00:00.000Z", datos: {} }
  });
  await prueba.api.guardarProgreso({ valor: "pendiente" });

  assert.equal(await prueba.api.esperarGuardadoProgreso(), true);
  assert.equal(prueba.nube.subidas.length, 1);
  assert.equal(prueba.nube.subidas[0].user_id, USER_ID);
});

test("una marca local pendiente se reintenta tras recrear el almacenamiento", async () => {
  const prueba = crearPrueba({
    datosLocales: {
      ...datosLocales({ valor: "guardado local" }),
      [STORAGE_PENDING_KEY]: "true"
    },
    filaNube: { updated_at: "2026-12-02T12:00:00.000Z", datos: {} }
  });

  assert.equal(await prueba.api.esperarGuardadoProgreso(), true);
  assert.deepEqual(prueba.nube.subidas[0].datos, { valor: "guardado local" });
  assert.equal(prueba.almacen.getItem(STORAGE_PENDING_KEY), null);
});

test("sincronizarDesdeNube no sube cambios locales pendientes", async () => {
  const prueba = crearPrueba({
    datosLocales: {
      ...datosLocales({ valor: "local" }),
      [STORAGE_PENDING_KEY]: "true"
    },
    filaNube: { updated_at: "2026-12-02T12:00:00.000Z", datos: {} }
  });

  await prueba.api.sincronizarDesdeNube();

  assert.equal(prueba.nube.subidas.length, 0);
  assert.equal(prueba.almacen.getItem(STORAGE_PENDING_KEY), "true");
});

test("un guardado durante la sincronización activa se incluye antes de terminar", async () => {
  let liberarPrimeraSubida;
  const primeraSubidaBloqueada = new Promise((resolve) => {
    liberarPrimeraSubida = resolve;
  });
  const prueba = crearPrueba({
    datosLocales: datosLocales({}),
    filaNube: { updated_at: "2026-12-02T12:00:00.000Z", datos: {} },
    antesDeSubir: async (_datos, numero) => {
      if (numero === 1) await primeraSubidaBloqueada;
    }
  });
  await prueba.api.guardarProgreso({ valor: 1 });
  const primeraSincronizacion = prueba.api.esperarGuardadoProgreso();
  await asentarPromesas();
  assert.equal(prueba.nube.subidas.length, 1);
  await prueba.api.guardarProgreso({ valor: 2 });

  liberarPrimeraSubida();
  assert.equal(await primeraSincronizacion, true);
  assert.equal(prueba.nube.subidas.length, 2);
  assert.deepEqual(prueba.nube.subidas[1].datos, { valor: 2 });
});

test("pagehide sincroniza los cambios locales pendientes con keepalive", async () => {
  const prueba = crearPrueba({
    datosLocales: datosLocales({}),
    filaNube: { updated_at: "2026-12-02T12:00:00.000Z", datos: {} }
  });
  await prueba.api.guardarProgreso({ valor: "local" });
  prueba.ventana.emitir("pagehide");
  assert.equal(await prueba.api.esperarGuardadoProgreso(), true);

  assert.equal(prueba.solicitudesKeepalive.length, 1);
  assert.equal(prueba.solicitudesKeepalive[0].opciones.keepalive, true);
  const cuerpo = JSON.parse(prueba.solicitudesKeepalive[0].opciones.body);
  assert.equal(cuerpo.user_id, USER_ID);
  assert.equal(cuerpo.datos.valor, "local");
  assert.match(prueba.solicitudesKeepalive[0].url, /on_conflict=user_id$/);
});

test("sin progreso local descarga y guarda el documento remoto", async () => {
  const fila = {
    updated_at: "2026-12-02T11:00:00.000Z",
    datos: { valor: "nube" }
  };
  const prueba = crearPrueba({ filaNube: fila });
  assert.deepEqual(prueba.api.obtenerProgreso(), {});
  assert.deepEqual(prueba.nube.consultas, []);
  await prueba.api.sincronizarDesdeNube();
  assert.deepEqual(prueba.nube.consultas, ["datos, updated_at"]);
  assert.deepEqual(JSON.parse(prueba.almacen.getItem(STORAGE_KEY)), fila.datos);
  assert.equal(prueba.almacen.getItem(STORAGE_SYNC_KEY), fila.updated_at);
  assert.equal(prueba.almacen.getItem(STORAGE_OWNER_KEY), USER_ID);
});

test("un progreso local sin fila remota se sube a la cuenta actual", async () => {
  const prueba = crearPrueba({
    datosLocales: datosLocales({ valor: "histórico local" })
  });

  await prueba.api.sincronizarDesdeNube();

  assert.equal(prueba.nube.subidas.length, 1);
  assert.equal(prueba.nube.subidas[0].user_id, USER_ID);
  assert.deepEqual(prueba.nube.subidas[0].datos, { valor: "histórico local" });
});

test("al cambiar de cuenta descarta el caché previo y descarga el progreso propio", async () => {
  const filaCuentaActual = {
    updated_at: "2026-12-02T13:00:00.000Z",
    datos: { valor: "progreso de la cuenta actual" }
  };
  const prueba = crearPrueba({
    datosLocales: {
      ...datosLocales({ valor: "progreso de otra cuenta" }),
      [STORAGE_OWNER_KEY]: "cuenta-anterior",
      [STORAGE_PENDING_KEY]: "true"
    },
    filaNube: filaCuentaActual,
    userId: "cuenta-actual"
  });

  await prueba.api.sincronizarDesdeNube();

  assert.deepEqual(JSON.parse(prueba.almacen.getItem(STORAGE_KEY)), filaCuentaActual.datos);
  assert.equal(prueba.almacen.getItem(STORAGE_OWNER_KEY), "cuenta-actual");
  assert.equal(prueba.almacen.getItem(STORAGE_PENDING_KEY), null);
  assert.equal(prueba.nube.subidas.length, 0);
});

test("sin sesión crea una identidad anónima y usa su UID para leer el progreso", async () => {
  const prueba = crearPrueba({ sesionInicial: null });

  await prueba.api.sincronizarDesdeNube();

  assert.equal(prueba.nube.obtenerIniciosAnonimos(), 1);
  assert.deepEqual(prueba.nube.consultas, ["datos, updated_at"]);
});

test("una marca remota más reciente descarga y fusiona las notas", async () => {
  const local = {
    _tarjetas: {
      "001_01": { testId: 1, preguntaIdx: 0, nota: "local", notaActualizadaEn: 30 }
    },
    marcaLocal: true
  };
  const fila = {
    updated_at: "2026-12-02T13:00:00.000Z",
    datos: {
      _tarjetas: {
        "001_01": { testId: 1, preguntaIdx: 0, nota: "nube", notaActualizadaEn: 20 }
      },
      marcaNube: true
    }
  };
  let fusiones = 0;
  const prueba = crearPrueba({
    datosLocales: datosLocales(local, "2026-12-02T12:00:00.000Z"),
    filaNube: fila,
    getFusionarProgreso: () => (progresoLocal, progresoNube) => {
      fusiones += 1;
      return {
        ...progresoNube,
        _tarjetas: { ...progresoNube._tarjetas, ...progresoLocal._tarjetas }
      };
    }
  });

  await prueba.api.sincronizarDesdeNube();

  assert.deepEqual(prueba.nube.consultas, ["updated_at", "datos, updated_at"]);
  assert.equal(
    JSON.parse(prueba.almacen.getItem(STORAGE_KEY))._tarjetas["001_01"].nota,
    "local"
  );
  assert.equal(fusiones, 1);
  assert.equal(prueba.almacen.getItem(STORAGE_SYNC_KEY), fila.updated_at);
});

test("una marca remota igual o más antigua evita descargar el documento completo", async () => {
  for (const marca of ["2026-12-02T12:00:00.000Z", "2026-12-02T11:00:00.000Z"]) {
    const prueba = crearPrueba({
      datosLocales: datosLocales({ valor: "local" }),
      filaNube: { updated_at: marca, datos: { valor: "nube" } }
    });
    await prueba.api.sincronizarDesdeNube();
    assert.deepEqual(prueba.nube.consultas, ["updated_at"]);
    assert.deepEqual(JSON.parse(prueba.almacen.getItem(STORAGE_KEY)), { valor: "local" });
  }
});

test("sin función de fusión conserva lo local y no descarga ni pisa el documento", async () => {
  const local = { valor: "local" };
  const prueba = crearPrueba({
    datosLocales: datosLocales(local, "2026-12-02T12:00:00.000Z"),
    filaNube: {
      updated_at: "2026-12-02T13:00:00.000Z",
      datos: { valor: "nube" }
    }
  });

  await prueba.api.sincronizarDesdeNube();

  assert.deepEqual(prueba.nube.consultas, ["updated_at"]);
  assert.deepEqual(JSON.parse(prueba.almacen.getItem(STORAGE_KEY)), local);
});

test("un fallo de red conserva el progreso local y marca la sincronización fallida", async () => {
  const prueba = crearPrueba({
    datosLocales: datosLocales({ valor: 0 }),
    filaNube: { updated_at: "2026-12-02T12:00:00.000Z", datos: {} },
    erroresSubida: [new Error("sin red")]
  });
  await prueba.api.guardarProgreso({ valor: "pendiente" });

  assert.equal(await prueba.api.esperarGuardadoProgreso(), false);
  assert.equal(prueba.api.ultimaSincronizacionOk, false);
  assert.deepEqual(JSON.parse(prueba.almacen.getItem(STORAGE_KEY)), { valor: "pendiente" });
  assert.equal(prueba.almacen.getItem(STORAGE_PENDING_KEY), "true");
});

test("al recuperar la conexión reintenta el progreso pendiente", async () => {
  const prueba = crearPrueba({
    datosLocales: datosLocales({}),
    filaNube: { updated_at: "2026-12-02T12:00:00.000Z", datos: {} },
    erroresSubida: [new Error("sin red")]
  });
  await prueba.api.guardarProgreso({ valor: "pendiente" });
  assert.equal(await prueba.api.esperarGuardadoProgreso(), false);
  assert.equal(prueba.almacen.getItem(STORAGE_PENDING_KEY), "true");

  prueba.ventana.emitir("online");

  assert.equal(await prueba.ejecutarSincronizacionProgramada(), true);
  assert.equal(prueba.nube.subidas.length, 2);
  assert.equal(prueba.almacen.getItem(STORAGE_PENDING_KEY), null);
});

test("un cambio concurrente al fallar la subida se fusiona y reintenta una vez", async () => {
  const nuevaFila = {
    updated_at: "2026-12-02T12:01:00.000Z",
    datos: { valorNube: "más reciente" }
  };
  const prueba = crearPrueba({
    datosLocales: datosLocales({ valorLocal: "conservar" }),
    filaNube: {
      updated_at: "2026-12-02T12:00:00.000Z",
      datos: {}
    },
    erroresSubida: [new Error("conflicto")],
    alFallarSubida: (_error, _datos, reemplazarFila) => reemplazarFila(nuevaFila),
    getFusionarProgreso: () => (local, nube) => ({ ...nube, ...local })
  });
  await prueba.api.guardarProgreso({ valorLocal: "conservar" });

  assert.equal(await prueba.api.esperarGuardadoProgreso(), true);
  assert.equal(prueba.nube.subidas.length, 2);
  assert.deepEqual(prueba.nube.subidas[1].datos, {
    valorNube: "más reciente",
    valorLocal: "conservar"
  });
  assert.ok(Date.parse(prueba.nube.subidas[1].updated_at) > Date.parse(nuevaFila.updated_at));
});
