import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
globalThis.WebSocket = require('ws');

const { crearServicioAutenticacion } = await import('../js/servicios/autenticacion.js');

function crearCliente({ sesion = null } = {}) {
  const llamadas = [];
  return {
    llamadas,
    auth: {
      getSession: async () => ({ data: { session: sesion }, error: null }),
      signInWithPassword: async (credenciales) => {
        llamadas.push(['signInWithPassword', credenciales]);
        return {
          data: {
            user: { email: credenciales.email, email_confirmed_at: 'ahora', is_anonymous: false },
            session: { user: { email: credenciales.email, email_confirmed_at: 'ahora', is_anonymous: false } }
          },
          error: null
        };
      },
      signUp: async (opciones) => {
        llamadas.push(['signUp', opciones]);
        return { data: { user: { email: opciones.email }, session: null }, error: null };
      },
      updateUser: async (atributos, opciones) => {
        llamadas.push(['updateUser', atributos, opciones]);
        return { data: { user: { email: atributos.email }, session: sesion }, error: null };
      },
      signOut: async () => ({ error: null })
    }
  };
}

test('el inicio de sesión normaliza el correo y propaga credenciales', async () => {
  const cliente = crearCliente();
  const servicio = crearServicioAutenticacion(cliente);

  await servicio.iniciarSesion(' Aday@Example.com ', 'contraseña-segura');

  assert.deepEqual(cliente.llamadas, [[
    'signInWithPassword',
    { email: 'aday@example.com', password: 'contraseña-segura' }
  ]]);
});

test('solo devuelve sesiones de usuarios con correo confirmado', async () => {
  const anonimo = crearCliente({
    sesion: { user: { id: 'anonimo', is_anonymous: true } }
  });
  const confirmado = crearCliente({
    sesion: {
      user: {
        id: 'aday',
        is_anonymous: false,
        email_confirmed_at: '2026-12-23T00:00:00.000Z'
      }
    }
  });

  assert.equal(await crearServicioAutenticacion(anonimo).obtenerUsuarioAutenticado(), null);
  assert.equal(
    (await crearServicioAutenticacion(confirmado).obtenerUsuarioAutenticado()).id,
    'aday'
  );
});

test('el registro nuevo solicita confirmación y conserva los datos de perfil', async () => {
  const cliente = crearCliente();
  const servicio = crearServicioAutenticacion(cliente);

  await servicio.registrarUsuario({
    nombre: 'Aday',
    email: ' Aday@Example.com ',
    password: 'contraseña-segura',
    emailRedirectTo: 'https://ingleseando.test/index.html'
  });

  assert.deepEqual(cliente.llamadas, [[
    'signUp',
    {
      email: 'aday@example.com',
      password: 'contraseña-segura',
      options: {
        data: { display_name: 'Aday' },
        emailRedirectTo: 'https://ingleseando.test/index.html'
      }
    }
  ]]);
});

test('el registro convierte una sesión anónima para preservar su identidad de progreso', async () => {
  const sesion = { user: { id: 'anonimo', is_anonymous: true } };
  const cliente = crearCliente({ sesion });
  const servicio = crearServicioAutenticacion(cliente);

  await servicio.registrarUsuario({
    nombre: 'Aday',
    email: 'aday@example.com',
    password: 'contraseña-segura',
    emailRedirectTo: 'https://ingleseando.test/index.html'
  });

  assert.equal(cliente.llamadas[0][0], 'updateUser');
  assert.deepEqual(cliente.llamadas[0][1], {
    email: 'aday@example.com',
    password: 'contraseña-segura',
    data: { display_name: 'Aday' }
  });
  assert.deepEqual(cliente.llamadas[0][2], {
    emailRedirectTo: 'https://ingleseando.test/index.html'
  });
});
