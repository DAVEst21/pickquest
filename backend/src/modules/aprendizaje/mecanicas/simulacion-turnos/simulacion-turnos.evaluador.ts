import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { Mecanica, ModeloCicloVida } from '@prisma/client';
import { ordenarParaIntento } from '../../../../common/orden/mezcla-determinista';
import {
  BorradorDto,
  ContenidoPublicoDto,
  Db,
  EvaluadorMecanica,
  PistaDto,
  ResultadoCalificacion,
  retoIdDeIntento,
} from '../tipos';
import {
  aplicarDeltas,
  Calidad,
  calificarSimulacion,
  cambioDeIndicadores,
  faltantesSimulacion,
  Indicadores,
  proyectoFracasado,
} from './simulacion-turnos.calificacion';

/** Turno que se le presenta al estudiante: evento y decisiones SIN calidad, deltas ni consecuencias (RNF-SE-02). */
export interface TurnoPublico {
  numero: number;
  titulo: string;
  descripcion: string;
  decisiones: { id: number; texto: string; descartada: boolean }[];
}

/**
 * CU-14 Dirigir un proyecto en una simulación por turnos (RF-21, RN-32, RN-31).
 *
 * La simulación la conduce el servidor turno por turno, igual que el diálogo de CU-01: el navegador solo recibe el
 * evento actual y el texto de las decisiones (en un orden que depende del intento); la calidad de cada decisión, sus
 * efectos, el modelo adecuado y las explicaciones se quedan en el servidor hasta que RN-31 lo permite.
 */
@Injectable()
export class SimulacionTurnosEvaluador implements EvaluadorMecanica {
  readonly mecanica = Mecanica.SIMULACION_TURNOS;

  private async proyecto(db: Db, retoId: number) {
    return db.proyectoSimulado.findUniqueOrThrow({ where: { retoId } });
  }

  private async eventos(db: Db, retoId: number) {
    return db.eventoTurno.findMany({
      where: { retoId },
      orderBy: { numero: 'asc' },
      include: { decisiones: { orderBy: { orden: 'asc' } } },
    });
  }

  private iniciales(p: { presupuestoInicial: number; tiempoInicial: number; satisfaccionInicial: number }): Indicadores {
    return { presupuesto: p.presupuestoInicial, tiempo: p.tiempoInicial, satisfaccion: p.satisfaccionInicial };
  }

  /** CU-14, paso 2: al crear el intento se inicializan los indicadores con los valores del proyecto. */
  async alCrearIntento(db: Db, intentoId: number, retoId: number): Promise<void> {
    const p = await this.proyecto(db, retoId);
    await db.respuestaSimulacion.create({ data: { intentoId, ...this.iniciales(p) } });
  }

  async contenidoPublico(db: Db, retoId: number, intentoId: number): Promise<ContenidoPublicoDto> {
    const p = await this.proyecto(db, retoId);
    const eventos = await this.eventos(db, retoId);
    // Sin modelo adecuado ni explicaciones. Los modelos se mezclan por intento para que el adecuado no vaya siempre igual.
    return {
      nombreProyecto: p.nombreProyecto,
      contexto: p.contexto,
      totalTurnos: eventos.length,
      indicadoresIniciales: this.iniciales(p),
      modelos: ordenarParaIntento(Object.values(ModeloCicloVida), intentoId, 'modelos-simulacion'),
    };
  }

  /** Estado completo del intento (modelo, indicadores, turnos, bitácora). Lo comparten el borrador y las acciones. */
  private async cargarEstado(db: Db, intentoId: number) {
    const retoId = await retoIdDeIntento(db, intentoId);
    const p = await this.proyecto(db, retoId);
    const eventos = await this.eventos(db, retoId);
    const respuesta = await db.respuestaSimulacion.findUniqueOrThrow({ where: { intentoId } });
    const tomadas = await db.decisionTomada.findMany({
      where: { intentoId },
      orderBy: { turno: 'asc' },
      include: { decision: { include: { evento: true } } },
    });
    const ayuda = await db.usoAyuda.findUnique({ where: { intentoId }, select: { decisionId: true } });
    const terminado = respuesta.fracasado || tomadas.length >= eventos.length;
    const turnoActual = terminado ? null : tomadas.length + 1;
    return { retoId, p, eventos, respuesta, tomadas, terminado, turnoActual, descartadaId: ayuda?.decisionId ?? null };
  }

  private turnoPublico(
    intentoId: number,
    evento: Awaited<ReturnType<SimulacionTurnosEvaluador['eventos']>>[number],
    descartadaId: number | null,
  ): TurnoPublico {
    return {
      numero: evento.numero,
      titulo: evento.titulo,
      descripcion: evento.descripcion,
      // Las decisiones se mezclan por intento y por turno: la recomendada no va siempre en la misma posición.
      decisiones: ordenarParaIntento(evento.decisiones, intentoId, `simulacion:turno${evento.numero}`).map((d) => ({
        id: d.id,
        texto: d.texto,
        descartada: d.id === descartadaId,
      })),
    };
  }

  async borrador(db: Db, intentoId: number): Promise<BorradorDto> {
    const e = await this.cargarEstado(db, intentoId);
    const inicial = this.iniciales(e.p);
    // FA4: bitácora. Por turno: el evento, la decisión tomada, su consecuencia y los indicadores después de aplicarla.
    const bitacora = e.tomadas.map((t, i) => {
      const antes = i === 0 ? inicial : this.indicadoresDe(e.tomadas[i - 1]);
      const despues = this.indicadoresDe(t);
      return {
        turno: t.turno,
        evento: { titulo: t.decision.evento.titulo, descripcion: t.decision.evento.descripcion },
        decision: t.decision.texto,
        consecuencia: t.decision.consecuencia,
        indicadores: despues,
        cambio: cambioDeIndicadores(antes, despues),
      };
    });
    const evento = e.turnoActual === null ? null : e.eventos[e.turnoActual - 1];
    return {
      modeloElegido: e.respuesta.modeloElegido,
      indicadores: {
        presupuesto: e.respuesta.presupuesto,
        tiempo: e.respuesta.tiempo,
        satisfaccion: e.respuesta.satisfaccion,
      },
      turnosJugados: e.tomadas.length,
      totalTurnos: e.eventos.length,
      fracasado: e.respuesta.fracasado,
      terminado: e.terminado,
      turnoActual: evento ? this.turnoPublico(intentoId, evento, e.descartadaId) : null,
      bitacora,
    };
  }

  private indicadoresDe(t: { presupuesto: number; tiempo: number; satisfaccion: number }): Indicadores {
    return { presupuesto: t.presupuesto, tiempo: t.tiempo, satisfaccion: t.satisfaccion };
  }

  /** La simulación usa POST .../simulacion/modelo y .../simulacion/decisiones, no el borrador genérico. */
  async guardarBorrador(): Promise<void> {
    throw new BadRequestException(
      'Este reto es una simulación por turnos: usa los endpoints /simulacion/modelo y /simulacion/decisiones',
    );
  }

  /** Paso 3: el modelo solo se acepta antes de la primera decisión (las decisiones no se deshacen, FE2). */
  async registrarModelo(db: Db, intentoId: number, modelo: ModeloCicloVida): Promise<BorradorDto> {
    const turnosJugados = await db.decisionTomada.count({ where: { intentoId } });
    if (turnosJugados > 0) {
      throw new ConflictException('El modelo ya no se puede cambiar: ya tomaste decisiones y no se pueden deshacer');
    }
    await db.respuestaSimulacion.update({ where: { intentoId }, data: { modeloElegido: modelo } });
    return this.borrador(db, intentoId);
  }

  /**
   * Pasos 4 a 6: registra la decisión del turno actual, aplica sus efectos y devuelve la consecuencia, el cambio de
   * cada indicador y el siguiente turno. FE1: un indicador en cero termina la simulación. FE2: un turno cerrado → 409.
   */
  async registrarDecision(db: Db, intentoId: number, decisionId: number) {
    const e = await this.cargarEstado(db, intentoId);
    if (e.respuesta.modeloElegido === null) {
      throw new BadRequestException('Primero elige el modelo de ciclo de vida');
    }
    const decision = await db.decisionTurno.findUnique({ where: { id: decisionId }, include: { evento: true } });
    if (!decision || decision.evento.retoId !== e.retoId) {
      throw new BadRequestException('Esa decisión no pertenece a este reto');
    }
    // FE2: las decisiones de un turno cerrado (o de una simulación ya terminada) no se pueden cambiar.
    if (e.turnoActual === null || decision.evento.numero < e.turnoActual) {
      throw new ConflictException(
        'Ese turno ya está cerrado: las decisiones tomadas no se pueden deshacer. Continúa en el turno actual.',
      );
    }
    if (decision.evento.numero > e.turnoActual) {
      throw new BadRequestException('Esa decisión no corresponde al turno actual');
    }
    if (decision.id === e.descartadaId) {
      throw new BadRequestException('Esa decisión fue descartada por la ayuda: elige otra');
    }

    const antes: Indicadores = {
      presupuesto: e.respuesta.presupuesto,
      tiempo: e.respuesta.tiempo,
      satisfaccion: e.respuesta.satisfaccion,
    };
    const despues = aplicarDeltas(antes, decision);
    const fracasado = proyectoFracasado(despues);
    await db.decisionTomada.create({ data: { intentoId, turno: e.turnoActual, decisionId, ...despues } });
    await db.respuestaSimulacion.update({ where: { intentoId }, data: { ...despues, fracasado } });

    const terminado = fracasado || e.turnoActual >= e.eventos.length;
    const siguiente = terminado ? null : e.eventos[e.turnoActual];
    return {
      turno: e.turnoActual,
      decision: { id: decision.id, texto: decision.texto },
      consecuencia: decision.consecuencia,
      cambio: cambioDeIndicadores(antes, despues),
      indicadores: despues,
      fracasado,
      terminado,
      turnosJugados: e.turnoActual,
      totalTurnos: e.eventos.length,
      siguienteTurno: siguiente ? this.turnoPublico(intentoId, siguiente, e.descartadaId) : null,
    };
  }

  async faltantes(db: Db, intentoId: number): Promise<string[]> {
    const e = await this.cargarEstado(db, intentoId);
    return faltantesSimulacion(e.respuesta.modeloElegido, e.tomadas.length, e.eventos.length, e.respuesta.fracasado);
  }

  async calificar(db: Db, intentoId: number): Promise<ResultadoCalificacion> {
    const e = await this.cargarEstado(db, intentoId);
    const porTurno = new Map(e.tomadas.map((t) => [t.turno, t]));
    // Un turno no jugado por fracaso cuenta como decisión inadecuada (valor 0).
    const calidades: (Calidad | null)[] = e.eventos.map((ev) => porTurno.get(ev.numero)?.decision.calidad ?? null);
    const finales: Indicadores = {
      presupuesto: e.respuesta.presupuesto,
      tiempo: e.respuesta.tiempo,
      satisfaccion: e.respuesta.satisfaccion,
    };
    return {
      porcentaje: calificarSimulacion({
        modeloElegido: e.respuesta.modeloElegido,
        modeloAdecuado: e.p.modeloAdecuado,
        calidades,
        finales,
      }),
      retroalimentacion: {
        mecanica: this.mecanica,
        nombreProyecto: e.p.nombreProyecto,
        modeloElegido: e.respuesta.modeloElegido,
        indicadores: finales,
        fracasado: e.respuesta.fracasado,
        turnosJugados: e.tomadas.length,
        totalTurnos: e.eventos.length,
        // Errores (siempre visibles): solo el número de turno y la decisión tomada.
        turnosInadecuados: e.eventos.flatMap((ev) => {
          const t = porTurno.get(ev.numero);
          return t && t.decision.calidad === 'INADECUADA'
            ? [{ turno: ev.numero, evento: ev.titulo, decision: t.decision.texto }]
            : [];
        }),
        // Referencia (RN-31): se recorta mientras el estudiante todavía no puede verla.
        modeloAdecuado: e.p.modeloAdecuado,
        modeloAcertado: e.respuesta.modeloElegido === e.p.modeloAdecuado,
        explicacionModelo: e.p.explicacionModelo,
        decisionesRecomendadas: e.eventos.map((ev) => {
          const recomendada = ev.decisiones.find((d) => d.calidad === 'RECOMENDADA');
          const tomada = porTurno.get(ev.numero);
          return {
            turno: ev.numero,
            evento: ev.titulo,
            recomendada: recomendada?.texto ?? null,
            explicacion: recomendada?.explicacion ?? null,
            tuDecision: tomada?.decision.texto ?? null,
            tuCalidad: tomada?.decision.calidad ?? null,
            explicacionTuDecision: tomada?.decision.explicacion ?? null,
          };
        }),
      },
    };
  }

  /** FA2: descarta una decisión INADECUADA del turno actual (la ayuda es de una sola vez por intento). */
  async aplicarAyuda(db: Db, intentoId: number): Promise<PistaDto> {
    const e = await this.cargarEstado(db, intentoId);
    if (e.turnoActual === null) {
      throw new BadRequestException('La simulación ya terminó: no hay un turno en el que usar la ayuda');
    }
    const evento = e.eventos[e.turnoActual - 1];
    const descartable = evento.decisiones.find((d) => d.calidad === 'INADECUADA' && d.id !== e.descartadaId);
    if (!descartable) {
      throw new ConflictException('Este turno no tiene decisiones que se puedan descartar');
    }
    return { tipo: 'DECISION_DESCARTADA', decisionId: descartable.id, turno: e.turnoActual };
  }
}
