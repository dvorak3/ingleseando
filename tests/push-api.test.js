import assert from 'node:assert/strict';
import test from 'node:test';
import { webcrypto } from 'node:crypto';
import worker from '../workers/push/worker.js';

if (!globalThis.crypto) globalThis.crypto = webcrypto;

function crearKV() {
  const datos = new Map();
  return {
    datos,
    async get(key) {
      const valor = datos.get(key);
      return valor ? JSON.parse(valor) : null;
    },
    async put(key, valor) {
      datos.set(key, valor);
    },
    async delete(key) {
      datos.delete(key);
    },
    async list() {
      return { keys: Array.from(datos.keys(), (name) => ({ name })), list_complete: true };
    }
  };
}

function crearEnv() {
  return {
    PUSH_VAPID_PUBLIC_KEY: 'public-key',
    PUSH_SUBSCRIPTIONS: crearKV(),
    ASSETS: { fetch: async () => new Response('asset') }
  };
}

test('registra la suscripción y actualiza su última actividad', async () => {
  const env = crearEnv();
  const subscription = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/subscription-1',
    keys: { p256dh: 'public-key', auth: 'auth-key' }
  };
  const request = new Request('https://app.example.test/api/push/subscribe', {
    method: 'POST',
    headers: { Origin: 'https://app.example.test', 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription, lastActivity: '2026-12-20', timeZone: 'Europe/Madrid' })
  });

  const response = await worker.fetch(request, env, {});
  assert.equal(response.status, 201);
  assert.equal(env.PUSH_SUBSCRIPTIONS.datos.size, 1);

  const activityResponse = await worker.fetch(new Request('https://app.example.test/api/push/activity', {
    method: 'POST',
    headers: { Origin: 'https://app.example.test', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      endpoint: subscription.endpoint,
      lastActivity: '2026-12-21',
      timeZone: 'Europe/Madrid'
    })
  }), env, {});
  assert.equal(activityResponse.status, 200);
  const [record] = Array.from(env.PUSH_SUBSCRIPTIONS.datos.values(), (value) => JSON.parse(value));
  assert.equal(record.lastActivity, '2026-12-21');
});

test('rechaza solicitudes de suscripción con origen distinto al de la app', async () => {
  const env = crearEnv();
  const response = await worker.fetch(new Request('https://app.example.test/api/push/subscribe', {
    method: 'POST',
    headers: { Origin: 'https://otro.example.test', 'Content-Type': 'application/json' },
    body: JSON.stringify({})
  }), env, {});
  assert.equal(response.status, 403);
  assert.equal(env.PUSH_SUBSCRIPTIONS.datos.size, 0);
});

test('rechaza endpoints que no pertenecen a un servicio Push conocido', async () => {
  const env = crearEnv();
  const response = await worker.fetch(new Request('https://app.example.test/api/push/subscribe', {
    method: 'POST',
    headers: { Origin: 'https://app.example.test', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subscription: {
        endpoint: 'https://internal.example.test/receive',
        keys: { p256dh: 'public-key', auth: 'auth-key' }
      },
      lastActivity: null,
      timeZone: 'Europe/Madrid'
    })
  }), env, {});
  assert.equal(response.status, 400);
  assert.equal(env.PUSH_SUBSCRIPTIONS.datos.size, 0);
});
