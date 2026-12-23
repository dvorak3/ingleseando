import { readFile } from 'node:fs/promises';
import { test, expect } from './fixtures.js';
import { localDate } from './helpers.js';

const deck = JSON.parse(
  await readFile(new URL('../deck_survival_motores.json', import.meta.url), 'utf8')
);

async function abrirRegla({ page, app }, ruleId) {
  const indice = deck.cards.findIndex((card) => card.rule_id === ruleId);
  const claveTarjeta = `9400_${String(indice + 1).padStart(2, '0')}`;
  const hoy = localDate();
  const tarjetas = Object.fromEntries(deck.cards.map((_, preguntaIdx) => {
    const seleccionada = preguntaIdx === indice;
    return [
      `9400_${String(preguntaIdx + 1).padStart(2, '0')}`,
      {
        testId: 9400,
        preguntaIdx,
        madurez: seleccionada ? 'nueva' : 'madura',
        fallos: 0,
        aciertosSeguidos: 0,
        intervaloDias: seleccionada ? 0 : 1,
        proximaRevision: seleccionada ? hoy : '2099-12-31',
        state: seleccionada ? 'New' : 'Review',
        stability: seleccionada ? 0 : 2,
        difficulty: seleccionada ? 0 : 5,
        scheduled_days: seleccionada ? 0 : 1,
        reps: seleccionada ? 0 : 1,
        lapses: 0
      }
    ];
  }));
  await app.seedProgress({
    _meta: { fechaExamen: localDate(30) },
    _tarjetas: tarjetas
  });
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto('test.html?modo=repaso&deck=survival_motores_a1_a2');
  return claveTarjeta;
}

test('Present Simple vs Continuous centra la frase y muestra dos respuestas inline', async ({ page, app }) => {
  const claveTarjeta = await abrirRegla({ page, app }, 'contrast_ps_vs_pc');
  await expect(page.locator('.repaso-contexto')).toContainText('Present Simple vs Continuous');
  await expect(page.getByText('Completa la frase')).toHaveCount(0);
  await expect(page.locator('.grammar-respuesta')).toHaveCount(2);
  await expect(page.locator('.grammar-enunciado')).toHaveCSS('text-align', 'center');
  const posicionEnunciado = await page.locator('.grammar-enunciado').boundingBox();
  const posicionBotones = await page.locator('.grammar-form .oxford-traduccion-control').boundingBox();
  expect(posicionBotones.y).toBeGreaterThanOrEqual(posicionEnunciado.y + posicionEnunciado.height);
  await expect(page.locator('.grammar-form .oxford-traduccion-control')).toHaveCSS('justify-content', 'center');
  await page.locator('#grammarRespuesta0').fill(' PLAYS ');
  await page.locator('#grammarRespuesta1').fill(" ISN'T   PLAYING ");
  await page.getByRole('button', { name: 'Corregir' }).click();

  await expect(page.locator('#grammarFeedback')).toHaveText('¡Correcto!');
  await expect(page.locator('.grammar-respuesta').first()).toHaveClass(/oxford-traduccion--correcta/);
  await expect(page.locator('#grammarRespuestaCorrecta')).toHaveText("Respuesta: plays / isn't playing");
  await page.locator('.repaso-btn-confianza[data-nivel="medium"]').click();
  await expect.poll(() => page.evaluate((clave) => {
    const tarjetasGuardadas = JSON.parse(localStorage.getItem('progreso_tests'))._tarjetas;
    return tarjetasGuardadas[clave]?.revisiones;
  }, claveTarjeta)).toBe(1);
});

test('la traducción tolera una errata y señala exactamente dónde está', async ({ page, app }) => {
  const claveTarjeta = await abrirRegla({ page, app }, 'pingpong_es_en_ps');
  await expect(page.locator('#grammarRespuesta0')).toBeVisible();
  await expect(page.locator('.grammar-enunciado')).toContainText('sabe jugar al fútbol');
  await page.locator('#grammarRespuesta0').fill('He can plau football very well.');
  await page.getByRole('button', { name: 'Corregir' }).click();

  await expect(page.locator('#grammarFeedback')).toHaveText('Casi correcta');
  await expect(page.locator('#grammarFeedback')).toHaveClass(/grammar-feedback--casi/);
  await expect(page.locator('#grammarRespuesta0')).toHaveClass(/grammar-respuesta--casi/);
  await expect(page.locator('#grammarCorreccion')).toContainText('He can');
  await expect(page.locator('#grammarCorreccion del')).toHaveText('plau');
  await expect(page.locator('#grammarCorreccion ins')).toHaveText('play');
  await expect(page.locator('#grammarCorreccion')).toContainText('football very well.');
  await expect(page.locator('#grammarCorreccion del')).toHaveCSS('text-decoration-line', 'line-through');
  await expect(page.locator('.repaso-confianza-cab .badge')).toContainText('Sugerida: Medium');
  await expect(page.locator('#grammarRespuestaCorrecta')).toHaveText(
    'Respuesta: He can play football very well.'
  );
  await page.locator('.repaso-btn-confianza[data-nivel="medium"]').click();
  await expect.poll(() => page.evaluate((clave) => {
    const tarjetasGuardadas = JSON.parse(localStorage.getItem('progreso_tests'))._tarjetas;
    return tarjetasGuardadas[clave]?.revisiones;
  }, claveTarjeta)).toBe(1);
});

test('la corrección inserta visualmente las palabras omitidas antes de la puntuación', async ({ page, app }) => {
  await abrirRegla({ page, app }, 'pingpong_es_en_ps');
  await page.locator('#grammarRespuesta0').fill('He can play football.');
  await page.getByRole('button', { name: 'Corregir' }).click();

  const fraseCorregida = page.locator('#grammarCorreccion .grammar-correccion-frase');
  await expect(fraseCorregida.locator('ins')).toHaveText(['very', 'well']);
  await expect(fraseCorregida).toContainText('football very well.');
  await expect(fraseCorregida.locator('ins').last()).toHaveText('well');
});
