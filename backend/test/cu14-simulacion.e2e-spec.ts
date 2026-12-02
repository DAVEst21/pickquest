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

jest.setTimeout(240000);

/**
 * CU-14 Dirigir un proyecto en una simulación por turnos (RF-21, RN-32, RN-31). Cada caso cita su flujo:
 * FN (normal), FA2 (ayuda), FA3 (retomar), FA4 (bitácora), FE1 (indicador en cero) y FE2 (turno cerrado).
 */
describe('CU-14: simulación de proyecto por turnos (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let reto: { id: number };
  let eventos: Awaited<ReturnType<typeof cargarEventos>>;
  const creados: number[] = [];

  const cargarEventos = () =>
    prisma.eventoTurno.findMany({ where: { retoId: reto.id }, orderBy: { numero: 'asc' }, include: { decisiones: { orderBy: { orden: 'asc' } } } });

  /** Estudiante con los retos anteriores aprobados (CU-07 y CU-08) y un intento nuevo del reto. */
  const preparar = async (): Promise<{ e: EstudiantePrueba; intento: any; base: string }> => {
    const e = await nuevoEstudiante(app, prisma);
    creados.push(e.id);
    await aprobarAnteriores(app, prisma, e, reto.id);
    const intento = await iniciarIntento(app, e, reto.id);
    return { e, intento, base: `/intentos/${intento.intentoId}` };
  };
  const modelo = (e: EstudiantePrueba, base: string, m: string) =>
    http(app).post(`${base}/simulacion/modelo`).set(auth(e)).send({ modelo: m });
  const decidir = (e: EstudiantePrueba, base: string, decisionId: number) =>
    http(app).post(`${base}/simulacion/decisiones`).set(auth(e)).send({ decisionId });
  const enviar = (e: EstudiantePrueba, base: string) => http(app).post(`${base}/enviar`).set(auth(e));
  const obtener = async (e: EstudiantePrueba, base: string) => (await http(app).get(base).set(auth(e)).expect(200)).body;
  const decisionDe = (turno: number, calidad: string) => eventos[turno - 1].decisiones.find((d) => d.calidad === calidad)!;
  const proyecto = () => prisma.proyectoSimulado.findUniqueOrThrow({ where: { retoId: reto.id } });

  beforeAll(async () => {
    ({ app, prisma } = await crearApp());
    reto = await retoPorMecanica(prisma, 'SIMULACION_TURNOS');
    eventos = await cargarEventos();
  });
  afterAll(async () => {
    await borrarEstudiantes(prisma, creados);
    await app.close();
  });

  it('el seed cumple la especificación: reto 3 de la fase 1 (después de CU-08), 6 turnos y 3 o 4 decisiones por turno', async () => {
    const retos = await prisma.reto.findMany({ where: { fase: { orden: 1 } }, orderBy: { orden: 'asc' } });
    expect(retos.map((r) => r.mecanica)).toEqual(['EXPEDIENTE_PROYECTO', 'LINEA_TIEMPO', 'SIMULACION_TURNOS']);
    const p = await proyecto();
    expect([p.presupuestoInicial, p.tiempoInicial, p.satisfaccionInicial]).toEqual([60, 60, 60]);
    expect(eventos).toHaveLength(6);
    for (const ev of eventos) {
      expect(ev.decisiones.length).toBeGreaterThanOrEqual(3);
      expect(ev.decisiones.length).toBeLessThanOrEqual(4);
      expect(ev.decisiones.filter((d) => d.calidad === 'RECOMENDADA')).toHaveLength(1);
      expect(ev.decisiones.filter((d) => d.calidad === 'INADECUADA').length).toBeGreaterThanOrEqual(1);
    }
  });

  it('RN-08: el reto está bloqueado hasta aprobar los anteriores de la fase', async () => {
    const e = await nuevoEstudiante(app, prisma);
    creados.push(e.id);
    await http(app).post(`/retos/${reto.id}/intentos`).set(auth(e)).expect(403);
  });

  it('el contenido público no expone calidad, efectos, consecuencias, explicaciones ni el modelo adecuado (RNF-SE-02)', async () => {
    const { intento } = await preparar();
    const texto = JSON.stringify([intento.contenido, intento.borrador]);
    // ni como claves ni como valores: ni la calidad, ni los efectos, ni las consecuencias, ni las explicaciones, ni el modelo adecuado
    expect([...clavesDe(intento.contenido), ...clavesDe(intento.borrador)].join(' ')).not.toMatch(/calidad|delta|consecuencia|explicacion|modeloAdecuado/i);
    expect(texto).not.toMatch(/RECOMENDADA|ACEPTABLE|INADECUADA/);
    for (const ev of eventos) {
      for (const d of ev.decisiones) {
        expect(texto).not.toContain(d.consecuencia);
        expect(texto).not.toContain(d.explicacion);
      }
    }
    expect(texto).not.toContain((await proyecto()).explicacionModelo);
    expect(intento.contenido.totalTurnos).toBe(6);
    expect(intento.contenido.modelos).toHaveLength(6);
    expect(intento.borrador.indicadores).toEqual({ presupuesto: 60, tiempo: 60, satisfaccion: 60 });
    expect(intento.borrador.turnoActual.numero).toBe(1);
    expect(intento.borrador.turnoActual.decisiones.length).toBeGreaterThanOrEqual(3);
    expect(Object.keys(intento.borrador.turnoActual.decisiones[0]).sort()).toEqual(['descartada', 'id', 'texto']);
  });

  it('FN: modelo adecuado y las seis decisiones recomendadas → aprobado, con consecuencias y cambios visibles en cada turno (RN-32)', async () => {
    const { e, intento, base } = await preparar();
    const p = await proyecto();
    await modelo(e, base, p.modeloAdecuado).expect(200);
    let anterior = intento.borrador.indicadores;
    for (let turno = 1; turno <= 6; turno++) {
      const d = decisionDe(turno, 'RECOMENDADA');
      const res = await decidir(e, base, d.id).expect(200);
      expect(res.body.turno).toBe(turno);
      expect(res.body.consecuencia).toBe(d.consecuencia);
      // el cambio mostrado es la diferencia real entre los indicadores antes y después
      expect(res.body.cambio).toEqual({
        presupuesto: res.body.indicadores.presupuesto - anterior.presupuesto,
        tiempo: res.body.indicadores.tiempo - anterior.tiempo,
        satisfaccion: res.body.indicadores.satisfaccion - anterior.satisfaccion,
      });
      expect(res.body.fracasado).toBe(false);
      expect(res.body.terminado).toBe(turno === 6);
      expect(res.body.siguienteTurno === null).toBe(turno === 6);
      if (res.body.siguienteTurno) expect(res.body.siguienteTurno.numero).toBe(turno + 1);
      anterior = res.body.indicadores;
    }
    expect(anterior).toEqual({ presupuesto: 100, tiempo: 100, satisfaccion: 100 });

    const res = await enviar(e, base).expect(200);
    // 20 (modelo) + 50 (todas recomendadas) + 30·(100+100+100)/300 = 30 → 100
    expect(res.body.resultado.porcentaje).toBe(100);
    expect(res.body.resultado.aprobado).toBe(true);
    expect(res.body.resultado.calificacionEstrellas).toBe(3);
    expect(res.body.resultado.xpGanado).toBe(240);
    expect(res.body.retroalimentacion.referenciaCompleta).toBe(true);
  });

  it('FN: no se puede decidir un turno sin haber elegido el modelo (400) ni enviar sin modelo', async () => {
    const { e, intento, base } = await preparar();
    const turno1 = intento.borrador.turnoActual.decisiones[0].id;
    const res = await decidir(e, base, turno1).expect(400);
    expect(res.body.message).toMatch(/modelo/i);
    const faltantes = await enviar(e, base).expect(400);
    expect(faltantes.body.faltantes.join(' ')).toMatch(/modelo/);
    expect(faltantes.body.faltantes.join(' ')).toMatch(/6 turnos por decidir/);
  });

  it('FN: el modelo solo se acepta antes de la primera decisión; después responde 409', async () => {
    const { e, base } = await preparar();
    await modelo(e, base, 'CASCADA').expect(200);
    await modelo(e, base, 'ESPIRAL').expect(200); // antes de la primera decisión todavía se puede corregir
    await decidir(e, base, decisionDe(1, 'ACEPTABLE').id).expect(200);
    const res = await modelo(e, base, 'AGIL').expect(409);
    expect(res.body.message).toMatch(/no se pueden deshacer/);
    expect((await obtener(e, base)).borrador.modeloElegido).toBe('ESPIRAL');
  });

  it('valida el cuerpo: un modelo inexistente o una decisión sin id responden 400', async () => {
    const { e, base } = await preparar();
    await modelo(e, base, 'NO_EXISTE').expect(400);
    await http(app).post(`${base}/simulacion/decisiones`).set(auth(e)).send({}).expect(400);
  });

  it('FE1: elegir siempre las inadecuadas lleva un indicador a 0, el proyecto fracasa, la simulación termina y se califica', async () => {
    const { e, base } = await preparar();
    await modelo(e, base, 'CASCADA').expect(200);
    let ultimo: any;
    let turnos = 0;
    for (let turno = 1; turno <= 6; turno++) {
      ultimo = (await decidir(e, base, decisionDe(turno, 'INADECUADA').id).expect(200)).body;
      turnos = turno;
      if (ultimo.terminado) break;
    }
    expect(ultimo.fracasado).toBe(true);
    expect(ultimo.terminado).toBe(true);
    expect(turnos).toBeLessThan(6);
    expect(Math.min(ultimo.indicadores.presupuesto, ultimo.indicadores.tiempo, ultimo.indicadores.satisfaccion)).toBe(0);
    expect(ultimo.siguienteTurno).toBeNull();

    // la simulación ya terminó: no admite más decisiones
    await decidir(e, base, decisionDe(turnos + 1, 'RECOMENDADA').id).expect(409);

    const res = await enviar(e, base).expect(200);
    expect(res.body.resultado.aprobado).toBe(false);
    expect(res.body.resultado.xpGanado).toBe(0);
    expect(res.body.retroalimentacion.fracasado).toBe(true);
    expect(res.body.retroalimentacion.turnosJugados).toBe(turnos);
    // los turnos no jugados cuentan como inadecuados: solo el valor del estado final suma algo
    expect(res.body.resultado.porcentaje).toBeLessThan(15);
    expect(res.body.retroalimentacion.turnosInadecuados).toHaveLength(turnos);
  });

  it('FE2: decidir un turno ya cerrado responde 409; uno futuro o de otro reto, 400', async () => {
    const { e, base } = await preparar();
    await modelo(e, base, 'AGIL').expect(200);
    await decidir(e, base, decisionDe(1, 'RECOMENDADA').id).expect(200);

    const cerrado = await decidir(e, base, decisionDe(1, 'ACEPTABLE').id).expect(409);
    expect(cerrado.body.message).toMatch(/no se pueden deshacer/);
    const actual = (await obtener(e, base)).borrador;
    expect(actual.turnosJugados).toBe(1); // la decisión rechazada no cambió nada
    expect(actual.bitacora).toHaveLength(1);

    await decidir(e, base, decisionDe(4, 'RECOMENDADA').id).expect(400);
    await decidir(e, base, 99999999).expect(400); // una decisión que no existe (o de otro reto) también se rechaza
  });

  it('FA2: la ayuda descarta una decisión inadecuada del turno actual, queda tachada y no se puede elegir', async () => {
    const { e, intento, base } = await preparar();
    await modelo(e, base, 'AGIL').expect(200);
    const res = await http(app).post(`${base}/ayuda`).set(auth(e)).send({ objetoId: await idPocion(prisma) }).expect(200);
    expect(res.body.pista.tipo).toBe('DECISION_DESCARTADA');
    const descartada = await prisma.decisionTurno.findUniqueOrThrow({ where: { id: res.body.pista.decisionId } });
    expect(descartada.calidad).toBe('INADECUADA');
    expect(descartada.eventoId).toBe(eventos[0].id);

    // en la interfaz aparece marcada como descartada
    const turno = (await obtener(e, base)).borrador.turnoActual;
    expect(turno.decisiones.find((d: any) => d.id === descartada.id).descartada).toBe(true);
    expect(turno.decisiones.filter((d: any) => d.descartada)).toHaveLength(1);

    // no se puede elegir
    const rechazo = await decidir(e, base, descartada.id).expect(400);
    expect(rechazo.body.message).toMatch(/descartada/);
    // y la ayuda no se repite en el mismo intento (RN-10)
    await http(app).post(`${base}/ayuda`).set(auth(e)).send({ objetoId: await idPocion(prisma) }).expect(409);
    void intento;
  });

  it('FA2 + RN-04: con ayuda el intento queda marcado y no pasa de 2 estrellas', async () => {
    const { e, base } = await preparar();
    const p = await proyecto();
    await modelo(e, base, p.modeloAdecuado).expect(200);
    await http(app).post(`${base}/ayuda`).set(auth(e)).send({ objetoId: await idPocion(prisma) }).expect(200);
    for (let turno = 1; turno <= 6; turno++) await decidir(e, base, decisionDe(turno, 'RECOMENDADA').id).expect(200);
    const res = await enviar(e, base).expect(200);
    expect(res.body.resultado.usoAyuda).toBe(true);
    expect(res.body.resultado.aprobado).toBe(true);
    expect(res.body.resultado.calificacionEstrellas).toBeLessThanOrEqual(2);
  });

  it('FA3: retomar conserva modelo, turno, indicadores, bitácora, orden de las decisiones y la pista', async () => {
    const { e, intento, base } = await preparar();
    await modelo(e, base, 'AGIL').expect(200);
    await decidir(e, base, decisionDe(1, 'RECOMENDADA').id).expect(200);
    await decidir(e, base, decisionDe(2, 'ACEPTABLE').id).expect(200);
    await http(app).post(`${base}/ayuda`).set(auth(e)).send({ objetoId: await idPocion(prisma) }).expect(200);
    const antes = await obtener(e, base);

    // «salir y volver»: iniciar el reto otra vez devuelve el mismo intento en curso
    const retomado = await iniciarIntento(app, e, reto.id);
    expect(retomado.intentoId).toBe(intento.intentoId);
    expect(retomado.borrador).toEqual(antes.borrador);
    expect(retomado.borrador.modeloElegido).toBe('AGIL');
    expect(retomado.borrador.turnoActual.numero).toBe(3);
    expect(retomado.borrador.bitacora).toHaveLength(2);
    expect(retomado.pista.tipo).toBe('DECISION_DESCARTADA');
    expect(retomado.ayudaUsada).toBe(true);
    expect(retomado.contenido).toEqual(antes.contenido);
  });

  it('FA4: la bitácora trae por turno el evento, la decisión, su consecuencia y los indicadores después de aplicarla', async () => {
    const { e, base } = await preparar();
    await modelo(e, base, 'AGIL').expect(200);
    const d1 = decisionDe(1, 'RECOMENDADA');
    const d2 = decisionDe(2, 'INADECUADA');
    await decidir(e, base, d1.id).expect(200);
    const r2 = await decidir(e, base, d2.id).expect(200);
    const { bitacora } = (await obtener(e, base)).borrador;
    expect(bitacora).toHaveLength(2);
    expect(bitacora[0]).toMatchObject({
      turno: 1,
      evento: { titulo: eventos[0].titulo, descripcion: eventos[0].descripcion },
      decision: d1.texto,
      consecuencia: d1.consecuencia,
      indicadores: { presupuesto: 66, tiempo: 66, satisfaccion: 68 },
      cambio: { presupuesto: 6, tiempo: 6, satisfaccion: 8 },
    });
    expect(bitacora[1].decision).toBe(d2.texto);
    expect(bitacora[1].indicadores).toEqual(r2.body.indicadores);
    expect(JSON.stringify(bitacora)).not.toMatch(/calidad|INADECUADA|RECOMENDADA|explicacion/);
  });

  it('el orden de las decisiones depende del intento y no cambia al recargar (la recomendada no va siempre en el mismo lugar)', async () => {
    /** Orden en que se presentan las decisiones de cada uno de los 6 turnos, recorriendo la simulación con las recomendadas. */
    const recorrer = async (e: EstudiantePrueba, base: string, intento: any) => {
      await modelo(e, base, 'AGIL').expect(200);
      const ordenes: number[][] = [intento.borrador.turnoActual.decisiones.map((d: any) => d.id)];
      for (let turno = 1; turno <= 6; turno++) {
        const res = (await decidir(e, base, decisionDe(turno, 'RECOMENDADA').id).expect(200)).body;
        if (res.siguienteTurno) ordenes.push(res.siguienteTurno.decisiones.map((d: any) => d.id));
      }
      return ordenes;
    };
    const a = await preparar();
    const b = await preparar();
    const ordenA = await recorrer(a.e, a.base, a.intento);
    const ordenB = await recorrer(b.e, b.base, b.intento);
    expect(ordenA).toHaveLength(6);
    // en algún turno los dos intentos ven un orden distinto (la probabilidad de que los 6 coincidan es despreciable)
    expect(JSON.stringify(ordenA)).not.toEqual(JSON.stringify(ordenB));
    // y el orden no es el del seed en todos los turnos
    const delSeed = eventos.map((ev) => ev.decisiones.map((d) => d.id));
    expect(JSON.stringify(ordenA)).not.toEqual(JSON.stringify(delSeed));
    // al recargar el mismo intento, el turno actual conserva su orden
    const c = await preparar();
    const antes = c.intento.borrador.turnoActual.decisiones.map((d: any) => d.id);
    const otraVez = await iniciarIntento(app, c.e, reto.id);
    expect(otraVez.borrador.turnoActual.decisiones.map((d: any) => d.id)).toEqual(antes);
  });

  it('RN-31: un intento no aprobado no recibe el modelo adecuado ni las decisiones recomendadas; sí tras aprobar', async () => {
    const e = await nuevoEstudiante(app, prisma);
    creados.push(e.id);
    await aprobarAnteriores(app, prisma, e, reto.id);

    const primero = await iniciarIntento(app, e, reto.id);
    const base1 = `/intentos/${primero.intentoId}`;
    await modelo(e, base1, 'CASCADA').expect(200);
    for (let turno = 1; turno <= 6; turno++) {
      const r = await decidir(e, base1, decisionDe(turno, 'INADECUADA').id).expect(200);
      if (r.body.terminado) break;
    }
    const fallido = (await enviar(e, base1).expect(200)).body;
    expect(fallido.resultado.aprobado).toBe(false);
    expect(fallido.retroalimentacion.referenciaCompleta).toBe(false);
    const texto = JSON.stringify(fallido.retroalimentacion);
    for (const clave of ['modeloAdecuado', 'modeloAcertado', 'explicacionModelo', 'decisionesRecomendadas', 'recomendada', 'explicacion']) {
      expect(texto).not.toContain(clave);
    }
    expect(texto).not.toContain(decisionDe(1, 'RECOMENDADA').texto);
    // los errores sí se señalan: indicadores finales, fracaso y los turnos inadecuados (turno y decisión tomada)
    expect(fallido.retroalimentacion.fracasado).toBe(true);
    expect(fallido.retroalimentacion.indicadores).toBeDefined();
    expect(fallido.retroalimentacion.turnosInadecuados[0]).toEqual({
      turno: 1,
      evento: eventos[0].titulo,
      decision: decisionDe(1, 'INADECUADA').texto,
    });

    // el segundo intento aprueba: ahora sí llega la referencia
    const segundo = await iniciarIntento(app, e, reto.id);
    const base2 = `/intentos/${segundo.intentoId}`;
    const p = await proyecto();
    await modelo(e, base2, p.modeloAdecuado).expect(200);
    for (let turno = 1; turno <= 6; turno++) await decidir(e, base2, decisionDe(turno, 'RECOMENDADA').id).expect(200);
    const aprobado = (await enviar(e, base2).expect(200)).body;
    expect(aprobado.resultado.aprobado).toBe(true);
    expect(aprobado.retroalimentacion.referenciaCompleta).toBe(true);
    expect(aprobado.retroalimentacion.modeloAdecuado).toBe(p.modeloAdecuado);
    expect(aprobado.retroalimentacion.modeloAcertado).toBe(true);
    expect(aprobado.retroalimentacion.decisionesRecomendadas).toHaveLength(6);
    expect(aprobado.retroalimentacion.decisionesRecomendadas[0].recomendada).toBe(decisionDe(1, 'RECOMENDADA').texto);
  });

  it('RN-31: tras 3 intentos calificados no aprobados el resultado de un nuevo intento trae la referencia', async () => {
    const e = await nuevoEstudiante(app, prisma);
    creados.push(e.id);
    await aprobarAnteriores(app, prisma, e, reto.id);
    let ultimo: any;
    for (let n = 1; n <= 3; n++) {
      const i = await iniciarIntento(app, e, reto.id);
      const base = `/intentos/${i.intentoId}`;
      await modelo(e, base, 'CASCADA').expect(200);
      for (let turno = 1; turno <= 6; turno++) {
        const r = await decidir(e, base, decisionDe(turno, 'INADECUADA').id).expect(200);
        if (r.body.terminado) break;
      }
      ultimo = (await enviar(e, base).expect(200)).body;
      expect(ultimo.resultado.aprobado).toBe(false);
      expect(ultimo.retroalimentacion.referenciaCompleta).toBe(n >= 3);
    }
    expect(ultimo.retroalimentacion.decisionesRecomendadas).toHaveLength(6);
    expect(ultimo.retroalimentacion.modeloAdecuado).toBeDefined();
  });

  it('RN-07: la primera aprobación da XP y QP y la segunda no; se conserva la mejor calificación (RN-05)', async () => {
    const e = await nuevoEstudiante(app, prisma);
    creados.push(e.id);
    await aprobarAnteriores(app, prisma, e, reto.id);
    const p = await proyecto();
    const jugar = async () => {
      const i = await iniciarIntento(app, e, reto.id);
      const base = `/intentos/${i.intentoId}`;
      await modelo(e, base, p.modeloAdecuado).expect(200);
      for (let turno = 1; turno <= 6; turno++) await decidir(e, base, decisionDe(turno, 'RECOMENDADA').id).expect(200);
      return (await enviar(e, base).expect(200)).body.resultado;
    };
    const antes = await prisma.estudiante.findUniqueOrThrow({ where: { id: e.id } });
    const primero = await jugar();
    expect(primero.xpGanado).toBe(240);
    expect(primero.qpGanado).toBe(160);
    const segundo = await jugar();
    expect(segundo.aprobado).toBe(true);
    expect(segundo.xpGanado).toBe(0);
    expect(segundo.qpGanado).toBe(0);
    const despues = await prisma.estudiante.findUniqueOrThrow({ where: { id: e.id } });
    expect(despues.xpTotal - antes.xpTotal).toBe(240);
  });

  it('un estudiante no puede usar el intento de otro (404)', async () => {
    const { intento, base } = await preparar();
    const otro = await nuevoEstudiante(app, prisma);
    creados.push(otro.id);
    await http(app).get(base).set(auth(otro)).expect(404);
    await modelo(otro, base, 'AGIL').expect(404);
    await decidir(otro, base, intento.borrador.turnoActual.decisiones[0].id).expect(404);
  });

  it('un intento calificado ya no admite decisiones (409) y un reenvío devuelve el mismo resultado sin recompensas nuevas', async () => {
    const { e, base } = await preparar();
    const p = await proyecto();
    await modelo(e, base, p.modeloAdecuado).expect(200);
    for (let turno = 1; turno <= 6; turno++) await decidir(e, base, decisionDe(turno, 'RECOMENDADA').id).expect(200);
    const primero = (await enviar(e, base).expect(200)).body;
    const reenvio = (await enviar(e, base).expect(200)).body;
    expect(reenvio.resultado.porcentaje).toBe(primero.resultado.porcentaje);
    expect(reenvio.resultado.xpGanado).toBe(primero.resultado.xpGanado);
    await decidir(e, base, decisionDe(1, 'RECOMENDADA').id).expect(409);
  });

  it('otro reto no usa estos endpoints (400)', async () => {
    const e = await nuevoEstudiante(app, prisma);
    creados.push(e.id);
    const expediente = await retoPorMecanica(prisma, 'EXPEDIENTE_PROYECTO');
    const i = await iniciarIntento(app, e, expediente.id);
    await modelo(e, `/intentos/${i.intentoId}`, 'AGIL').expect(400);
  });
});
