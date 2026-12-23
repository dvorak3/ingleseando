/**
 * @module
 */
import { servicioAutenticacion } from './servicios/autenticacion.js';

/**
 * Activa el layout inmersivo antes de cargar las hojas de estilo.
 * @returns {void}
 */
(function activarLayoutInmersivo() {
  const modoInicial = new URLSearchParams(window.location.search).get('modo');
  if (['repaso', 'falladas', 'tema'].includes(modoInicial)) {
    document.documentElement.classList.add(`modo-${modoInicial}`);
  } else {
    document.documentElement.classList.add('modo-test-inicializando');
  }
})();

async function iniciarTestProtegido() {
  let usuario;
  try {
    usuario = await servicioAutenticacion.obtenerUsuarioAutenticado();
  } catch (error) {
    console.error('No se pudo validar la sesión del test:', error);
    window.location.replace('./login.html?error=sesion');
    return;
  }

  if (!usuario) {
    window.location.replace('./login.html');
    return;
  }

  await import('./test_engine.js');
  await import('./ui/comun/actividad-notificaciones.js');
}

void iniciarTestProtegido();
