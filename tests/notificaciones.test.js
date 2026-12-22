import assert from 'node:assert/strict';
import test from 'node:test';
import { crearServicioNotificaciones } from '../js/servicios/notificaciones.js';

test('el resumen semanal marca el día omitido en gris si la actividad se reanuda al siguiente', () => {
  const servicio = crearServicioNotificaciones({
    getProgreso: () => ({
      test_1: { historial: [{ fecha: '21/12/2026' }, { fecha: '23/12/2026' }] }
    }),
    getAhora: () => new Date(2026, 11, 23, 12),
    push: {
      activar: async () => {},
      sincronizarActividad: async () => false,
      tieneSuscripcion: async () => false
    }
  });

  const resumen = servicio.obtenerResumen();
  assert.equal(resumen.dias, 2);
  assert.equal(resumen.semana[0].completado, true);
  assert.equal(resumen.semana[1].descanso, true);
  assert.equal(resumen.semana[2].completado, true);
});

test('el servicio sincroniza la fecha de actividad más reciente al activar Push', async () => {
  let datosActivacion;
  const servicio = crearServicioNotificaciones({
    getProgreso: () => ({
      test_1: { ultimo: '21/12/2026' },
      _meta: { diasRepasoInteligente: ['23/12/2026'] }
    }),
    getAhora: () => new Date(2026, 11, 23, 12),
    getZonaHoraria: () => 'Europe/Madrid',
    push: {
      activar: async (datos) => { datosActivacion = datos; },
      sincronizarActividad: async () => false,
      tieneSuscripcion: async () => false
    }
  });

  await servicio.activar();
  assert.deepEqual(datosActivacion, {
    ultimaActividad: '2026-12-23',
    zonaHoraria: 'Europe/Madrid'
  });
});
