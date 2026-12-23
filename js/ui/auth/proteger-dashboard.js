import { servicioAutenticacion } from '../../servicios/autenticacion.js';

async function iniciarPanelProtegido() {
  let usuario;
  try {
    usuario = await servicioAutenticacion.obtenerUsuarioAutenticado();
  } catch (error) {
    console.error('No se pudo validar la sesión:', error);
    window.location.replace('./login.html?error=sesion');
    return;
  }

  if (!usuario) {
    window.location.replace('./login.html');
    return;
  }

  const nombre = usuario.user_metadata?.display_name || usuario.email?.split('@')[0] || 'ahí';
  const saludo = document.getElementById('objetivoDiarioTitulo');
  if (saludo) saludo.textContent = `Hola ${nombre}`;

  const btnCerrarSesion = document.getElementById('btnCerrarSesion');
  const mensajeSesion = document.getElementById('authSesionMensaje');
  btnCerrarSesion?.addEventListener('click', async () => {
    btnCerrarSesion.disabled = true;
    try {
      await servicioAutenticacion.cerrarSesion();
      window.location.replace('./login.html');
    } catch (error) {
      console.error('No se pudo cerrar la sesión:', error);
      if (mensajeSesion) {
        mensajeSesion.hidden = false;
        mensajeSesion.textContent = 'No se pudo cerrar la sesión. Inténtalo de nuevo.';
      }
      btnCerrarSesion.disabled = false;
    }
  });

  await import('../dashboard/notificaciones.js');
  await import('../comun/actividad-notificaciones.js');
  await import('../dashboard/objetivo-diario.js');
  await import('../dashboard/configuracion-anki.js');
}

void iniciarPanelProtegido();
