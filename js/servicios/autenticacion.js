import { supabaseClient } from '../infra/supabase.js';

function usuarioConfirmado(usuario) {
  return Boolean(
    usuario
    && usuario.is_anonymous !== true
    && (usuario.email_confirmed_at || usuario.confirmed_at)
  );
}

/**
 * Crea los casos de uso de autenticación con Supabase.
 * @param {{auth: Object<string, *>}} cliente Cliente compatible con Supabase Auth.
 */
function crearServicioAutenticacion(cliente) {
  async function obtenerUsuarioAutenticado() {
    const { data, error } = await cliente.auth.getSession();
    if (error) throw error;
    const usuario = data.session?.user;
    return usuarioConfirmado(usuario) ? usuario : null;
  }

  async function iniciarSesion(email, password) {
    const correo = email.trim().toLowerCase();
    const { data, error } = await cliente.auth.signInWithPassword({
      email: correo,
      password
    });
    if (error) throw error;
    if (!data.session || !usuarioConfirmado(data.user || data.session.user)) {
      throw new Error('Supabase no devolvió una sesión confirmada.');
    }
    return data;
  }

  async function registrarUsuario({ nombre, email, password, emailRedirectTo }) {
    const correo = email.trim().toLowerCase();
    const nombreVisible = nombre.trim();
    const { data: sesionActual, error: errorSesion } = await cliente.auth.getSession();
    if (errorSesion) throw errorSesion;
    const usuarioActual = sesionActual.session?.user;
    if (usuarioActual && usuarioActual.is_anonymous !== true) {
      throw new Error('Ya hay una cuenta iniciada en este navegador.');
    }

    const atributos = {
      email: correo,
      password,
      data: { display_name: nombreVisible }
    };
    const resultado = usuarioActual
      ? await cliente.auth.updateUser(atributos, { emailRedirectTo })
      : await cliente.auth.signUp({
        email: correo,
        password,
        options: {
          data: { display_name: nombreVisible },
          emailRedirectTo
        }
      });
    if (resultado.error) throw resultado.error;
    return resultado.data;
  }

  async function cerrarSesion() {
    const { error } = await cliente.auth.signOut();
    if (error) throw error;
  }

  return {
    obtenerUsuarioAutenticado,
    iniciarSesion,
    registrarUsuario,
    cerrarSesion
  };
}

const servicioAutenticacion = crearServicioAutenticacion(supabaseClient);

export {
  crearServicioAutenticacion,
  servicioAutenticacion,
  servicioAutenticacion as default
};
