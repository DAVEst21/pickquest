import { porcentajeEntero } from '../calificacion.util';

/**
 * CU-14 Simulación de gestión por turnos (RF-21, RN-32). Funciones puras.
 *
 * RN-32: 20 × (modelo elegido == modelo adecuado)
 *      + 50 × promedio, sobre TODOS los turnos, del valor de la decisión
 *             (RECOMENDADA = 1, ACEPTABLE = 0.5, INADECUADA = 0; turno no jugado por fracaso = 0)
 *      + 30 × (presupuesto + tiempo + satisfacción finales) ÷ 300
 * Se trunca y se acota entre 0 y 100.
 */
export type Calidad = 'RECOMENDADA' | 'ACEPTABLE' | 'INADECUADA';

export interface Indicadores {
  presupuesto: number;
  tiempo: number;
  satisfaccion: number;
}

export interface Deltas {
  deltaPresupuesto: number;
  deltaTiempo: number;
  deltaSatisfaccion: number;
}

export const INDICADOR_MINIMO = 0;
export const INDICADOR_MAXIMO = 100;

/** Acota un indicador entre 0 y 100. */
export const acotarIndicador = (valor: number): number =>
  Math.max(INDICADOR_MINIMO, Math.min(INDICADOR_MAXIMO, valor));

/** Aplica el efecto de una decisión acotando cada indicador entre 0 y 100. */
export function aplicarDeltas(actual: Indicadores, d: Deltas): Indicadores {
  return {
    presupuesto: acotarIndicador(actual.presupuesto + d.deltaPresupuesto),
    tiempo: acotarIndicador(actual.tiempo + d.deltaTiempo),
    satisfaccion: acotarIndicador(actual.satisfaccion + d.deltaSatisfaccion),
  };
}

/** FE1: el proyecto fracasa cuando algún indicador llega a cero. */
export const proyectoFracasado = (i: Indicadores): boolean =>
  i.presupuesto <= INDICADOR_MINIMO || i.tiempo <= INDICADOR_MINIMO || i.satisfaccion <= INDICADOR_MINIMO;

/** Cambio real de cada indicador entre dos estados (después de acotar). */
export function cambioDeIndicadores(antes: Indicadores, despues: Indicadores): Indicadores {
  return {
    presupuesto: despues.presupuesto - antes.presupuesto,
    tiempo: despues.tiempo - antes.tiempo,
    satisfaccion: despues.satisfaccion - antes.satisfaccion,
  };
}

/** Valor de una decisión multiplicado por 2 (RECOMENDADA = 2, ACEPTABLE = 1, INADECUADA = 0), para no usar decimales. */
export function valorDobleDeDecision(calidad: Calidad | null): number {
  if (calidad === 'RECOMENDADA') return 2;
  if (calidad === 'ACEPTABLE') return 1;
  return 0;
}

export interface EntradaSimulacion {
  modeloElegido: string | null;
  modeloAdecuado: string;
  /** Una entrada por TURNO del proyecto; null = turno no jugado (fracaso). */
  calidades: (Calidad | null)[];
  finales: Indicadores;
}

/**
 * RN-32 con numeradores enteros sobre el denominador común 10 × N:
 *   20 → 200·N · modelo / (10·N);  50·Σv/N con v∈{0,.5,1} → 250·Σ(2v) / (10·N);  30·(p+t+s)/300 → (p+t+s)·N / (10·N).
 */
export function calificarSimulacion(e: EntradaSimulacion): number {
  const turnos = e.calidades.length;
  if (turnos === 0) return 0;
  const modeloOk = e.modeloElegido !== null && e.modeloElegido === e.modeloAdecuado ? 1 : 0;
  const sumaDoble = e.calidades.reduce((suma, c) => suma + valorDobleDeDecision(c), 0);
  const indicadores = e.finales.presupuesto + e.finales.tiempo + e.finales.satisfaccion;
  const numerador = 200 * turnos * modeloOk + 250 * sumaDoble + indicadores * turnos;
  return porcentajeEntero(numerador, 10 * turnos);
}

/** FE: qué falta para enviar: el modelo, o turnos sin decidir mientras el proyecto no haya fracasado. */
export function faltantesSimulacion(
  modeloElegido: string | null,
  turnosJugados: number,
  totalTurnos: number,
  fracasado: boolean,
): string[] {
  const faltantes: string[] = [];
  if (modeloElegido === null) faltantes.push('Falta elegir el modelo de ciclo de vida');
  const pendientes = totalTurnos - turnosJugados;
  if (!fracasado && pendientes > 0) {
    faltantes.push(pendientes === 1 ? 'Falta 1 turno por decidir' : `Faltan ${pendientes} turnos por decidir`);
  }
  return faltantes;
}
