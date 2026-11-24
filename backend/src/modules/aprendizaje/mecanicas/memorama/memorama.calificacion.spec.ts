import { MEMORAMA } from '../../../../../prisma/contenido/memorama';
import { calificarMemorama, memoramaTerminado } from './memorama.calificacion';

const caso = (paresEncontrados: number, intentosUsados: number, totalPares = 8, intentosMaximos = 20) => ({
  paresEncontrados,
  totalPares,
  intentosUsados,
  intentosMaximos,
});

describe('CU-15 RN-33: calificación del memorama', () => {
  it('todos los pares sin fallar ningún intento (8 intentos de 20) → 100', () => {
    expect(calificarMemorama(caso(8, 8))).toBe(100);
  });

  it('todos los pares usando todos los intentos → 80', () => {
    expect(calificarMemorama(caso(8, 20))).toBe(80);
  });

  it('ningún par encontrado → 0', () => {
    expect(calificarMemorama(caso(0, 20))).toBe(0);
  });

  it('caso intermedio a mano: 4 de 8 pares con los 20 intentos = 40 + 0 = 40', () => {
    expect(calificarMemorama(caso(4, 20))).toBe(40);
  });

  it('caso intermedio a mano: 8 pares con 14 intentos = 80 + 20·(6/12) = 90', () => {
    expect(calificarMemorama(caso(8, 14))).toBe(90);
  });

  it('truncado: 6 de 8 pares con 15 intentos = 60 + 20·(5/12) = 68.33 → 68', () => {
    expect(calificarMemorama(caso(6, 15))).toBe(68);
  });

  it('eficiencia acotada entre 0 y 1: menos intentos que pares no puede dar más de 100', () => {
    expect(calificarMemorama(caso(8, 3))).toBe(100);
    expect(calificarMemorama(caso(8, 25))).toBe(80);
  });

  it('un solo fallo (9 intentos) → 80 + 20·(11/12) = 98.33 → 98', () => {
    expect(calificarMemorama(caso(8, 9))).toBe(98);
  });

  it('sin margen de intentos (máximo = pares) no divide entre cero', () => {
    expect(calificarMemorama(caso(8, 8, 8, 8))).toBe(100);
    expect(calificarMemorama(caso(4, 8, 8, 8))).toBe(40);
  });

  it('siempre devuelve un entero entre 0 y 100', () => {
    for (let p = 0; p <= 8; p++) {
      for (let u = 0; u <= 22; u++) {
        const n = calificarMemorama(caso(p, u));
        expect(Number.isInteger(n)).toBe(true);
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe('CU-15: cuándo termina el juego', () => {
  it('termina al encontrar todos los pares', () => {
    expect(memoramaTerminado(caso(8, 11))).toBe(true);
  });
  it('FE1: termina al agotar los intentos aunque falten pares', () => {
    expect(memoramaTerminado(caso(5, 20))).toBe(true);
  });
  it('sigue mientras queden pares e intentos', () => {
    expect(memoramaTerminado(caso(5, 19))).toBe(false);
  });
});

describe('CU-15: contenido del seed', () => {
  it('8 pares con 20 intentos máximos', () => {
    expect(MEMORAMA.pares).toHaveLength(8);
    expect(MEMORAMA.intentosMaximos).toBe(20);
  });

  it('cada par tiene requerimiento, criterio y explicación; ningún texto se repite', () => {
    const textos = new Set<string>();
    for (const p of MEMORAMA.pares) {
      expect(p.requerimiento.length).toBeGreaterThan(20);
      expect(p.criterio.length).toBeGreaterThan(20);
      expect(p.explicacion.length).toBeGreaterThan(20);
      textos.add(p.requerimiento);
      textos.add(p.criterio);
    }
    expect(textos.size).toBe(16);
  });

  it('los criterios son verificables: usan el formato Dado / Cuando / Entonces', () => {
    for (const p of MEMORAMA.pares) {
      expect(p.criterio).toMatch(/^Dado .*cuando .*entonces /i);
    }
  });

  it('el criterio no repite las palabras largas de su requerimiento (emparejar exige entender)', () => {
    const largas = (t: string) =>
      new Set(
        t
          .toLowerCase()
          .normalize('NFD')
          .replace(/[̀-ͯ]/g, '')
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 9),
      );
    for (const p of MEMORAMA.pares) {
      const r = largas(p.requerimiento);
      const compartidas = [...largas(p.criterio)].filter((w) => r.has(w));
      expect(compartidas).toEqual([]);
    }
  });
});
