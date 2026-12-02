import { expect, test, type Page } from '@playwright/test';
import type { Client } from 'pg';
import { nuevaPagina } from './fixtures';
import { abrirReto, BACK, aprobarAnteriores, type Alumno, cerrarCaso, conectar, crearAlumno, entrar, esperarResultado } from './ayudas-sprint3';

/**
 * CU-14 Dirigir un proyecto en una simulación por turnos (RF-21, RN-32, RN-31), resuelto por la interfaz.
 * Cada caso cita su flujo en el nombre: FN (normal), FA2 (ayuda), FA3 (retomar), FA4 (bitácora), FE1 (fracaso).
 * CU-14 cierra la fase 1, así que los retos anteriores solo se dan por aprobados (sin recompensa) para llegar a él.
 */
const EVIDENCIAS = 'cu14-cu15';
const NOMBRE_MODELO: Record<string, string> = {
  CASCADA: 'Cascada',
  MODELO_V: 'Modelo en V',
  INCREMENTAL: 'Incremental',
  ESPIRAL: 'Espiral',
  PROTOTIPOS: 'Prototipos',
  AGIL: 'Ágil',
};

interface Decision {
  id: number;
  texto: string;
  calidad: 'RECOMENDADA' | 'ACEPTABLE' | 'INADECUADA';
  turno: number;
}

let db: Client;
let page: Page;
let alumno: Alumno | undefined;
let reto: { id: number; faseId: number };
let modeloAdecuado: string;
let decisiones: Decision[];
let observado = '';

const sql = async (q: string, valores: unknown[] = []) => (await db.query(q, valores)).rows;
const deTurno = (turno: number, calidad: Decision['calidad']) => decisiones.find((d) => d.turno === turno && d.calidad === calidad)!;
const boton = (d: Decision) => page.locator(`[data-decision-id="${d.id}"]`);
const indicador = (clave: string) => page.locator(`#valor-${clave}`);

/** Elige el modelo y empieza el proyecto. */
async function comenzar(modelo = modeloAdecuado) {
  await page.getByRole('radio', { name: new RegExp(`^${NOMBRE_MODELO[modelo]}`) }).check();
  await page.locator('#btn-comenzar').click();
  await expect(page.locator('#modelo-elegido')).toHaveText(NOMBRE_MODELO[modelo]);
}

/** Toma la decisión y, si la simulación sigue, pasa al turno siguiente. */
async function decidir(d: Decision, continuar = true) {
  await boton(d).click();
  await expect(page.locator('[data-resultado-decision]')).toBeVisible();
  if (continuar && d.turno < 6) await page.locator('#btn-continuar').click();
}

test.beforeAll(async () => {
  db = await conectar();
  [reto] = await sql(`SELECT id, "faseId" FROM reto WHERE mecanica = 'SIMULACION_TURNOS'`);
  [{ modeloAdecuado }] = (await sql(`SELECT "modeloAdecuado" FROM proyecto_simulado WHERE "retoId" = $1`, [reto.id])).map((r) => ({ modeloAdecuado: r.modeloAdecuado as string }));
  decisiones = await sql(
    `SELECT d.id, d.texto, d.calidad, e.numero AS turno FROM decision_turno d JOIN evento_turno e ON e.id = d."eventoId" WHERE e."retoId" = $1 ORDER BY e.numero, d.orden`,
    [reto.id],
  );
});
test.afterAll(async () => {
  await db.end();
});
test.beforeEach(async ({ browser }) => {
  observado = '';
  alumno = await crearAlumno(db, 'cu14');
  await aprobarAnteriores(db, alumno, reto.id);
  page = await nuevaPagina(browser);
  await entrar(page, alumno);
  await abrirReto(page, reto.faseId, reto.id);
  await page.locator('#btn-comenzar').waitFor();
});
test.afterEach(async ({ browser }, info) => {
  void browser;
  await cerrarCaso({ subcarpeta: EVIDENCIAS, info, page, db, alumno, observado });
});

test('CP-ST-01 CU-14 FN: elegir el modelo, decidir los seis turnos viendo la consecuencia y el cambio de cada indicador, y calificar solo al terminar', async () => {
  // pasos 2 y 3: proyecto, contexto, indicadores iniciales y las seis opciones de modelo
  await expect(page.locator('#turno-actual')).toHaveText('Turno 1 de 6');
  for (const clave of ['presupuesto', 'tiempo', 'satisfaccion']) await expect(indicador(clave)).toHaveText('60 / 100');
  await expect(page.getByRole('radio')).toHaveCount(6);
  await expect(page.locator('#btn-comenzar')).toBeDisabled();
  await expect(page.locator('#aviso-faltantes')).toContainText('Falta elegir el modelo de ciclo de vida');
  await comenzar();

  for (let turno = 1; turno <= 6; turno++) {
    await expect(page.locator('#turno-actual')).toHaveText(`Turno ${turno} de 6`);
    await expect(page.locator('[data-decision-id]').first()).toBeVisible();
    const d = deTurno(turno, 'RECOMENDADA');
    // la primera decisión se elige con el teclado (Enter)
    if (turno === 1) {
      await boton(d).focus();
      await page.keyboard.press('Enter');
    } else {
      await boton(d).click();
    }
    // paso 6: la consecuencia y el cambio de cada indicador (▲ / ▼) aparecen antes de avanzar
    await expect(page.locator('#consecuencia')).toBeVisible();
    await expect(page.locator('[data-resultado-decision] [data-cambio]')).toHaveCount(3);
    await expect(page.locator('[data-resultado-decision]')).toContainText('▲');
    if (turno === 1) {
      await expect(indicador('presupuesto')).toHaveText('66 / 100');
      await expect(indicador('satisfaccion')).toHaveText('68 / 100');
      await expect(page.locator('[data-cambio="Satisfacción"]')).toContainText('▲ +8');
    }
    if (turno < 6) await page.locator('#btn-continuar').click();
  }
  // paso 7 y 8: al terminar la simulación se envía sola y se muestra la calificación (RN-32: 100 %, 3 estrellas por RN-06)
  await esperarResultado(page);
  await expect(page.locator('#resultado-porcentaje')).toHaveText('100%');
  await expect(page.getByLabel('3 de 3 estrellas').first()).toBeVisible();
  await expect(page.locator('[data-indicadores-finales]')).toHaveText('Presupuesto 100, tiempo 100 y satisfacción 100 (de 100).');
  await expect(page.locator('[data-modelo]')).toContainText('Lo elegiste');
  observado = 'Seis turnos con el modelo adecuado y las decisiones recomendadas: 100 %, aprobado con 3 estrellas; el envío fue automático y el resultado trae los indicadores finales.';
});

test('CP-ST-02 CU-14 FE1: un indicador llega a cero, el proyecto fracasa, avisa, termina la simulación y se califica', async () => {
  await comenzar('CASCADA');
  let turno = 1;
  for (; turno <= 6; turno++) {
    await boton(deTurno(turno, 'INADECUADA')).click();
    await expect(page.locator('[data-resultado-decision]')).toBeVisible();
    if (await page.locator('#aviso-fracaso').isVisible()) break;
    await page.locator('#btn-continuar').click();
  }
  expect(turno).toBeLessThan(6);
  await expect(page.locator('#aviso-fracaso')).toContainText('El proyecto fracasó');
  await expect(page.locator('#btn-continuar')).toHaveCount(0);
  await esperarResultado(page);
  await expect(page.locator('[data-fracaso]')).toContainText('El proyecto fracasó');
  await expect(page.locator('[data-turno-inadecuado]')).toHaveCount(turno);
  await expect(page.locator('#resultado-titulo')).toContainText('No Superado');
  observado = `El proyecto fracasó en el turno ${turno}: avisó, se envió solo y el resultado marca el fracaso y los ${turno} turnos inadecuados.`;
});

test('CP-ST-03 CU-14 FA2: la ayuda descarta una decisión inadecuada del turno actual, queda tachada y no se puede elegir', async () => {
  await comenzar();
  await page.locator('[data-objeto-id]').first().click();
  await expect(page.locator('[data-pista=decision]')).toBeVisible();
  const descartadas = page.locator('[data-decision-id][aria-disabled=true]');
  await expect(descartadas).toHaveCount(1);
  await expect(descartadas).toContainText('Descartada por la ayuda');
  await expect(descartadas).toBeDisabled();
  // es una decisión inadecuada del turno 1
  const id = Number(await descartadas.getAttribute('data-decision-id'));
  expect(decisiones.find((d) => d.id === id)).toMatchObject({ turno: 1, calidad: 'INADECUADA' });
  // la ayuda se usa una sola vez por intento
  await expect(page.locator('[data-objeto-id]').first()).toBeDisabled();
  observado = 'La ayuda dejó tachada y deshabilitada una decisión inadecuada del turno 1.';
});

test('CP-ST-04 CU-14 FA3: salir y volver conserva el turno, los indicadores, la bitácora y la ayuda', async () => {
  await comenzar();
  await page.locator('[data-objeto-id]').first().click();
  const pista = page.locator('[data-pista=decision]');
  const descartadas = page.locator('[data-decision-id][aria-disabled=true]');
  await expect(pista).toBeVisible();

  await page.reload();
  await expect(pista).toBeVisible();
  await expect(descartadas).toHaveCount(1);

  await decidir(deTurno(1, 'RECOMENDADA'));
  await expect(page.locator('#turno-actual')).toHaveText('Turno 2 de 6');
  await expect(pista).toHaveCount(0);
  await expect(descartadas).toHaveCount(0);
  await decidir(deTurno(2, 'ACEPTABLE'));
  await expect(page.locator('#turno-actual')).toHaveText('Turno 3 de 6');
  const presupuesto = await indicador('presupuesto').innerText();
  const tiempo = await indicador('tiempo').innerText();
  const satisfaccion = await indicador('satisfaccion').innerText();

  await page.goto('/');
  await abrirReto(page, reto.faseId, reto.id, /Continuar intento/);
  await page.locator('#turno-actual').waitFor();
  await expect(page.locator('#turno-actual')).toHaveText('Turno 3 de 6');
  await expect(page.locator('#modelo-elegido')).toHaveText(NOMBRE_MODELO[modeloAdecuado]);
  await expect(indicador('presupuesto')).toHaveText(presupuesto);
  await expect(indicador('tiempo')).toHaveText(tiempo);
  await expect(indicador('satisfaccion')).toHaveText(satisfaccion);
  await expect(pista).toHaveCount(0);
  await expect(page.locator('[data-objeto-id]').first()).toBeDisabled(); // la ayuda ya se usó
  await page.locator('#btn-bitacora').click();
  await expect(page.locator('[data-bitacora-turno]')).toHaveCount(2);
  observado = 'Al volver siguen el turno 3, el modelo, los tres indicadores, la ayuda usada y las dos entradas de la bitácora.';
});

test('CP-ST-05 CU-14 FA4: la bitácora se abre en cualquier turno y muestra evento, decisión, consecuencia y efecto', async () => {
  // antes de decidir: vacía
  await page.locator('#btn-bitacora').click();
  await expect(page.locator('#bitacora-vacia')).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar la bitácora' }).click();
  await comenzar();
  const d1 = deTurno(1, 'RECOMENDADA');
  const d2 = deTurno(2, 'INADECUADA');
  await decidir(d1);
  await decidir(d2, false);
  await page.locator('#btn-bitacora').click();
  const entrada1 = page.locator('[data-bitacora-turno="1"]');
  await expect(entrada1).toContainText(d1.texto);
  await expect(entrada1).toContainText('▲ +8');
  await expect(page.locator('[data-bitacora-turno="2"]')).toContainText(d2.texto);
  await expect(page.locator('[data-bitacora-turno="2"]')).toContainText('▼');
  // no revela la calidad de las decisiones
  expect(await page.getByRole('dialog').innerText()).not.toMatch(/recomendada|inadecuada|aceptable/i);
  await page.getByRole('button', { name: 'Cerrar la bitácora' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  observado = 'La bitácora vacía al inicio y con dos turnos después de decidir, sin revelar la calidad de las decisiones.';
});

test('CP-ST-06 CU-14 RN-31: un intento no aprobado no muestra el modelo adecuado ni las decisiones recomendadas; sí al aprobar', async () => {
  // intento 1: modelo equivocado y decisiones inadecuadas → fracasa
  await comenzar('CASCADA');
  for (let turno = 1; turno <= 6; turno++) {
    await boton(deTurno(turno, 'INADECUADA')).click();
    await expect(page.locator('[data-resultado-decision]')).toBeVisible();
    if (await page.locator('#aviso-fracaso').isVisible()) break;
    await page.locator('#btn-continuar').click();
  }
  await esperarResultado(page);
  await expect(page.locator('[data-retro=referencia-reservada]')).toBeVisible();
  await expect(page.locator('[data-modelo-referencia]')).toHaveCount(0);
  await expect(page.locator('[data-decisiones-referencia]')).toHaveCount(0);
  await expect(page.getByText(deTurno(1, 'RECOMENDADA').texto)).toHaveCount(0);
  // los errores sí se señalan
  await expect(page.locator('[data-turno-inadecuado]').first()).toContainText(deTurno(1, 'INADECUADA').texto);

  // intento 2: aprueba y aparece la referencia
  await page.locator('#retry-btn').click();
  await page.waitForURL(/\/intento\/\d+/);
  await page.locator('#btn-comenzar').waitFor();
  await comenzar();
  for (let turno = 1; turno <= 6; turno++) await decidir(deTurno(turno, 'RECOMENDADA'));
  await esperarResultado(page);
  await expect(page.locator('[data-retro=referencia-reservada]')).toHaveCount(0);
  await expect(page.locator('[data-modelo-referencia]')).toBeVisible();
  await expect(page.locator('[data-decisiones-referencia] li')).toHaveCount(6);
  void BACK;
  observado = 'Intento no aprobado: aviso de solución reservada y sin referencia; intento aprobado: modelo y seis decisiones recomendadas visibles.';
});
