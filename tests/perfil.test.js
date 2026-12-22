import assert from 'node:assert/strict';
import test from 'node:test';
import { calcularResumenPerfil } from '../js/servicios/perfil.js';
import { diasCalendarioMes } from '../js/ui/dashboard/perfil.js';

test('el resumen no inventa métricas cuando aún no hay actividad', () => {
  assert.deepEqual(calcularResumenPerfil({ _meta: { ankiInicializado: true } }, '2026-12-16'), {
    testsHechos: null,
    aprobadosPorcentaje: null,
    mediaFallos: null,
    rachaDias: null
  });
});

test('calcula los últimos resultados de los 90 tests y la racha desde actividad real', () => {
  const progreso = {
    test_001: { intentos: 2, fallos: 3, ultimo: '16/12/2026' },
    test_002: { intentos: 1, fallos: 6, historial: [{ fecha: '16/12/2026', fallos: 6 }] },
    test_003: { intentos: 1, historial: [{ fecha: '16/12/2026', fallos: 1 }] },
    test_091: { intentos: 1, fallos: 0, ultimo: '16/12/2026' }
  };

  assert.deepEqual(calcularResumenPerfil(progreso, '2026-12-16'), {
    testsHechos: 3,
    aprobadosPorcentaje: 67,
    mediaFallos: 10 / 3,
    rachaDias: 1
  });
});

test('omite las métricas de resultados incompletos sin perder el total de tests hechos', () => {
  assert.deepEqual(calcularResumenPerfil({
    test_001: { intentos: 1, ultimo: '16/12/2026' },
    _meta: { diasRepasoInteligente: [] }
  }, '2026-12-16'), {
    testsHechos: 1,
    aprobadosPorcentaje: null,
    mediaFallos: null,
    rachaDias: 1
  });
});

test('el calendario empieza en lunes y representa febrero bisiesto', () => {
  const celdas = diasCalendarioMes(2024, 1);
  assert.deepEqual(celdas.slice(0, 3), [null, null, null]);
  assert.equal(celdas.at(-1), 29);
});

test('el calendario alinea los meses que empiezan en domingo', () => {
  const celdas = diasCalendarioMes(2026, 1);
  assert.deepEqual(celdas.slice(0, 6), [null, null, null, null, null, null]);
  assert.equal(celdas[6], 1);
});
