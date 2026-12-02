import { RetroalimentacionDto } from './tipos';

/**
 * Qué parte de la retroalimentación se entrega según el resultado del intento:
 * - Intento NO aprobado: solo lo que está mal (dependencias incumplidas, tarjetas
 *   en columna incorrecta, marcas sin falla, restricciones incumplidas, técnica
 *   y preguntas improductivas), SIN la respuesta de referencia (plan de
 *   referencia, columna correcta de cada tarjeta, fallas no encontradas, reparto
 *   de referencia, requerimientos no descubiertos...). Así un estudiante no puede
 *   reprobar a propósito para leer la solución.
 * - Intento aprobado, o 3 intentos no aprobados en el reto (RN-31): retroalimentación
 *   completa, con la referencia.
 * Funciones puras; `referenciaCompleta` le indica al cliente cuál de las dos recibió.
 */
type Obj = Record<string, unknown>;
const lista = (valor: unknown): Obj[] => (Array.isArray(valor) ? (valor as Obj[]) : []);

function sinReferencia(retro: RetroalimentacionDto): RetroalimentacionDto {
  const r = retro as Obj;
  switch (retro.mecanica) {
    case 'ARMADO_PIEZAS':
      // Las piezas mal colocadas siempre se señalan; la pieza correcta de cada casilla, no.
      return {
        mecanica: retro.mecanica,
        historias: lista(r.historias).map((h) => ({
          historiaId: h.historiaId,
          orden: h.orden,
          necesidad: h.necesidad,
          casillas: lista(h.casillas).map((c) => ({
            casillaId: c.casillaId,
            tipo: c.tipo,
            piezaElegida: c.piezaElegida,
            acertada: c.acertada,
          })),
        })),
      };
    case 'EXPEDIENTE_PROYECTO':
      return {
        mecanica: retro.mecanica,
        nombreProyecto: r.nombreProyecto,
        modeloElegido: r.modeloElegido,
        modeloAcertado: r.modeloAcertado,
        // se señalan las evidencias irrelevantes; no la característica correcta de cada una
        evidencias: lista(r.evidencias).map((e) => ({
          fragmentoId: e.fragmentoId,
          texto: e.texto,
          documento: e.documento,
          caracteristicaElegida: e.caracteristicaElegida,
          relevante: e.relevante,
        })),
        vinculos: r.vinculos,
      };
    case 'SIMULADOR_ESCENARIOS':
      return {
        mecanica: retro.mecanica,
        necesidadVaga: r.necesidadVaga,
        nombreMetrica: r.nombreMetrica,
        nombreCarga: r.nombreCarga,
        // qué partes están mal, pero no cuál era la opción correcta
        partes: lista(r.partes).map((p) => ({
          parte: p.parte,
          nombre: p.nombre,
          elegida: p.elegida,
          acertada: p.acertada,
        })),
        medida: r.medida,
        simulacionesUsadas: r.simulacionesUsadas,
        limiteSimulaciones: r.limiteSimulaciones,
      };
    case 'LINEA_TIEMPO':
      return {
        mecanica: retro.mecanica,
        finCalculado: r.finCalculado,
        duracionMaximaSemanas: r.duracionMaximaSemanas,
        dentroDelPlazo: r.dentroDelPlazo,
        dependenciasIncumplidas: r.dependenciasIncumplidas,
        // qué entregables están mal asociados, pero no con qué fase iba cada uno
        entregablesMalAsociados: lista(r.entregablesMalAsociados).map((e) => ({
          entregable: e.entregable,
          faseElegida: e.faseElegida,
        })),
      };
    case 'TABLERO_MOSCOW':
      return {
        mecanica: retro.mecanica,
        capacidad: r.capacidad,
        tarjetas: lista(r.tarjetas).map((t) => ({
          tarjetaId: t.tarjetaId,
          texto: t.texto,
          puntos: t.puntos,
          columnaElegida: t.columnaElegida,
          tipoElegido: t.tipoElegido,
          columnaAcertada: t.columnaAcertada,
          tipoAcertado: t.tipoAcertado,
        })),
        ordenMustConcordantes: r.ordenMustConcordantes,
        ordenMustPares: r.ordenMustPares,
      };
    case 'INSPECCION_SISTEMA':
      return {
        mecanica: retro.mecanica,
        encontradas: lista(r.encontradas).map((f) => ({
          elementoId: f.elementoId,
          etiqueta: f.etiqueta,
          pantalla: f.pantalla,
          atributoElegido: f.atributoElegido,
          atributoAcertado: f.atributoAcertado,
        })),
        // solo cuántas faltaron, no cuáles
        fallasNoEncontradas: lista(r.noEncontradas).length,
        marcasSinFalla: r.marcasSinFalla,
      };
    case 'REPARTO_PRESUPUESTO':
      return {
        mecanica: retro.mecanica,
        presupuesto: r.presupuesto,
        atributos: lista(r.atributos).map((a) => ({
          atributoEscenarioId: a.atributoEscenarioId,
          atributo: a.atributo,
          asignado: a.asignado,
          medidor: a.medidor,
          minimo: a.minimo,
          cumple: a.cumple,
        })),
        restriccionesCumplidas: r.restriccionesCumplidas,
        restriccionesTotales: r.restriccionesTotales,
        justificacionElegida: r.justificacionElegida,
        justificacionAcertada: r.justificacionAcertada,
      };
    case 'DIALOGO_STAKEHOLDER':
      return {
        mecanica: retro.mecanica,
        tecnicaElegida: r.tecnicaElegida,
        tecnicaAcertada: r.tecnicaElegida === r.tecnicaCorrecta,
        descubiertos: r.descubiertos,
        noDescubiertosCantidad: lista(r.noDescubiertos).length,
        preguntasImproductivas: r.preguntasImproductivas,
        turnosUsados: r.turnosUsados,
        turnosMaximos: r.turnosMaximos,
      };
    case 'SIMULACION_TURNOS':
      // Errores: indicadores finales, fracaso y los turnos con decisión inadecuada (número y decisión tomada).
      // Sin el modelo adecuado, sin si el modelo elegido era el correcto y sin las decisiones recomendadas.
      return {
        mecanica: retro.mecanica,
        nombreProyecto: r.nombreProyecto,
        modeloElegido: r.modeloElegido,
        indicadores: r.indicadores,
        fracasado: r.fracasado,
        turnosJugados: r.turnosJugados,
        totalTurnos: r.totalTurnos,
        turnosInadecuados: r.turnosInadecuados,
      };
    case 'MEMORAMA':
      // Errores: cuántos pares se encontraron y cuántos faltaron; los pares faltantes solo con la referencia.
      return {
        mecanica: retro.mecanica,
        paresEncontrados: r.paresEncontrados,
        totalPares: r.totalPares,
        paresFaltantes: r.paresFaltantes,
        intentosUsados: r.intentosUsados,
        intentosMaximos: r.intentosMaximos,
        encontrados: r.encontrados,
      };
    default:
      return retro;
  }
}

/** `puedeVer`: resultado de `puedeVerReferencia` (RN-31). */
export function redactarRetroalimentacion(
  retro: RetroalimentacionDto,
  puedeVer: boolean,
): RetroalimentacionDto {
  if (puedeVer) return { ...retro, referenciaCompleta: true };
  return { ...sinReferencia(retro), referenciaCompleta: false };
}
