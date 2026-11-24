import { porcentajeEntero } from '../calificacion.util';

/**
 * CU-15 Memorama de requerimientos y criterios de aceptación (RF-22, RN-33). Funciones puras.
 *
 * RN-33: 80 × paresEncontrados ÷ totalPares
 *      + 20 × clamp((intentosMaximos − intentosUsados) ÷ (intentosMaximos − totalPares), 0, 1)
 * Un intento consiste en voltear dos cartas. Se trunca y se acota entre 0 y 100.
 */
export interface EntradaMemorama {
  paresEncontrados: number;
  totalPares: number;
  intentosUsados: number;
  intentosMaximos: number;
}

/**
 * Con numeradores enteros sobre el denominador común T × D (D = intentosMaximos − totalPares):
 *   80·P/T → 80·P·D;   20·clamp((M−U)/D, 0, 1) → 20·T·clamp(M−U, 0, D).
 * Si D ≤ 0 (no hay margen de intentos) el término de eficiencia vale 0 salvo que se haya acertado todo.
 */
export function calificarMemorama(e: EntradaMemorama): number {
  const { paresEncontrados: P, totalPares: T, intentosUsados: U, intentosMaximos: M } = e;
  if (T <= 0) return 0;
  const D = M - T;
  if (D <= 0) {
    return porcentajeEntero(80 * P + (P >= T ? 20 * T : 0), T);
  }
  const sobrantes = Math.max(0, Math.min(D, M - U));
  return porcentajeEntero(80 * P * D + 20 * T * sobrantes, T * D);
}

/** El juego termina al encontrar todos los pares o al agotar los intentos (FE1). */
export function memoramaTerminado(e: EntradaMemorama): boolean {
  return e.paresEncontrados >= e.totalPares || e.intentosUsados >= e.intentosMaximos;
}
