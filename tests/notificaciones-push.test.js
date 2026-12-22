import assert from 'node:assert/strict';
import test from 'node:test';
import { debeEnviarAvisoRacha, obtenerHoraLocal } from '../workers/push/rules.js';

test('avisa a las 12:00 cuando la última actividad fue hace exactamente dos días', () => {
  assert.equal(debeEnviarAvisoRacha(
    { lastActivity: '2026-12-20', lastNotifiedDate: null },
    { fecha: '2026-12-22', hora: 12, minuto: 0 }
  ), true);
});

test('no avisa antes de las 12:00 ni si la racha aún no está por romperse', () => {
  assert.equal(debeEnviarAvisoRacha(
    { lastActivity: '2026-12-20', lastNotifiedDate: null },
    { fecha: '2026-12-22', hora: 11, minuto: 59 }
  ), false);
  assert.equal(debeEnviarAvisoRacha(
    { lastActivity: '2026-12-21', lastNotifiedDate: null },
    { fecha: '2026-12-22', hora: 12, minuto: 0 }
  ), false);
});

test('no vuelve a enviar una notificación en la misma fecha', () => {
  assert.equal(debeEnviarAvisoRacha(
    { lastActivity: '2026-12-20', lastNotifiedDate: '2026-12-22' },
    { fecha: '2026-12-22', hora: 12, minuto: 0 }
  ), false);
});

test('obtiene la hora local del suscriptor respetando su zona horaria', () => {
  assert.deepEqual(
    obtenerHoraLocal(new Date('2026-12-22T12:00:00.000Z'), 'Europe/Madrid'),
    { fecha: '2026-12-22', hora: 13, minuto: 0 }
  );
});
