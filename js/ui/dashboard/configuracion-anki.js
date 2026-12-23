import { obtenerConfigAnki, guardarConfigAnki } from '../../servicios/progreso.js';
import { crearModalAnki } from './modal-anki.js';
import { renderObjetivoDiario } from './objetivo-diario.js';

crearModalAnki({
  obtenerConfigAnki,
  guardarConfigAnki,
  alCambiar: renderObjetivoDiario
});
