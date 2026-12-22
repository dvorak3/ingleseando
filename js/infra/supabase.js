/**
 * @module
 * @remarks
 * Configuración y cliente compartido para acceder a Supabase.
 */

import { createClient } from '@supabase/supabase-js';

const entorno = import.meta.env || {};
const soloPruebas = typeof window === "undefined";
const SUPABASE_URL = entorno.VITE_SUPABASE_URL || (soloPruebas ? "http://127.0.0.1:54321" : "");
const SUPABASE_KEY = entorno.VITE_SUPABASE_PUBLISHABLE_KEY || (soloPruebas ? "test-publishable-key" : "");
if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error("Configura VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY para iniciar la aplicación.");
}
const supabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY);

let sesionAnonimaEnCurso = null;

async function crearSesionAnonimaSiHaceFalta(cliente) {
  const { data: sesionActual, error: errorSesion } = await cliente.auth.getSession();
  if (errorSesion) throw errorSesion;
  if (sesionActual?.session?.user?.id) return sesionActual.session;

  const { data, error } = await cliente.auth.signInAnonymously();
  if (error) throw error;
  if (!data?.session?.user?.id) {
    throw new Error("Supabase no devolvió una sesión anónima válida.");
  }
  return data.session;
}

function asegurarSesionAnonima(cliente = supabaseClient) {
  if (cliente !== supabaseClient) return crearSesionAnonimaSiHaceFalta(cliente);
  if (!sesionAnonimaEnCurso) {
    const tarea = crearSesionAnonimaSiHaceFalta(cliente);
    const sesionAnonima = tarea.finally(() => {
      if (sesionAnonimaEnCurso === sesionAnonima) sesionAnonimaEnCurso = null;
    });
    sesionAnonimaEnCurso = sesionAnonima;
  }
  return sesionAnonimaEnCurso;
}

export { SUPABASE_URL, SUPABASE_KEY, supabaseClient, asegurarSesionAnonima };
