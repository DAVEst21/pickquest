import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { LadoCarta, Mecanica } from '@prisma/client';
import { mezclarDeterminista, semillaDeLista } from '../../../../common/orden/mezcla-determinista';
import {
  BorradorDto,
  ContenidoPublicoDto,
  Db,
  EvaluadorMecanica,
  PistaDto,
  ResultadoCalificacion,
  retoIdDeIntento,
} from '../tipos';
import { calificarMemorama, memoramaTerminado } from './memorama.calificacion';

export interface CartaVista {
  posicion: number;
  lado: LadoCarta;
  texto: string;
}

/**
 * CU-15 Memorama de requerimientos y criterios de aceptación (RF-22, RN-33, RN-31).
 *
 * El tablero (qué par y qué lado hay en cada posición) vive en CartaIntento y nunca viaja completo: el navegador solo
 * conoce el texto de las cartas que ya volteó o que ya forman par. Voltear una carta es una operación del servidor.
 */
@Injectable()
export class MemoramaEvaluador implements EvaluadorMecanica {
  readonly mecanica = Mecanica.MEMORAMA;

  /** Paso 2: al crear el intento se baraja el tablero con el id del intento como semilla (cambia en cada intento). */
  async alCrearIntento(db: Db, intentoId: number, retoId: number): Promise<void> {
    const pares = await db.parMemorama.findMany({ where: { retoId }, orderBy: { orden: 'asc' } });
    const cartas = pares.flatMap((p) => [
      { parId: p.id, lado: LadoCarta.REQUERIMIENTO },
      { parId: p.id, lado: LadoCarta.CRITERIO },
    ]);
    const barajadas = mezclarDeterminista(cartas, semillaDeLista(intentoId, 'memorama'));
    await db.cartaIntento.createMany({
      data: barajadas.map((c, posicion) => ({ intentoId, posicion, parId: c.parId, lado: c.lado })),
    });
    await db.respuestaMemorama.create({ data: { intentoId } });
  }

  private async cargarEstado(db: Db, intentoId: number) {
    const retoId = await retoIdDeIntento(db, intentoId);
    const memorama = await db.memorama.findUniqueOrThrow({ where: { retoId } });
    const pares = await db.parMemorama.findMany({ where: { retoId }, orderBy: { orden: 'asc' } });
    const cartas = await db.cartaIntento.findMany({ where: { intentoId }, orderBy: { posicion: 'asc' } });
    const respuesta = await db.respuestaMemorama.findUniqueOrThrow({ where: { intentoId } });
    const volteos = await db.volteoMemorama.findMany({ where: { intentoId }, orderBy: { numero: 'asc' } });

    const porId = new Map(pares.map((p) => [p.id, p]));
    const textoDe = (posicion: number): CartaVista => {
      const c = cartas[posicion];
      const par = porId.get(c.parId)!;
      return {
        posicion,
        lado: c.lado,
        texto: c.lado === LadoCarta.REQUERIMIENTO ? par.requerimiento : par.criterio,
      };
    };
    // Pares encontrados, en el orden en que se descubrieron.
    const encontrados = volteos.filter((v) => v.esPar).map((v) => cartas[v.posicionA].parId);
    const emparejadas = new Set(volteos.filter((v) => v.esPar).flatMap((v) => [v.posicionA, v.posicionB]));
    const terminado = memoramaTerminado({
      paresEncontrados: encontrados.length,
      totalPares: pares.length,
      intentosUsados: respuesta.intentosUsados,
      intentosMaximos: memorama.intentosMaximos,
    });
    return { retoId, memorama, pares, cartas, respuesta, volteos, porId, textoDe, encontrados, emparejadas, terminado };
  }

  async contenidoPublico(db: Db, retoId: number, intentoId: number): Promise<ContenidoPublicoDto> {
    const memorama = await db.memorama.findUniqueOrThrow({ where: { retoId } });
    const totalPares = await db.parMemorama.count({ where: { retoId } });
    void intentoId;
    // Sin textos, sin parId y sin qué carta es cuál: solo las dimensiones del tablero (RNF-SE-02).
    return { totalCartas: totalPares * 2, totalPares, intentosMaximos: memorama.intentosMaximos };
  }

  async borrador(db: Db, intentoId: number): Promise<BorradorDto> {
    const e = await this.cargarEstado(db, intentoId);
    const pendiente = e.respuesta.cartaPendiente;
    const ayuda = await db.usoAyuda.findUnique({ where: { intentoId }, select: { parId: true } });
    return {
      totalCartas: e.cartas.length,
      totalPares: e.pares.length,
      paresEncontrados: e.encontrados.length,
      intentosMaximos: e.memorama.intentosMaximos,
      intentosUsados: e.respuesta.intentosUsados,
      intentosRestantes: Math.max(0, e.memorama.intentosMaximos - e.respuesta.intentosUsados),
      terminado: e.terminado,
      // La carta que el estudiante ya volteó en el intento de turno actual (ya la vio, así que puede volver a mostrarse).
      cartaPendiente: pendiente === null ? null : e.textoDe(pendiente),
      // Solo las cartas ya emparejadas, agrupadas por par y sin el id del par.
      emparejadas: e.volteos
        .filter((v) => v.esPar)
        .map((v) => {
          const lados = [e.textoDe(v.posicionA), e.textoDe(v.posicionB)];
          return {
            requerimiento: lados.find((c) => c.lado === LadoCarta.REQUERIMIENTO)!,
            criterio: lados.find((c) => c.lado === LadoCarta.CRITERIO)!,
          };
        }),
      ayudaUsada: ayuda !== null,
    };
  }

  /** El memorama usa POST .../memorama/cartas/:posicion/voltear, no el borrador genérico. */
  async guardarBorrador(): Promise<void> {
    throw new BadRequestException(
      'Este reto es un memorama: usa el endpoint /memorama/cartas/:posicion/voltear',
    );
  }

  /**
   * Pasos 3 a 6. Primera carta: queda pendiente y no consume intento. Segunda carta: consume un intento y dice si
   * forman par. FE2: una carta ya emparejada o la misma carta pendiente → 400 sin consumir intento.
   */
  async voltear(db: Db, intentoId: number, posicion: number) {
    const e = await this.cargarEstado(db, intentoId);
    if (!Number.isInteger(posicion) || posicion < 0 || posicion >= e.cartas.length) {
      throw new BadRequestException(`La carta ${posicion} no existe: el tablero tiene ${e.cartas.length} cartas`);
    }
    if (e.terminado) {
      throw new ConflictException('El juego ya terminó: envía el intento para calificarlo');
    }
    if (e.emparejadas.has(posicion)) {
      throw new BadRequestException('Esa carta ya está emparejada: elige otra');
    }
    const pendiente = e.respuesta.cartaPendiente;
    if (pendiente === posicion) {
      throw new BadRequestException('Esa carta ya está volteada: elige otra');
    }

    if (pendiente === null) {
      await db.respuestaMemorama.update({ where: { intentoId }, data: { cartaPendiente: posicion } });
      return { momento: 'PRIMERA' as const, carta: e.textoDe(posicion) };
    }

    const esPar = e.cartas[pendiente].parId === e.cartas[posicion].parId;
    const intentosUsados = e.respuesta.intentosUsados + 1;
    await db.volteoMemorama.create({
      data: { intentoId, numero: intentosUsados, posicionA: pendiente, posicionB: posicion, esPar },
    });
    await db.respuestaMemorama.update({ where: { intentoId }, data: { cartaPendiente: null, intentosUsados } });
    const paresEncontrados = e.encontrados.length + (esPar ? 1 : 0);
    const intentosMaximos = e.memorama.intentosMaximos;
    return {
      momento: 'SEGUNDA' as const,
      primera: e.textoDe(pendiente),
      segunda: e.textoDe(posicion),
      esPar,
      paresEncontrados,
      totalPares: e.pares.length,
      intentosUsados,
      intentosRestantes: Math.max(0, intentosMaximos - intentosUsados),
      terminado: memoramaTerminado({ paresEncontrados, totalPares: e.pares.length, intentosUsados, intentosMaximos }),
    };
  }

  /** El juego debe haber terminado (todos los pares, o intentos agotados) para poder enviarlo. */
  async faltantes(db: Db, intentoId: number): Promise<string[]> {
    const e = await this.cargarEstado(db, intentoId);
    return e.terminado
      ? []
      : ['El memorama todavía no termina: encuentra todos los pares o agota los intentos'];
  }

  async calificar(db: Db, intentoId: number): Promise<ResultadoCalificacion> {
    const e = await this.cargarEstado(db, intentoId);
    const idsEncontrados = new Set(e.encontrados);
    return {
      porcentaje: calificarMemorama({
        paresEncontrados: e.encontrados.length,
        totalPares: e.pares.length,
        intentosUsados: e.respuesta.intentosUsados,
        intentosMaximos: e.memorama.intentosMaximos,
      }),
      retroalimentacion: {
        mecanica: this.mecanica,
        paresEncontrados: e.encontrados.length,
        totalPares: e.pares.length,
        paresFaltantes: e.pares.length - e.encontrados.length,
        intentosUsados: e.respuesta.intentosUsados,
        intentosMaximos: e.memorama.intentosMaximos,
        encontrados: e.pares
          .filter((p) => idsEncontrados.has(p.id))
          .map((p) => ({ requerimiento: p.requerimiento, criterio: p.criterio })),
        // Referencia (RN-31): los pares no encontrados con su explicación.
        noEncontrados: e.pares
          .filter((p) => !idsEncontrados.has(p.id))
          .map((p) => ({ requerimiento: p.requerimiento, criterio: p.criterio, explicacion: p.explicacion })),
      },
    };
  }

  /**
   * FA2: elige un par aún no encontrado y devuelve sus dos posiciones con su texto. No consume intento. Se prefiere un
   * par distinto del que tiene la carta pendiente para no darle la pareja de una carta que ya voltearon.
   */
  async aplicarAyuda(db: Db, intentoId: number): Promise<PistaDto> {
    const e = await this.cargarEstado(db, intentoId);
    if (e.terminado) {
      throw new BadRequestException('El juego ya terminó: no hay pares por revelar');
    }
    const faltantes = e.pares.filter((p) => !e.encontrados.includes(p.id));
    const pendiente = e.respuesta.cartaPendiente;
    const parPendiente = pendiente === null ? null : e.cartas[pendiente].parId;
    const elegido = faltantes.find((p) => p.id !== parPendiente) ?? faltantes[0];
    const cartas = e.cartas
      .filter((c) => c.parId === elegido.id)
      .map((c) => e.textoDe(c.posicion));
    return { tipo: 'PAR_REVELADO', parId: elegido.id, cartas };
  }
}
