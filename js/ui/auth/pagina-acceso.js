import { servicioAutenticacion } from '../../servicios/autenticacion.js';

const tabIniciar = document.getElementById('tabIniciar');
const tabRegistro = document.getElementById('tabRegistro');
const panelIniciar = document.getElementById('panelIniciar');
const panelRegistro = document.getElementById('panelRegistro');
const formularioIniciar = document.getElementById('formIniciar');
const formularioRegistro = document.getElementById('formRegistro');
const mensaje = document.getElementById('authMensaje');

function mostrarMensaje(texto, error = false) {
  mensaje.textContent = texto;
  mensaje.classList.toggle('is-error', error);
  mensaje.hidden = false;
}

function seleccionarPanel(registro) {
  tabIniciar.setAttribute('aria-selected', String(!registro));
  tabRegistro.setAttribute('aria-selected', String(registro));
  panelIniciar.hidden = registro;
  panelRegistro.hidden = !registro;
  mensaje.hidden = true;
}

tabIniciar.addEventListener('click', () => seleccionarPanel(false));
tabRegistro.addEventListener('click', () => seleccionarPanel(true));

formularioIniciar.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const boton = formularioIniciar.querySelector('button[type="submit"]');
  boton.disabled = true;
  try {
    await servicioAutenticacion.iniciarSesion(
      formularioIniciar.elements.email.value,
      formularioIniciar.elements.password.value
    );
    window.location.replace('./index.html');
  } catch (error) {
    console.error('No se pudo iniciar sesión:', error);
    mostrarMensaje(error.message || 'No se pudo iniciar sesión. Revisa tus datos e inténtalo de nuevo.', true);
  } finally {
    boton.disabled = false;
  }
});

formularioRegistro.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const password = formularioRegistro.elements.password.value;
  if (password !== formularioRegistro.elements.passwordConfirmation.value) {
    mostrarMensaje('Las contraseñas no coinciden.', true);
    formularioRegistro.elements.passwordConfirmation.focus();
    return;
  }

  const boton = formularioRegistro.querySelector('button[type="submit"]');
  boton.disabled = true;
  try {
    const emailRedirectTo = new URL('./index.html', document.baseURI).href;
    const resultado = await servicioAutenticacion.registrarUsuario({
      nombre: formularioRegistro.elements.name.value,
      email: formularioRegistro.elements.email.value,
      password,
      emailRedirectTo
    });
    const usuarioCreado = resultado.session?.user;
    if (
      usuarioCreado
      && usuarioCreado.is_anonymous !== true
      && (usuarioCreado.email_confirmed_at || usuarioCreado.confirmed_at)
    ) {
      window.location.replace('./index.html');
      return;
    }
    seleccionarPanel(false);
    mostrarMensaje('Cuenta creada. Revisa tu correo y confirma la dirección para poder iniciar sesión.');
  } catch (error) {
    console.error('No se pudo crear la cuenta:', error);
    mostrarMensaje(error.message || 'No se pudo crear la cuenta. Inténtalo de nuevo.', true);
  } finally {
    boton.disabled = false;
  }
});

async function redirigirSiYaHaySesion() {
  try {
    if (await servicioAutenticacion.obtenerUsuarioAutenticado()) {
      window.location.replace('./index.html');
    }
  } catch (error) {
    console.error('No se pudo comprobar la sesión:', error);
    mostrarMensaje('No se pudo comprobar tu sesión. Inténtalo de nuevo.', true);
  }
}

const params = new URLSearchParams(window.location.search);
if (params.get('error') === 'sesion') {
  mostrarMensaje('No se pudo validar la sesión. Inicia sesión para continuar.', true);
}
void redirigirSiYaHaySesion();
