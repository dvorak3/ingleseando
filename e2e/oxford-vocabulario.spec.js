import { test, expect } from './fixtures.js';
import { localDate } from './helpers.js';

test('Oxford 3000 pide el significado, reproduce audio y permite calificar en Anki', async ({ page, app }) => {
  const hoy = localDate();
  await app.seedProgress({
    _meta: { ankiInicializado: true, fechaExamen: localDate(30) },
    _tarjetas: {
      '001_01': {
        testId: 1, preguntaIdx: 0, madurez: 'nueva', fallos: 0,
        aciertosSeguidos: 0, intervaloDias: 0, proximaRevision: hoy, categoria: 'Velocidad'
      }
    }
  }, { anki_sync_tests: '1' });

  await page.goto('index.html');
  await page.getByRole('link', { name: 'Practicar Oxford 3000' }).click();
  await expect(page).toHaveURL(/test\.html\?modo=repaso&deck=oxford3000/);
  await expect(page.locator('.repaso-contexto')).toContainText('Oxford 3000');
  await expect(page.locator('.repaso-contexto')).toContainText('A1');
  await expect(page.locator('.repaso-contexto')).not.toContainText(/A2|B1|B2/);
  await expect(page.locator('.oxford-frase-ejemplo .oxford-audio')).toHaveClass(/oxford-audio--pequeno/);
  await expect(page.locator('.oxford-detalle dt', { hasText: 'Categoría gramatical' })).toHaveCount(0);
  await expect(page.locator('.oxford-detalle dt').last()).toHaveText('Frase de ejemplo en español');
  await expect(page.locator('.oxford-detalles')).toContainText(/\((Sustantivo|Verbo|Adjetivo|Adverbio|Artículo|Preposición|Pronombre|Conjunción)/);
  await expect(page.locator('#oxfordTraduccion')).toBeFocused();
  await expect(page.locator('#repasoAyuda')).toHaveText('Espacio comprobar · Enter escuchar');
  await expect(page.locator('#oxfordCorregir')).toHaveCSS('opacity', '0.5');
  await page.locator('#oxfordTraduccion').fill('a');
  await expect(page.locator('#oxfordCorregir')).toHaveCSS('opacity', '1');
  await page.locator('#oxfordTraduccion').clear();
  await expect(page.locator('#oxfordCorregir')).toHaveCSS('opacity', '0.5');

  const respuestaAudio = page.waitForResponse((response) =>
    response.url().includes('/audio/oxford3000/') && response.status() < 400
  );
  await page.getByRole('button', { name: 'Escuchar palabra' }).click();
  await respuestaAudio;
  await expect(page.locator('#oxfordRespuesta')).toBeHidden();
  await expect(page.locator('.repaso-btn-confianza')).toHaveCount(0);
  await expect(page.locator('#oxfordTraduccion')).toHaveAttribute('placeholder', 'Escribe la traducción en español...');

  const traduccion = await page.evaluate(async () => {
    const mazo = await (await fetch('data/oxford3000.json')).json();
    const palabra = document.querySelector('.oxford-palabra .repaso-enunciado').textContent;
    const definicion = mazo.cards.find((card) => card.word === palabra).definition;
    return definicion.split(/\r?\n/)[0]
      .replace(/^\s*\d+\.\s*/, '')
      .replace(/^\([^)]*\)\s*/, '')
      .replace(/\([^)]*\)/g, '')
      .split(/[,;/]/)[0]
      .replace(/[.!?]+$/, '')
      .trim();
  });
  await page.locator('#oxfordTraduccion').fill(traduccion.toUpperCase().replace(/[.!¿?¡]/g, ''));
  await page.getByRole('button', { name: 'Corregir' }).click();
  await expect(page.locator('#oxfordRespuesta')).toBeVisible();
  await expect(page.locator('#oxfordFeedback')).toHaveText('¡Correcto!');
  await expect(page.locator('#oxfordFeedback')).toHaveClass(/oxford-feedback--sr-only/);
  await expect(page.locator('#oxfordTraduccion')).toHaveClass(/oxford-traduccion--correcta/);
  await expect(page.locator('#oxfordTraduccion')).toHaveCSS('border-color', 'rgb(16, 185, 129)');
  await expect(page.locator('#oxfordTraduccion')).toHaveCSS('background-color', 'rgb(236, 253, 245)');
  await expect(page.locator('#oxfordTraduccionCheck')).toBeVisible();
  await expect(page.locator('#oxfordTraduccionCheck')).toHaveText('✓');
  await expect(page.locator('.repaso-btn-confianza[data-nivel="again"]')).toBeVisible();
  await expect(page.locator('.repaso-btn-confianza[data-nivel="medium"]')).toBeVisible();
  await expect(page.locator('.repaso-confianza-cab .badge')).toContainText('Sugerida: Medium');
  await expect(page.locator('.repaso-sugerencia')).toHaveCount(0);
  await expect(page.locator('.repaso-btn-fecha')).toHaveCount(0);
  await expect(page.locator('.repaso-btn-dias').first()).toBeVisible();
  await expect(page.locator('.repaso-btn-confianza.sugerido')).not.toBeFocused();
  await expect(page.locator('.repaso-btn-confianza.sugerido')).not.toHaveCSS('box-shadow', 'none');
  await expect(page.locator('.repaso-btn-confianza .repaso-tecla')).toHaveCount(0);
  await expect(page.locator('#repasoAyuda')).toHaveText('Espacio continuar');
  await expect(page.locator('.nota-tarjeta')).toHaveCount(0);
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => {
    const tarjetas = JSON.parse(localStorage.getItem('progreso_tests'))._tarjetas;
    return Object.values(tarjetas).some((tarjeta) => tarjeta.testId === 92 && tarjeta.revisiones === 1);
  })).toBe(true);
});

test('Oxford usa Enter para escuchar y Espacio para revelar cuando la respuesta está vacía', async ({ page, app }) => {
  await app.seedProgress({
    _meta: { fechaExamen: localDate(30) },
    _tarjetas: {}
  });
  await page.goto('test.html?modo=repaso&deck=oxford3000');

  const campo = page.locator('#oxfordTraduccion');
  await expect(campo).toBeFocused();
  const respuestaAudio = page.waitForResponse((response) =>
    response.url().includes('/audio/oxford3000/') && response.status() < 400
  );
  await campo.press('Enter');
  await respuestaAudio;
  await expect(page.locator('#oxfordRespuesta')).toBeHidden();
  await campo.press('Space');

  await expect(page.locator('#oxfordRespuesta')).toBeVisible();
  await expect(campo).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('.repaso-confianza-cab .badge')).toContainText('Sugerida: Again');
  await expect(page.locator('#oxfordMostrarRespuesta')).toBeHidden();
});

test('Oxford muestra la respuesta al pulsar Mostrar respuesta y permite elegir Again', async ({ page, app }) => {
  await app.seedProgress({
    _meta: { fechaExamen: localDate(30) },
    _tarjetas: {}
  });
  await page.goto('test.html?modo=repaso&deck=oxford3000');
  await page.getByRole('button', { name: 'Mostrar respuesta' }).click();

  await expect(page.locator('#oxfordRespuesta')).toBeVisible();
  await expect(page.locator('.repaso-btn-confianza.sugerido')).toHaveAttribute('data-nivel', 'again');
});

test('Oxford muestra feedback negativo si la traducción no coincide con el JSON', async ({ page, app }) => {
  await app.seedProgress({
    _meta: { fechaExamen: localDate(30) },
    _tarjetas: {}
  });
  await page.goto('test.html?modo=repaso&deck=oxford3000');
  await expect(page.locator('#oxfordTraduccion')).toBeVisible();
  await page.locator('#oxfordTraduccion').fill('respuesta que no');
  await page.locator('#oxfordTraduccion').press('Space');
  await expect(page.locator('#oxfordTraduccion')).toHaveValue('respuesta que no ');
  await page.locator('#oxfordTraduccion').type('coincide');
  await page.locator('#oxfordTraduccion').press('Enter');
  await expect(page.locator('#oxfordFeedback')).toContainText('No es correcto.');
  await expect(page.locator('#oxfordFeedback')).toBeVisible();
  await expect(page.locator('#oxfordTraduccion')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#oxfordTraduccionCheck')).toBeVisible();
  await expect(page.locator('#oxfordTraduccionCheck')).toHaveText('×');
  await expect(page.locator('#oxfordTraduccionCheck')).toHaveClass(/oxford-traduccion-check--incorrecta/);
  await expect(page.locator('#oxfordFeedback')).toContainText('según la definición:');
  await expect(page.locator('.repaso-btn-confianza')).toHaveCount(4);
  await expect(page.locator('.repaso-btn-confianza.sugerido')).not.toHaveCSS('box-shadow', 'none');
});
