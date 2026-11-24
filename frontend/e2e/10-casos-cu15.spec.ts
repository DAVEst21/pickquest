import { expect, test, type Page } from '@playwright/test';
import type { Client } from 'pg';
import { nuevaPagina } from './fixtures';
import { abrirReto, BACK, aprobarAnteriores, type Alumno, cerrarCaso, conectar, crearAlumno, entrar, esperarResultado } from './ayudas-sprint3';

/**
 * CU-15 Emparejar requerimientos con sus criterios de aceptación en un memorama (RF-22, RN-33, RN-31), resuelto por la
 * interfaz. Cada caso cita su flujo en el nombre: FN (normal), FA2 (ayuda), FA3 (retomar), FE1 (intentos agotados) y
 * FE2 (carta no válida). Los retos anteriores de la fase solo se dan por aprobados (sin recompensa) para llegar a él.
 */
const EVIDENCIAS = 'cu14-cu15';

let db: Client;
let page: Page;
let alumno: Alumno | undefined;
let reto: { id: number; faseId: number };
let pares: { id: number; requerimiento: string; criterio: string; explicacion: string }[];
let observado = '';

const sql = async (q: string, valores: unknown[] = []) => (await db.query(q, valores)).rows;
const carta = (posicion: number) => page.locator(`[data-posicion="${posicion}"]`);
const intentoActual = () => Number(page.url().split('/').pop());

/** Posiciones de cada par en el tablero del intento (se leen de la base de datos: nunca llegan al navegador). */
async function tablero(intentoId: number) {
  const cartas = await sql(`SELECT posicion, "parId", lado FROM carta_intento WHERE "intentoId" = $1 ORDER BY posicion`, [intentoId]);
  const porPar = new Map<number, number[]>();
  cartas.forEach((c) => porPar.set(c.parId, [...(porPar.get(c.parId) ?? []), c.posicion]));
  return { cartas, pares: [...porPar.values()] as [number, number][] };
}

/** Voltea dos cartas que no forman par y espera a que se vuelvan a voltear (≈ 1.5 s). */
async function fallar(a: number, b: number) {
  await carta(a).click();
  await carta(b).click();
  await expect(page.getByText('No forman par')).toBeVisible();
  await expect(carta(a)).toHaveAttribute('data-estado', 'BOCA_ABAJO', { timeout: 6_000 });
}

/** Llama a la API del servidor con la sesión del alumno (para preparar intentos sin pasar por la pantalla). */
async function api(ruta: string, metodo = 'GET', cuerpo?: unknown) {
  const r = await fetch(`${BACK}${ruta}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${alumno!.token}`, 'Content-Type': 'application/json' },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  return r.json();
}

test.beforeAll(async () => {
  db = await conectar();
  [reto] = await sql(`SELECT id, "faseId" FROM reto WHERE mecanica = 'MEMORAMA'`);
  pares = await sql(`SELECT id, requerimiento, criterio, explicacion FROM par_memorama WHERE "retoId" = $1 ORDER BY orden`, [reto.id]);
});
test.afterAll(async () => {
  await db.end();
});
test.beforeEach(async ({ browser }) => {
  observado = '';
  alumno = await crearAlumno(db, 'cu15');
  await aprobarAnteriores(db, alumno, reto.id);
  page = await nuevaPagina(browser);
  await entrar(page, alumno);
  await abrirReto(page, reto.faseId, reto.id);
  await page.locator('#pares-encontrados').waitFor();
});
test.afterEach(async ({ browser }, info) => {
  void browser;
  await cerrarCaso({ subcarpeta: EVIDENCIAS, info, page, db, alumno, observado });
});

test('CP-MM-01 CU-15 FN: voltear cartas de dos en dos con clic y con teclado, encontrar los 8 pares y calificar al terminar', async () => {
  // paso 2: 16 cartas boca abajo y los contadores siempre visibles
  await expect(page.locator('[data-posicion]')).toHaveCount(16);
  await expect(page.locator('[data-estado="BOCA_ABAJO"]')).toHaveCount(16);
  await expect(page.locator('#pares-encontrados')).toHaveText('Pares encontrados: 0 de 8');
  await expect(page.locator('#intentos-restantes')).toHaveText('Intentos restantes: 20 de 20');
  await expect(page.locator('#btn-enviar')).toBeDisabled(); // el juego todavía no termina

  const { cartas, pares: posiciones } = await tablero(intentoActual());
  let encontrados = 0;
  for (const [a, b] of posiciones) {
    // la primera carta del par con clic y la segunda con el teclado (Enter)
    await carta(a).click();
    await expect(carta(a)).toHaveAttribute('data-estado', 'VOLTEADA');
    await expect(carta(a)).toHaveAttribute('data-lado', cartas[a].lado);
    await carta(b).focus();
    await page.keyboard.press(encontrados % 2 === 0 ? 'Enter' : 'Space');
    encontrados++;
    await expect(page.locator('#pares-encontrados')).toHaveText(`Pares encontrados: ${encontrados} de 8`);
    await expect(carta(a)).toHaveAttribute('data-estado', 'EMPAREJADA');
    await expect(carta(b)).toHaveAttribute('data-estado', 'EMPAREJADA');
    await expect(page.locator('#intentos-restantes')).toHaveText(`Intentos restantes: ${20 - encontrados} de 20`);
  }
  // paso 7 y 8: al terminar se envía solo
  await esperarResultado(page);
  await expect(page.locator('#resultado-porcentaje')).toHaveText('100%');
  await expect(page.locator('[data-pares-resumen]')).toContainText('Encontraste 8 de 8 pares');
  await expect(page.locator('[data-pares-encontrados] li')).toHaveCount(8);
  observado = 'Ocho pares sin fallar (clic y teclado): 100 %, tres estrellas; el envío fue automático.';
});

test('CP-MM-02 CU-15 FE1: al agotar los 20 intentos avisa que el juego terminó y califica', async () => {
  const { cartas } = await tablero(intentoActual());
  const a = 0;
  const b = cartas.find((c) => c.parId !== cartas[0].parId)!.posicion;
  for (let i = 1; i <= 20; i++) {
    await carta(a).click();
    await carta(b).click();
    await expect(page.locator('#intentos-restantes')).toHaveText(`Intentos restantes: ${20 - i} de 20`);
    if (i < 20) await expect(carta(a)).toHaveAttribute('data-estado', 'BOCA_ABAJO', { timeout: 6_000 });
  }
  await expect(page.locator('#aviso-fin')).toContainText('Se agotaron los intentos');
  await esperarResultado(page);
  await expect(page.locator('#resultado-porcentaje')).toHaveText('0%');
  await expect(page.locator('[data-pares-resumen]')).toContainText('Encontraste 0 de 8 pares y faltaron 8');
  observado = 'Veinte intentos fallidos: avisó que el juego terminó, se envió solo y calificó 0 %.';
});

test('CP-MM-03 CU-15 FE2: la misma carta dos veces o una carta ya emparejada no se admiten y no consumen intento', async () => {
  const { pares: posiciones } = await tablero(intentoActual());
  const [a, b] = posiciones[0];
  // la misma carta dos veces
  await carta(a).click();
  await carta(a).click();
  await expect(page.locator('[data-aviso-carta]')).toContainText('ya está volteada');
  await expect(page.locator('#intentos-restantes')).toHaveText('Intentos restantes: 20 de 20');
  // se completa el par; la carta emparejada queda deshabilitada
  await carta(b).click();
  await expect(carta(a)).toHaveAttribute('data-estado', 'EMPAREJADA');
  await expect(carta(a)).toBeDisabled();
  await expect(carta(b)).toBeDisabled();
  await expect(page.locator('#intentos-restantes')).toHaveText('Intentos restantes: 19 de 20');
  // el servidor también lo rechaza (FE2): 400 y no consume intento
  const rechazo = await api(`/intentos/${intentoActual()}/memorama/cartas/${a}/voltear`, 'POST');
  expect(rechazo.statusCode).toBe(400);
  expect(rechazo.message).toMatch(/ya está emparejada/);
  await page.reload();
  await expect(page.locator('#intentos-restantes')).toHaveText('Intentos restantes: 19 de 20');
  observado = 'Misma carta dos veces: aviso y sin consumo; carta emparejada deshabilitada y rechazada también por el servidor (400).';
});

test('CP-MM-04 CU-15 FA2: la ayuda muestra unos segundos las dos cartas de un par sin consumir intento', async () => {
  await page.locator('[data-objeto-id]').first().click();
  await expect(page.locator('[data-estado="VOLTEADA"]')).toHaveCount(2);
  await expect(page.locator('[data-pista=par]').first()).toBeVisible();
  const lados = await page.locator('[data-estado="VOLTEADA"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-lado')));
  expect([...lados].sort()).toEqual(['CRITERIO', 'REQUERIMIENTO']);
  await expect(page.locator('#intentos-restantes')).toHaveText('Intentos restantes: 20 de 20');
  await expect(page.locator('#pares-encontrados')).toHaveText('Pares encontrados: 0 de 8');
  // se vuelven a voltear solas
  await expect(page.locator('[data-estado="BOCA_ABAJO"]')).toHaveCount(16, { timeout: 8_000 });
  await expect(page.locator('[data-objeto-id]').first()).toBeDisabled();
  await expect(page.getByText('Ya usaste la ayuda en este intento')).toBeVisible();
  observado = 'La ayuda mostró las dos cartas de un par (requerimiento y criterio) unos segundos y volvieron boca abajo; sin intentos gastados.';
});

test('CP-MM-05 CU-15 FA3: salir y volver conserva el tablero, los pares encontrados, los intentos y la carta pendiente', async () => {
  const { pares: posiciones, cartas } = await tablero(intentoActual());
  const [a, b] = posiciones[0];
  await carta(a).click();
  await carta(b).click();
  await expect(page.locator('#pares-encontrados')).toHaveText('Pares encontrados: 1 de 8');
  const pendiente = posiciones[1][0];
  await carta(pendiente).click();
  await expect(carta(pendiente)).toHaveAttribute('data-estado', 'VOLTEADA');
  const textoPendiente = await carta(pendiente).innerText();

  await page.goto('/');
  await abrirReto(page, reto.faseId, reto.id, /Continuar intento/);
  await page.locator('#pares-encontrados').waitFor();
  await expect(page.locator('#pares-encontrados')).toHaveText('Pares encontrados: 1 de 8');
  await expect(page.locator('#intentos-restantes')).toHaveText('Intentos restantes: 19 de 20');
  await expect(carta(a)).toHaveAttribute('data-estado', 'EMPAREJADA');
  await expect(carta(b)).toHaveAttribute('data-estado', 'EMPAREJADA');
  await expect(carta(pendiente)).toHaveAttribute('data-estado', 'VOLTEADA');
  expect(await carta(pendiente).innerText()).toBe(textoPendiente);
  // el tablero no se volvió a barajar
  const despues = await tablero(intentoActual());
  expect(despues.cartas.map((c) => c.parId)).toEqual(cartas.map((c) => c.parId));
  // se puede seguir: la segunda carta del par pendiente cierra el par
  await carta(posiciones[1][1]).click();
  await expect(page.locator('#pares-encontrados')).toHaveText('Pares encontrados: 2 de 8');
  observado = 'Al volver: 1 par encontrado, 19 intentos, la carta pendiente boca arriba y el mismo tablero; al completar su par llegó a 2.';
});

test('CP-MM-06 CU-15 RN-31: un intento no aprobado no revela los pares que faltaron; sí a partir del tercero o al aprobar', async () => {
  // intento 1 por la interfaz: 20 fallos
  const { cartas } = await tablero(intentoActual());
  const b = cartas.find((c) => c.parId !== cartas[0].parId)!.posicion;
  for (let i = 1; i <= 20; i++) {
    await carta(0).click();
    await carta(b).click();
    await expect(page.locator('#intentos-restantes')).toHaveText(`Intentos restantes: ${20 - i} de 20`);
    if (i < 20) await expect(carta(0)).toHaveAttribute('data-estado', 'BOCA_ABAJO', { timeout: 6_000 });
  }
  await esperarResultado(page);
  await expect(page.locator('[data-retro=referencia-reservada]')).toBeVisible();
  await expect(page.locator('[data-pares-referencia]')).toHaveCount(0);
  await expect(page.getByText(pares[0].explicacion)).toHaveCount(0);
  await expect(page.locator('[data-pares-resumen]')).toContainText('faltaron 8');

  // intentos 2 y 3 se preparan con la API (20 fallos cada uno); el resultado del tercero ya trae la referencia
  let ultimo = 0;
  for (let n = 2; n <= 3; n++) {
    const intento = await api(`/retos/${reto.id}/intentos`, 'POST');
    ultimo = intento.intentoId;
    const t = await tablero(ultimo);
    const otra = t.cartas.find((c) => c.parId !== t.cartas[0].parId)!.posicion;
    for (let i = 0; i < 20; i++) {
      await api(`/intentos/${ultimo}/memorama/cartas/0/voltear`, 'POST');
      await api(`/intentos/${ultimo}/memorama/cartas/${otra}/voltear`, 'POST');
    }
    await api(`/intentos/${ultimo}/enviar`, 'POST');
  }
  await page.goto(`/resultado/${ultimo}`);
  await page.locator('#resultado-porcentaje').waitFor();
  await expect(page.locator('[data-retro=referencia-reservada]')).toHaveCount(0);
  await expect(page.locator('[data-pares-referencia] li')).toHaveCount(8);
  await expect(page.getByText(pares[0].explicacion)).toBeVisible();
  observado = 'Primer intento no aprobado: sin pares faltantes ni explicaciones; en el tercero aparecen los 8 pares con su explicación.';
});
