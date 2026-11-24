import { SIMULACION_TURNOS } from '../../../../../prisma/contenido/simulacion-turnos';
import { mezclarDeterminista, ordenarParaIntento, semillaDeLista } from '../../../../common/orden/mezcla-determinista';
import {
  aplicarDeltas,
  Calidad,
  calificarSimulacion,
  cambioDeIndicadores,
  faltantesSimulacion,
  Indicadores,
  proyectoFracasado,
  valorDobleDeDecision,
} from './simulacion-turnos.calificacion';

const ind = (presupuesto: number, tiempo: number, satisfaccion: number): Indicadores => ({ presupuesto, tiempo, satisfaccion });
const repetir = (c: Calidad | null, n: number): (Calidad | null)[] => Array.from({ length: n }, () => c);

describe('CU-14 RN-32: calificación de la simulación por turnos', () => {
  it('caso perfecto: modelo adecuado, todas recomendadas e indicadores en 100 → 100', () => {
    expect(
      calificarSimulacion({
        modeloElegido: 'AGIL',
        modeloAdecuado: 'AGIL',
        calidades: repetir('RECOMENDADA', 6),
        finales: ind(100, 100, 100),
      }),
    ).toBe(100);
  });

  it('caso en cero: modelo equivocado, todas inadecuadas e indicadores en 0 → 0', () => {
    expect(
      calificarSimulacion({
        modeloElegido: 'CASCADA',
        modeloAdecuado: 'AGIL',
        calidades: repetir('INADECUADA', 6),
        finales: ind(0, 0, 0),
      }),
    ).toBe(0);
  });

  it('caso intermedio calculado a mano: 20 + 50·(3·1 + 2·0.5 + 0)/6 + 30·210/300 = 74.33 → 74', () => {
    // modelo adecuado = 20; decisiones: (3 + 1 + 0) / 6 = 0.6667 → 33.33; indicadores 60+70+80 = 210 → 21
    const calidades: Calidad[] = ['RECOMENDADA', 'RECOMENDADA', 'RECOMENDADA', 'ACEPTABLE', 'ACEPTABLE', 'INADECUADA'];
    expect(
      calificarSimulacion({ modeloElegido: 'AGIL', modeloAdecuado: 'AGIL', calidades, finales: ind(60, 70, 80) }),
    ).toBe(74);
  });

  it('el modelo equivocado resta exactamente los 20 puntos del modelo', () => {
    const base = { modeloAdecuado: 'AGIL', calidades: repetir('ACEPTABLE', 4), finales: ind(50, 50, 50) };
    const bien = calificarSimulacion({ ...base, modeloElegido: 'AGIL' });
    const mal = calificarSimulacion({ ...base, modeloElegido: 'ESPIRAL' });
    expect(bien - mal).toBe(20);
    expect(calificarSimulacion({ ...base, modeloElegido: null })).toBe(mal);
  });

  it('FE1 fracaso: los turnos no jugados cuentan como inadecuados (valor 0) y el indicador en 0 pesa en el estado final', () => {
    // 2 turnos jugados (RECOMENDADA, INADECUADA) y 4 sin jugar. 20 + 50·(1+0)/6 + 30·(0+40+50)/300 = 20 + 8.33 + 9 = 37.33
    const calidades: (Calidad | null)[] = ['RECOMENDADA', 'INADECUADA', null, null, null, null];
    expect(
      calificarSimulacion({ modeloElegido: 'AGIL', modeloAdecuado: 'AGIL', calidades, finales: ind(0, 40, 50) }),
    ).toBe(37);
  });

  it('el promedio de las decisiones se calcula sobre TODOS los turnos, no solo sobre los jugados', () => {
    const jugadosTodos = calificarSimulacion({
      modeloElegido: 'AGIL',
      modeloAdecuado: 'AGIL',
      calidades: ['RECOMENDADA', 'RECOMENDADA', 'RECOMENDADA'],
      finales: ind(50, 50, 50),
    });
    const fracaso = calificarSimulacion({
      modeloElegido: 'AGIL',
      modeloAdecuado: 'AGIL',
      calidades: ['RECOMENDADA', null, null],
      finales: ind(50, 50, 50),
    });
    expect(jugadosTodos).toBe(20 + 50 + 15);
    expect(fracaso).toBe(51); // 20 + 50/3 + 15 = 51.67 → el total se trunca a 51
  });

  it('siempre devuelve un entero entre 0 y 100', () => {
    for (const c of ['RECOMENDADA', 'ACEPTABLE', 'INADECUADA'] as Calidad[]) {
      const p = calificarSimulacion({ modeloElegido: 'AGIL', modeloAdecuado: 'AGIL', calidades: repetir(c, 7), finales: ind(33, 71, 99) });
      expect(Number.isInteger(p)).toBe(true);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(100);
    }
  });

  it('valor de la decisión: RECOMENDADA 1, ACEPTABLE 0.5, INADECUADA 0, no jugada 0 (en dobles)', () => {
    expect(valorDobleDeDecision('RECOMENDADA')).toBe(2);
    expect(valorDobleDeDecision('ACEPTABLE')).toBe(1);
    expect(valorDobleDeDecision('INADECUADA')).toBe(0);
    expect(valorDobleDeDecision(null)).toBe(0);
  });
});

describe('CU-14: aplicación y acotamiento de los efectos', () => {
  const efecto = (p: number, t: number, s: number) => ({ deltaPresupuesto: p, deltaTiempo: t, deltaSatisfaccion: s });

  it('suma el efecto a cada indicador', () => {
    expect(aplicarDeltas(ind(60, 60, 60), efecto(3, -8, 10))).toEqual(ind(63, 52, 70));
  });

  it('acota cada indicador entre 0 y 100', () => {
    expect(aplicarDeltas(ind(95, 5, 50), efecto(20, -30, 0))).toEqual(ind(100, 0, 50));
    expect(aplicarDeltas(ind(1, 99, 0), efecto(-5, 5, -22))).toEqual(ind(0, 100, 0));
  });

  it('FE1: el proyecto fracasa cuando cualquier indicador llega a cero', () => {
    expect(proyectoFracasado(ind(10, 10, 10))).toBe(false);
    expect(proyectoFracasado(ind(0, 50, 50))).toBe(true);
    expect(proyectoFracasado(ind(50, 0, 50))).toBe(true);
    expect(proyectoFracasado(ind(50, 50, 0))).toBe(true);
  });

  it('el cambio mostrado es el cambio real, ya acotado', () => {
    const antes = ind(95, 5, 50);
    const despues = aplicarDeltas(antes, efecto(20, -30, -8));
    expect(cambioDeIndicadores(antes, despues)).toEqual(ind(5, -5, -8));
  });
});

describe('CU-14: faltantes para enviar', () => {
  it('sin modelo y con turnos pendientes', () => {
    expect(faltantesSimulacion(null, 2, 6, false)).toEqual([
      'Falta elegir el modelo de ciclo de vida',
      'Faltan 4 turnos por decidir',
    ]);
  });
  it('con modelo y todos los turnos jugados no falta nada', () => {
    expect(faltantesSimulacion('AGIL', 6, 6, false)).toEqual([]);
  });
  it('un fracaso termina la simulación aunque queden turnos', () => {
    expect(faltantesSimulacion('AGIL', 3, 6, true)).toEqual([]);
  });
  it('singular cuando falta un solo turno', () => {
    expect(faltantesSimulacion('AGIL', 5, 6, false)).toEqual(['Falta 1 turno por decidir']);
  });
});

describe('CU-14: contenido del seed (calibración y estructura)', () => {
  const eventos = SIMULACION_TURNOS.eventos;

  it('tiene 6 turnos, cada uno con 3 o 4 decisiones, exactamente 1 recomendada y al menos 1 inadecuada', () => {
    expect(eventos).toHaveLength(6);
    for (const e of eventos) {
      expect(e.decisiones.length).toBeGreaterThanOrEqual(3);
      expect(e.decisiones.length).toBeLessThanOrEqual(4);
      expect(e.decisiones.filter((d) => d.calidad === 'RECOMENDADA')).toHaveLength(1);
      expect(e.decisiones.filter((d) => d.calidad === 'INADECUADA').length).toBeGreaterThanOrEqual(1);
    }
  });

  it('jugar todas las recomendadas termina con un promedio de indicadores ≥ 70', () => {
    let actual = ind(SIMULACION_TURNOS.presupuestoInicial, SIMULACION_TURNOS.tiempoInicial, SIMULACION_TURNOS.satisfaccionInicial);
    for (const e of eventos) {
      actual = aplicarDeltas(actual, e.decisiones.find((d) => d.calidad === 'RECOMENDADA')!);
      expect(proyectoFracasado(actual)).toBe(false);
    }
    expect((actual.presupuesto + actual.tiempo + actual.satisfaccion) / 3).toBeGreaterThanOrEqual(70);
  });

  it('elegir siempre las inadecuadas lleva un indicador a 0 antes del turno 6', () => {
    let actual = ind(SIMULACION_TURNOS.presupuestoInicial, SIMULACION_TURNOS.tiempoInicial, SIMULACION_TURNOS.satisfaccionInicial);
    let turnoDelFracaso: number | null = null;
    eventos.forEach((e, i) => {
      if (turnoDelFracaso !== null) return;
      actual = aplicarDeltas(actual, e.decisiones.find((d) => d.calidad === 'INADECUADA')!);
      if (proyectoFracasado(actual)) turnoDelFracaso = i + 1;
    });
    expect(turnoDelFracaso).not.toBeNull();
    expect(turnoDelFracaso!).toBeLessThan(6);
  });

  it('la jugada perfecta obtiene 100 de las decisiones y supera el 80 % de aprobación', () => {
    const calidades = eventos.map(() => 'RECOMENDADA' as Calidad);
    const finales = eventos.reduce(
      (acc, e) => aplicarDeltas(acc, e.decisiones.find((d) => d.calidad === 'RECOMENDADA')!),
      ind(60, 60, 60),
    );
    const p = calificarSimulacion({
      modeloElegido: SIMULACION_TURNOS.modeloAdecuado,
      modeloAdecuado: SIMULACION_TURNOS.modeloAdecuado,
      calidades,
      finales,
    });
    expect(p).toBeGreaterThanOrEqual(80);
  });
});

describe('Barajado determinista (CU-14 y CU-15)', () => {
  const lista = Array.from({ length: 12 }, (_, i) => i + 1);

  it('el mismo intento produce siempre el mismo orden', () => {
    expect(ordenarParaIntento(lista, 7, 'simulacion:turno1')).toEqual(ordenarParaIntento(lista, 7, 'simulacion:turno1'));
    expect(mezclarDeterminista(lista, semillaDeLista(7, 'memorama'))).toEqual(
      mezclarDeterminista(lista, semillaDeLista(7, 'memorama')),
    );
  });

  it('otro intento produce otro orden', () => {
    expect(ordenarParaIntento(lista, 7, 'simulacion:turno1')).not.toEqual(ordenarParaIntento(lista, 8, 'simulacion:turno1'));
    expect(mezclarDeterminista(lista, semillaDeLista(7, 'memorama'))).not.toEqual(
      mezclarDeterminista(lista, semillaDeLista(8, 'memorama')),
    );
  });

  it('conserva los mismos elementos (solo cambia el orden)', () => {
    expect([...ordenarParaIntento(lista, 3, 'x')].sort((a, b) => a - b)).toEqual(lista);
  });
});
