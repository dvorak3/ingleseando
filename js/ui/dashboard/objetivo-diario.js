import { obtenerTarjetas } from '../../servicios/mazo.js';
import { inicializarMazoOxford3000, OXFORD_TEST_ID } from '../../servicios/mazo-oxford.js';
import {
  inicializarProgresoMazoVerbosIrregulares,
  IRREGULAR_VERBS_TEST_ID
} from '../../servicios/mazo-verbos-irregulares.js';
import { PLANTILLAS_TEST_ID, inicializarMazoPlantillas } from '../../servicios/mazo-plantillas.js';
import { obtenerColaRepasoHoy, obtenerHoyISO } from '../../servicios/revision.js';
import { sincronizarDesdeNube } from '../../servicios/parches.js';
import { calcularObjetivoDiario } from './paneles.js';

const TEST_IDS_DECK_INGLES = [OXFORD_TEST_ID, IRREGULAR_VERBS_TEST_ID, PLANTILLAS_TEST_ID];
let nivelesOxfordDesbloqueados = null;

export function renderObjetivoDiario() {
  const tarjeta = document.querySelector('.objetivo-diario');
  const conteo = document.getElementById('objetivoDiarioConteo');
  const barra = document.getElementById('objetivoDiarioBarra');
  const relleno = document.getElementById('objetivoDiarioRelleno');
  const estadoTexto = document.getElementById('objetivoDiarioEstado');
  if (!tarjeta || !conteo || !barra || !relleno || !estadoTexto) return;

  const tarjetas = obtenerTarjetas();
  const categoriasPorTest = nivelesOxfordDesbloqueados
    ? { [OXFORD_TEST_ID]: nivelesOxfordDesbloqueados }
    : {};
  const cola = obtenerColaRepasoHoy(TEST_IDS_DECK_INGLES, categoriasPorTest);
  const progreso = calcularObjetivoDiario(
    tarjetas,
    [cola],
    obtenerHoyISO(),
    TEST_IDS_DECK_INGLES
  );

  conteo.textContent = `${progreso.completadas} / ${progreso.objetivo}`;
  relleno.style.width = `${progreso.porcentaje}%`;
  barra.setAttribute('aria-valuemax', String(Math.max(1, progreso.objetivo)));
  barra.setAttribute('aria-valuenow', String(progreso.completadas));
  barra.setAttribute(
    'aria-valuetext',
    progreso.objetivo
      ? `${progreso.completadas} de ${progreso.objetivo} tarjetas completadas, ${progreso.porcentaje} %`
      : 'No hay tarjetas pendientes para hoy'
  );
  estadoTexto.textContent = progreso.objetivo
    ? (progreso.pendientes
      ? `Te ${progreso.pendientes === 1 ? 'queda' : 'quedan'} ${progreso.pendientes} ${progreso.pendientes === 1 ? 'tarjeta' : 'tarjetas'} para completar tu objetivo.`
      : '¡Objetivo de hoy completado!')
    : 'Hoy no tienes tarjetas pendientes. ¡Estás al día!';
  tarjeta.setAttribute('aria-busy', 'false');
}

async function inicializarObjetivoDiario() {
  const tarjeta = document.querySelector('.objetivo-diario');
  const estadoTexto = document.getElementById('objetivoDiarioEstado');
  try {
    await sincronizarDesdeNube();
    const oxford = await inicializarMazoOxford3000();
    nivelesOxfordDesbloqueados = oxford.nivelesDesbloqueados;
    await inicializarProgresoMazoVerbosIrregulares();
    await inicializarMazoPlantillas();
    renderObjetivoDiario();
  } catch (error) {
    console.error('No se pudo inicializar el objetivo diario de inglés:', error);
    if (tarjeta) tarjeta.setAttribute('aria-busy', 'false');
    if (estadoTexto) {
      estadoTexto.textContent = 'No se pudo cargar el objetivo de hoy. Recarga el panel para intentarlo de nuevo.';
    }
  }
}

void inicializarObjetivoDiario();
