import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calcularProgresoCalificarTarjetaAnki,
  calcularNuevoEstadoTarjeta,
  normalizarTiempoSeg,
  revisionesDeTarjeta
} from '../js/motor/srs.js';
import { calcularSiguienteEstadoFsrs } from '../js/infra/fsrs.js';

const HOY = '2026-12-02';

test('normalizarTiempoSeg rechaza valores ausentes y negativos', () => {
  assert.equal(normalizarTiempoSeg(null), null);
  assert.equal(normalizarTiempoSeg(undefined), null);
  assert.equal(normalizarTiempoSeg(-1), null);
});

test('normalizarTiempoSeg convierte y redondea a una décima', () => {
  assert.equal(normalizarTiempoSeg('1.26'), 1.3);
});

test('normalizarTiempoSeg limita los valores al tope de estadísticas', () => {
  assert.equal(normalizarTiempoSeg(75), 60);
});

test('revisionesDeTarjeta respeta revisiones almacenadas y como mínimo los fallos', () => {
  assert.equal(revisionesDeTarjeta({
    revisiones: 2,
    fallos: 4,
    aciertosSeguidos: 9,
    madurez: 'madura'
  }), 4);
});

test('revisionesDeTarjeta estima revisiones a partir de fallos y aciertos seguidos', () => {
  assert.equal(revisionesDeTarjeta({ fallos: 2, aciertosSeguidos: 3, madurez: 'joven' }), 5);
});

test('revisionesDeTarjeta asigna una revisión mínima a una tarjeta existente', () => {
  assert.equal(revisionesDeTarjeta({ fallos: 0, aciertosSeguidos: 0, madurez: 'madura' }), 1);
});

test('revisionesDeTarjeta no inventa revisiones para una tarjeta nueva', () => {
  assert.equal(revisionesDeTarjeta({ fallos: 0, aciertosSeguidos: 0, madurez: 'nueva' }), 0);
});

test('el scheduler recibe la retención configurada sin ajustes por fecha de examen', () => {
  const tarjeta = {
    madurez: 'madura',
    fallos: 0,
    aciertosSeguidos: 4,
    intervaloDias: 10,
    estabilidad: 10,
    dificultad: 5,
    proximaRevision: HOY
  };
  let retencionRecibida;
  calcularNuevoEstadoTarjeta(
    tarjeta,
    'medium',
    HOY,
    { requestRetention: 0.94 },
    (_tarjeta, _ahora, _nivel, retencion) => {
      retencionRecibida = retencion;
      return {
        stability: 10,
        difficulty: 5,
        scheduled_days: 3,
        reps: 6,
        lapses: 0,
        learning_steps: 0,
        state: 'Review',
        dueAt: '2026-12-05T12:00:00.000Z'
      };
    }
  );
  assert.equal(retencionRecibida, 0.94);
});

test('FSRS evoluciona estabilidad y dificultad al recordar y al olvidar', () => {
  const tarjeta = {
    testId: 7,
    preguntaIdx: 0,
    madurez: 'madura',
    fallos: 0,
    aciertosSeguidos: 4,
    intervaloDias: 10,
    estabilidad: 10,
    dificultad: 5,
    stability: 10,
    difficulty: 5,
    elapsed_days: 10,
    scheduled_days: 10,
    reps: 5,
    lapses: 0,
    learning_steps: 0,
    state: 'Review',
    last_review: '2026-11-22',
    proximaRevision: HOY,
    revisiones: 5
  };
  const progreso = { _tarjetas: { '007_01': tarjeta } };
  const acierto = calcularNuevoEstadoTarjeta(tarjeta, 'medium', HOY, null, calcularSiguienteEstadoFsrs);
  const fallo = calcularNuevoEstadoTarjeta(tarjeta, 'again', HOY, null, calcularSiguienteEstadoFsrs);

  assert.ok(acierto.stability > tarjeta.stability);
  assert.notEqual(acierto.difficulty, tarjeta.difficulty);
  assert.equal(acierto.elapsed_days, 0);
  assert.equal(acierto.last_review, HOY);
  assert.equal(fallo.state, 'Relearning');
  assert.equal(fallo.lapses, 1);
  assert.equal(fallo.fallos, 1);
  assert.ok(fallo.stability > 0);
  const recuperacion = calcularNuevoEstadoTarjeta(fallo, 'medium', HOY, null, calcularSiguienteEstadoFsrs);
  assert.ok(Number.isFinite(recuperacion.intervaloDias));
  assert.deepEqual(progreso._tarjetas['007_01'], tarjeta);
});

test('las tarjetas nuevas comienzan FSRS en New y una respuesta Again las pone en Learning', () => {
  const ahora = new Date(`${HOY}T12:00:00.000Z`);
  const nueva = {
    madurez: 'nueva',
    fallos: 0,
    aciertosSeguidos: 0,
    intervaloDias: 0,
    proximaRevision: HOY
  };
  const resultado = calcularNuevoEstadoTarjeta(
    nueva,
    'again',
    HOY,
    { ahora },
    calcularSiguienteEstadoFsrs
  );

  assert.equal(resultado.state, 'Learning');
  assert.equal(resultado.reps, 1);
  assert.equal(resultado.intervaloDias, 0);
  assert.equal(Date.parse(resultado.proximaRevision), ahora.getTime() + 60_000);
  assert.ok(resultado.stability > 0);
  assert.ok(resultado.difficulty >= 1 && resultado.difficulty <= 10);
});

test('conserva el intervalo natural FSRS aunque exceda el tiempo hasta el examen', () => {
  const tarjeta = {
    madurez: 'madura',
    fallos: 0,
    aciertosSeguidos: 4,
    intervaloDias: 10,
    estabilidad: 10,
    dificultad: 5,
    proximaRevision: HOY,
    ultimaRevision: '2026-11-22',
    revisiones: 5
  };

  const resultado = calcularNuevoEstadoTarjeta(
    tarjeta,
    'medium',
    HOY,
    null,
    () => ({
      stability: 12,
      difficulty: 5,
      scheduled_days: 14,
      reps: 6,
      lapses: 0,
      learning_steps: 0,
      state: 'Review',
      dueAt: '2026-12-16T12:00:00.000Z'
    })
  );
  assert.equal(resultado.intervaloDias, 14);
  assert.equal(resultado.scheduled_days, 14);
  assert.equal(resultado.proximaRevision, '2026-12-16');
});

test('las fechas naturales de FSRS no se redistribuyen según los días fáciles', () => {
  const tarjeta = {
    madurez: 'madura',
    fallos: 0,
    aciertosSeguidos: 4,
    intervaloDias: 5,
    estabilidad: 8.5,
    dificultad: 6.2,
    proximaRevision: HOY,
    ultimaRevision: '2026-11-27',
    revisiones: 4
  };
  const contexto = {
    ahora: new Date(`${HOY}T12:00:00.000Z`),
    requestRetention: 0.9
  };
  const resultado = calcularNuevoEstadoTarjeta(
    tarjeta, 'medium', HOY, contexto, calcularSiguienteEstadoFsrs
  );
  assert.equal(resultado.scheduled_days, resultado.intervaloDias);
  assert.equal(resultado.proximaRevision, `2026-12-${String(2 + resultado.intervaloDias).padStart(2, '0')}`);
  assert.equal(resultado.stability > tarjeta.stability, true);

  const aprendizaje = calcularNuevoEstadoTarjeta(
    { madurez: 'nueva', fallos: 0, aciertosSeguidos: 0, intervaloDias: 0, proximaRevision: HOY },
    'medium',
    HOY,
    contexto,
    calcularSiguienteEstadoFsrs
  );
  assert.equal(aprendizaje.state, 'Learning');
  assert.equal(aprendizaje.intervaloDias, 0);
});

test('previsualizar y calificar con la misma retención producen los mismos valores FSRS y de intervalo', () => {
  const tarjeta = {
    madurez: 'madura',
    fallos: 1,
    aciertosSeguidos: 3,
    intervaloDias: 8,
    estabilidad: 10,
    dificultad: 5,
    proximaRevision: HOY,
    ultimaRevision: '2026-11-24',
    revisiones: 5
  };
  const progreso = { _tarjetas: { '007_01': tarjeta } };
  const config = { requestRetention: 0.9 };
  const preview = calcularNuevoEstadoTarjeta(tarjeta, 'medium', HOY, {
    requestRetention: 0.9
  }, calcularSiguienteEstadoFsrs);
  const calificada = calcularProgresoCalificarTarjetaAnki(
    progreso,
    '007_01',
    'medium',
    null,
    true,
    HOY,
    config,
    calcularSiguienteEstadoFsrs,
    new Date(`${HOY}T12:00:00.000Z`)
  )._tarjetas['007_01'];

  assert.equal(preview.intervaloDias, calificada.intervaloDias);
  assert.equal(preview.stability, calificada.stability);
  assert.equal(preview.difficulty, calificada.difficulty);
});
