import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/common/prisma/prisma.service';
import {
  auth,
  borrarEstudiantes,
  clavesDe,
  crearApp,
  EstudiantePrueba,
  http,
  idPocion,
  iniciarIntento,
  nuevoEstudiante,
} from './ayudas-e2e';
import { aprobarAnteriores, retoPorMecanica } from './ayudas-sprint3';

jest.setTimeout(300000);

/**
 * CU-15 Emparejar requerimientos con sus criterios de aceptación en un memorama (RF-22, RN-33, RN-31).
 * Cada caso cita su flujo: FN (normal), FA2 (ayuda), FA3 (retomar), FE1 (intentos agotados) y FE2 (carta no válida).
 */
describe('CU-15: memorama de requerimientos y criterios (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let reto: { id: number };
  let pares: { id: number; requerimiento: string; criterio: string; explicacion: string }[];
  const creados: number[] = [];

  const preparar = async (): Promise<{ e: EstudiantePrueba; intento: any; base: string }> => {
    const e = await nuevoEstudiante(app, prisma);
    creados.push(e.id);
    await aprobarAnteriores(app, prisma, e, reto.id);
    const intento = await iniciarIntento(app, e, reto.id);
    return { e, intento, base: `/intentos/${intento.intentoId}` };
  };
  /** Estudiante que ya llegó al reto y un intento nuevo: reutilizable para varios intentos del mismo estudiante. */
  const alumnoListo = async () => {
    const e = await nuevoEstudiante(app, prisma);
    creados.push(e.id);
    await aprobarAnteriores(app, prisma, e, reto.id);
    return e;
  };
  const nuevoIntento = async (e: EstudiantePrueba) => {
    const intento = await iniciarIntento(app, e, reto.id);
    return { intento, base: `/intentos/${intento.intentoId}` };
  };
  const voltear = (e: EstudiantePrueba, base: string, posicion: number) =>
    http(app).post(`${base}/memorama/cartas/${posicion}/voltear`).set(auth(e));
  const enviar = (e: EstudiantePrueba, base: string) => http(app).post(`${base}/enviar`).set(auth(e));
  const obtener = async (e: EstudiantePrueba, base: string) => (await http(app).get(base).set(auth(e)).expect(200)).body;
  const tablero = (intentoId: number) =>
    prisma.cartaIntento.findMany({ where: { intentoId }, orderBy: { posicion: 'asc' } });
  const ayuda = async (e: EstudiantePrueba, base: string, estado: number) =>
    http(app).post(`${base}/ayuda`).set(auth(e)).send({ objetoId: await idPocion(prisma) }).expect(estado);

  /** Posiciones de cada par en el tablero de un intento. */
  const posiciones = async (intentoId: number) => {
    const porPar = new Map<number, number[]>();
    (await tablero(intentoId)).forEach((c) => porPar.set(c.parId, [...(porPar.get(c.parId) ?? []), c.posicion]));
    return porPar;
  };
  const jugarTodosLosPares = async (e: EstudiantePrueba, base: string, intentoId: number) => {
    for (const [, [a, b]] of await posiciones(intentoId)) {
      await voltear(e, base, a).expect(200);
      await voltear(e, base, b).expect(200);
    }
  };
  /** Gasta los 20 intentos volteando dos cartas que no forman par. */
  const agotarIntentos = async (e: EstudiantePrueba, base: string, intentoId: number, cuantos = 20) => {
    const cartas = await tablero(intentoId);
    const otra = cartas.find((c) => c.parId !== cartas[0].parId)!.posicion;
    let ultimo: any;
    for (let i = 0; i < cuantos; i++) {
      await voltear(e, base, 0).expect(200);
      ultimo = (await voltear(e, base, otra).expect(200)).body;
    }
    return ultimo;
  };

  beforeAll(async () => {
    ({ app, prisma } = await crearApp());
    reto = await retoPorMecanica(prisma, 'MEMORAMA');
    pares = await prisma.parMemorama.findMany({ where: { retoId: reto.id }, orderBy: { orden: 'asc' } });
  });
  afterAll(async () => {
    await borrarEstudiantes(prisma, creados);
    await app.close();
  });

  it('el seed cumple la especificación: reto 4 de la fase 2 (después de CU-03), 8 pares y 20 intentos', async () => {
    const retos = await prisma.reto.findMany({ where: { fase: { orden: 2 } }, orderBy: { orden: 'asc' } });
    expect(retos.map((r) => r.mecanica)).toEqual(['DIALOGO_STAKEHOLDER', 'ARMADO_PIEZAS', 'TABLERO_MOSCOW', 'MEMORAMA']);
    expect(pares).toHaveLength(8);
    expect((await prisma.memorama.findUniqueOrThrow({ where: { retoId: reto.id } })).intentosMaximos).toBe(20);
    expect(await prisma.reto.count({ where: { faseId: retos[0].faseId } })).toBe(4);
  });

  it('RN-08: el reto está bloqueado hasta aprobar los anteriores de la fase', async () => {
    const e = await nuevoEstudiante(app, prisma);
    creados.push(e.id);
    await http(app).post(`/retos/${reto.id}/intentos`).set(auth(e)).expect(403);
  });

  it('al crear el intento se genera el tablero de 16 cartas (8 requerimientos y 8 criterios) barajado', async () => {
    const { intento } = await preparar();
    const cartas = await tablero(intento.intentoId);
    expect(cartas).toHaveLength(16);
    expect(cartas.filter((c) => c.lado === 'REQUERIMIENTO')).toHaveLength(8);
    expect(cartas.filter((c) => c.lado === 'CRITERIO')).toHaveLength(8);
    // cada par tiene exactamente una carta de cada lado
    for (const [, [a, b]] of await posiciones(intento.intentoId)) {
      expect(new Set([cartas[a].lado, cartas[b].lado]).size).toBe(2);
    }
    expect(await prisma.respuestaMemorama.count({ where: { intentoId: intento.intentoId } })).toBe(1);
  });

  it('el contenido público no expone el par ni el texto de ninguna carta no volteada (RNF-SE-02)', async () => {
    const { intento } = await preparar();
    const texto = JSON.stringify([intento.contenido, intento.borrador]);
    expect([...clavesDe(intento.contenido), ...clavesDe(intento.borrador)].join(' ')).not.toMatch(/parId|explicacion|criterio.*texto/);
    for (const p of pares) {
      expect(texto).not.toContain(p.requerimiento);
      expect(texto).not.toContain(p.criterio);
      expect(texto).not.toContain(p.explicacion);
    }
    expect(intento.contenido).toEqual({ totalCartas: 16, totalPares: 8, intentosMaximos: 20 });
    expect(intento.borrador).toMatchObject({
      paresEncontrados: 0,
      intentosUsados: 0,
      intentosRestantes: 20,
      terminado: false,
      cartaPendiente: null,
      emparejadas: [],
    });
  });

  it('FN: la primera carta no consume intento; la segunda sí y dice si forman par; el par queda descubierto', async () => {
    const { e, intento, base } = await preparar();
    const porPar = await posiciones(intento.intentoId);
    const [a, b] = [...porPar.values()][0];

    const primera = (await voltear(e, base, a).expect(200)).body;
    expect(primera.momento).toBe('PRIMERA');
    expect(primera.carta.posicion).toBe(a);
    expect(typeof primera.carta.texto).toBe('string');
    expect(Object.keys(primera.carta).sort()).toEqual(['lado', 'posicion', 'texto']);
    let estado = (await obtener(e, base)).borrador;
    expect(estado.intentosUsados).toBe(0); // la primera carta no consume intento
    expect(estado.cartaPendiente.posicion).toBe(a);

    const segunda = (await voltear(e, base, b).expect(200)).body;
    expect(segunda.momento).toBe('SEGUNDA');
    expect(segunda.esPar).toBe(true);
    expect(segunda.paresEncontrados).toBe(1);
    expect(segunda.intentosUsados).toBe(1);
    expect(segunda.intentosRestantes).toBe(19);
    expect(segunda.terminado).toBe(false);
    expect(segunda.primera.posicion).toBe(a);
    expect(segunda.segunda.posicion).toBe(b);

    estado = (await obtener(e, base)).borrador;
    expect(estado.cartaPendiente).toBeNull();
    expect(estado.emparejadas).toHaveLength(1);
    expect(Object.keys(estado.emparejadas[0]).sort()).toEqual(['criterio', 'requerimiento']);
    expect(estado.emparejadas[0].requerimiento.lado).toBe('REQUERIMIENTO');
    expect(estado.emparejadas[0].criterio.lado).toBe('CRITERIO');
  });

  it('FN: dos cartas que no forman par consumen un intento y no quedan emparejadas', async () => {
    const { e, intento, base } = await preparar();
    const cartas = await tablero(intento.intentoId);
    const otra = cartas.find((c) => c.parId !== cartas[0].parId)!.posicion;
    await voltear(e, base, 0).expect(200);
    const res = (await voltear(e, base, otra).expect(200)).body;
    expect(res.esPar).toBe(false);
    expect(res.paresEncontrados).toBe(0);
    expect(res.intentosRestantes).toBe(19);
    expect((await obtener(e, base)).borrador.emparejadas).toEqual([]);
  });

  it('FN: encuentra los 8 pares sin fallar → termina, 100 %, aprobado con 3 estrellas y recompensas (RN-33, RN-07)', async () => {
    const { e, intento, base } = await preparar();
    await jugarTodosLosPares(e, base, intento.intentoId);
    const estado = (await obtener(e, base)).borrador;
    expect(estado.terminado).toBe(true);
    expect(estado.paresEncontrados).toBe(8);
    expect(estado.intentosUsados).toBe(8);
    expect(estado.emparejadas).toHaveLength(8);

    const res = (await enviar(e, base).expect(200)).body;
    expect(res.resultado.porcentaje).toBe(100);
    expect(res.resultado.aprobado).toBe(true);
    expect(res.resultado.calificacionEstrellas).toBe(3);
    expect(res.resultado.xpGanado).toBe(230);
    expect(res.resultado.qpGanado).toBe(140);
    expect(res.retroalimentacion.referenciaCompleta).toBe(true);
    expect(res.retroalimentacion.paresEncontrados).toBe(8);
    expect(res.retroalimentacion.noEncontrados).toEqual([]);
  });

  it('un par encontrado después de fallar algunos intentos baja la eficiencia (RN-33): 8 pares con 14 intentos = 90 %', async () => {
    const { e, intento, base } = await preparar();
    const cartas = await tablero(intento.intentoId);
    const otra = cartas.find((c) => c.parId !== cartas[0].parId)!.posicion;
    for (let i = 0; i < 6; i++) {
      await voltear(e, base, 0).expect(200);
      await voltear(e, base, otra).expect(200);
    }
    await jugarTodosLosPares(e, base, intento.intentoId);
    const res = (await enviar(e, base).expect(200)).body;
    expect(res.resultado.porcentaje).toBe(90);
    expect(res.resultado.calificacionEstrellas).toBe(2);
  });

  it('FE2: voltear la misma carta pendiente responde 400 y no consume intento', async () => {
    const { e, base } = await preparar();
    await voltear(e, base, 3).expect(200);
    const res = await voltear(e, base, 3).expect(400);
    expect(res.body.message).toMatch(/ya está volteada/);
    const estado = (await obtener(e, base)).borrador;
    expect(estado.intentosUsados).toBe(0);
    expect(estado.cartaPendiente.posicion).toBe(3); // la carta pendiente sigue ahí
  });

  it('FE2: voltear una carta ya emparejada responde 400 y no consume intento', async () => {
    const { e, intento, base } = await preparar();
    const [a, b] = [...(await posiciones(intento.intentoId)).values()][0];
    await voltear(e, base, a).expect(200);
    await voltear(e, base, b).expect(200);
    const res = await voltear(e, base, a).expect(400);
    expect(res.body.message).toMatch(/ya está emparejada/);
    await voltear(e, base, b).expect(400);
    const estado = (await obtener(e, base)).borrador;
    expect(estado.intentosUsados).toBe(1);
    expect(estado.cartaPendiente).toBeNull();
  });

  it('FE2: una posición fuera del tablero responde 400', async () => {
    const { e, base } = await preparar();
    await voltear(e, base, 16).expect(400);
    await voltear(e, base, -1).expect(400);
    expect((await obtener(e, base)).borrador.intentosUsados).toBe(0);
  });

  it('FE1: al agotar los 20 intentos el juego termina, no admite más cartas y se califica', async () => {
    const { e, intento, base } = await preparar();
    const ultimo = await agotarIntentos(e, base, intento.intentoId);
    expect(ultimo.terminado).toBe(true);
    expect(ultimo.intentosRestantes).toBe(0);
    expect(ultimo.paresEncontrados).toBe(0);
    const extra = await voltear(e, base, 5).expect(409);
    expect(extra.body.message).toMatch(/ya terminó/);

    const res = (await enviar(e, base).expect(200)).body;
    expect(res.resultado.porcentaje).toBe(0);
    expect(res.resultado.aprobado).toBe(false);
    expect(res.resultado.xpGanado).toBe(0);
    expect(res.retroalimentacion.paresFaltantes).toBe(8);
  });

  it('FE1: con algunos pares encontrados al agotar los intentos → 80·P/8 y sin puntos de eficiencia', async () => {
    const { e, intento, base } = await preparar();
    const porPar = [...(await posiciones(intento.intentoId)).values()];
    for (const [a, b] of porPar.slice(0, 5)) {
      await voltear(e, base, a).expect(200);
      await voltear(e, base, b).expect(200);
    }
    // quedan 15 intentos: se gastan con cartas de dos pares distintos que aún no se encontraron
    const [x] = porPar[5];
    const [y] = porPar[6];
    for (let i = 0; i < 15; i++) {
      await voltear(e, base, x).expect(200);
      await voltear(e, base, y).expect(200);
    }
    const res = (await enviar(e, base).expect(200)).body;
    expect(res.resultado.porcentaje).toBe(50); // 80 × 5 / 8 = 50
    expect(res.retroalimentacion.paresEncontrados).toBe(5);
    expect(res.retroalimentacion.paresFaltantes).toBe(3);
  });

  it('no se puede enviar un memorama que no ha terminado (400)', async () => {
    const { e, base } = await preparar();
    const res = await enviar(e, base).expect(400);
    expect(res.body.faltantes.join(' ')).toMatch(/todavía no termina/);
  });

  it('FA2: la ayuda revela las dos cartas de un par aún no encontrado sin consumir intento', async () => {
    const { e, intento, base } = await preparar();
    const res = (await ayuda(e, base, 200)).body;
    expect(res.pista.tipo).toBe('PAR_REVELADO');
    expect(res.pista.cartas).toHaveLength(2);
    const [c1, c2] = res.pista.cartas;
    expect(new Set([c1.lado, c2.lado]).size).toBe(2);
    // son realmente un par del tablero
    const cartas = await tablero(intento.intentoId);
    expect(cartas[c1.posicion].parId).toBe(cartas[c2.posicion].parId);
    const par = pares.find((p) => p.id === cartas[c1.posicion].parId)!;
    expect([c1.texto, c2.texto].sort()).toEqual([par.requerimiento, par.criterio].sort());

    const estado = (await obtener(e, base)).borrador;
    expect(estado.intentosUsados).toBe(0);
    expect(estado.paresEncontrados).toBe(0);
    expect(estado.emparejadas).toEqual([]); // revelar no empareja: el estudiante todavía tiene que voltearlas
    expect(estado.ayudaUsada).toBe(true);
    // la ayuda no se repite en el mismo intento (RN-10)
    await ayuda(e, base, 409);
  });

  it('FA2: con la ayuda del par pendiente elige otro par para no regalar la pareja de la carta ya volteada', async () => {
    const { e, intento, base } = await preparar();
    const cartas = await tablero(intento.intentoId);
    await voltear(e, base, 0).expect(200);
    const res = (await ayuda(e, base, 200)).body;
    const parRevelado = cartas[res.pista.cartas[0].posicion].parId;
    expect(parRevelado).not.toBe(cartas[0].parId);
  });

  it('FA2 + RN-04: con ayuda el intento queda marcado y no pasa de 2 estrellas aunque saque 100 %', async () => {
    const { e, intento, base } = await preparar();
    await ayuda(e, base, 200);
    await jugarTodosLosPares(e, base, intento.intentoId);
    const res = (await enviar(e, base).expect(200)).body;
    expect(res.resultado.porcentaje).toBe(100);
    expect(res.resultado.usoAyuda).toBe(true);
    expect(res.resultado.calificacionEstrellas).toBe(2);
  });

  it('FA3: retomar conserva el tablero, los pares encontrados, los intentos, la carta pendiente y el aviso de la ayuda', async () => {
    const { e, intento, base } = await preparar();
    const tableroAntes = (await tablero(intento.intentoId)).map((c) => `${c.posicion}:${c.parId}:${c.lado}`);
    const [a, b] = [...(await posiciones(intento.intentoId)).values()][0];
    await voltear(e, base, a).expect(200);
    await voltear(e, base, b).expect(200);
    await ayuda(e, base, 200);
    const sinPar = (await tablero(intento.intentoId)).find((c) => c.posicion !== a && c.posicion !== b)!.posicion;
    await voltear(e, base, sinPar).expect(200); // carta pendiente
    const antes = await obtener(e, base);

    const retomado = await iniciarIntento(app, e, reto.id);
    expect(retomado.intentoId).toBe(intento.intentoId);
    expect((await tablero(intento.intentoId)).map((c) => `${c.posicion}:${c.parId}:${c.lado}`)).toEqual(tableroAntes);
    expect(retomado.borrador).toEqual(antes.borrador);
    expect(retomado.borrador.paresEncontrados).toBe(1);
    expect(retomado.borrador.intentosUsados).toBe(1);
    expect(retomado.borrador.cartaPendiente.posicion).toBe(sinPar);
    expect(retomado.borrador.ayudaUsada).toBe(true);
    // al retomar la ayuda solo se recuerda: no vuelve a revelar las cartas ni el id del par
    expect(retomado.ayudaUsada).toBe(true);
    expect(retomado.pista).toEqual({ tipo: 'PAR_REVELADO' });
  });

  it('el orden de las cartas cambia en cada intento nuevo y es el mismo al retomar', async () => {
    const e = await alumnoListo();
    const a = await nuevoIntento(e);
    // para tener un segundo intento hay que calificar el primero
    await agotarIntentos(e, a.base, a.intento.intentoId);
    await enviar(e, a.base).expect(200);
    const b = await nuevoIntento(e);
    const ordenA = (await tablero(a.intento.intentoId)).map((c) => `${c.parId}:${c.lado}`);
    const ordenB = (await tablero(b.intento.intentoId)).map((c) => `${c.parId}:${c.lado}`);
    expect(ordenA).not.toEqual(ordenB);
    // retomar no vuelve a barajar
    const retomado = await iniciarIntento(app, e, reto.id);
    expect(retomado.intentoId).toBe(b.intento.intentoId);
    expect((await tablero(b.intento.intentoId)).map((c) => `${c.parId}:${c.lado}`)).toEqual(ordenB);
  });

  it('el orden del tablero no revela los pares: las cartas de un par no quedan siempre juntas ni en el orden del seed', async () => {
    const { intento } = await preparar();
    const cartas = await tablero(intento.intentoId);
    const adyacentes = cartas.filter((c, i) => i > 0 && cartas[i - 1].parId === c.parId).length;
    expect(adyacentes).toBeLessThan(5);
    expect(cartas.map((c) => c.parId)).not.toEqual(pares.flatMap((p) => [p.id, p.id]));
  });

  it('RN-31: tras un intento no aprobado no se revelan los pares no encontrados ni sus explicaciones; sí tras 3 intentos o al aprobar', async () => {
    const e = await alumnoListo();
    let ultimo: any;
    for (let n = 1; n <= 3; n++) {
      const { intento, base } = await nuevoIntento(e);
      await agotarIntentos(e, base, intento.intentoId);
      ultimo = (await enviar(e, base).expect(200)).body;
      expect(ultimo.resultado.aprobado).toBe(false);
      const texto = JSON.stringify(ultimo.retroalimentacion);
      if (n < 3) {
        expect(ultimo.retroalimentacion.referenciaCompleta).toBe(false);
        expect(ultimo.retroalimentacion.noEncontrados).toBeUndefined();
        for (const p of pares) {
          expect(texto).not.toContain(p.explicacion);
          expect(texto).not.toContain(p.criterio);
        }
        // los errores sí se señalan
        expect(ultimo.retroalimentacion.paresFaltantes).toBe(8);
      } else {
        expect(ultimo.retroalimentacion.referenciaCompleta).toBe(true);
        expect(ultimo.retroalimentacion.noEncontrados).toHaveLength(8);
        expect(texto).toContain(pares[0].explicacion);
      }
    }
  });

  it('RN-31: un intento aprobado trae la retroalimentación completa', async () => {
    const { e, intento, base } = await preparar();
    await jugarTodosLosPares(e, base, intento.intentoId);
    const res = (await enviar(e, base).expect(200)).body;
    expect(res.retroalimentacion.referenciaCompleta).toBe(true);
    expect(res.retroalimentacion.encontrados).toHaveLength(8);
  });

  it('RN-07: la primera aprobación da XP y QP y la segunda no', async () => {
    const e = await alumnoListo();
    const antes = await prisma.estudiante.findUniqueOrThrow({ where: { id: e.id } });
    const jugar = async () => {
      const { intento, base } = await nuevoIntento(e);
      await jugarTodosLosPares(e, base, intento.intentoId);
      return (await enviar(e, base).expect(200)).body.resultado;
    };
    const primero = await jugar();
    const segundo = await jugar();
    expect(primero.xpGanado).toBe(230);
    expect(segundo.aprobado).toBe(true);
    expect(segundo.xpGanado).toBe(0);
    expect(segundo.qpGanado).toBe(0);
    const despues = await prisma.estudiante.findUniqueOrThrow({ where: { id: e.id } });
    expect(despues.xpTotal - antes.xpTotal).toBe(230);
  });

  it('un estudiante no puede voltear cartas de un intento ajeno (404)', async () => {
    const { base } = await preparar();
    const otro = await nuevoEstudiante(app, prisma);
    creados.push(otro.id);
    await http(app).get(base).set(auth(otro)).expect(404);
    await voltear(otro, base, 0).expect(404);
  });

  it('un intento calificado ya no admite cartas (409) y un reenvío devuelve el mismo resultado', async () => {
    const { e, intento, base } = await preparar();
    await jugarTodosLosPares(e, base, intento.intentoId);
    const primero = (await enviar(e, base).expect(200)).body;
    const reenvio = (await enviar(e, base).expect(200)).body;
    expect(reenvio.resultado.xpGanado).toBe(primero.resultado.xpGanado);
    await voltear(e, base, 0).expect(409);
  });

  it('otro reto no usa este endpoint (400)', async () => {
    const e = await nuevoEstudiante(app, prisma);
    creados.push(e.id);
    const expediente = await retoPorMecanica(prisma, 'EXPEDIENTE_PROYECTO');
    const i = await iniciarIntento(app, e, expediente.id);
    await voltear(e, `/intentos/${i.intentoId}`, 0).expect(400);
  });
});
