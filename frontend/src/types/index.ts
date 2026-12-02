// Tipos del contrato con el backend (ver Swagger en <VITE_API_URL>/docs).

/** RN-03: mínimo aprobatorio global para todos los retos. */
export const UMBRAL_APROBACION = 80;

export type TemaFase = 'CICLO_VIDA' | 'ELICITACION' | 'ATRIBUTOS_CALIDAD';

export type EstadoFase = 'bloqueada' | 'desbloqueada' | 'en_progreso' | 'completada';

export type EstadoReto = 'BLOQUEADO' | 'DISPONIBLE' | 'EN_CURSO' | 'APROBADO';

export type Mecanica =
  | 'DIALOGO_STAKEHOLDER'
  | 'ARMADO_PIEZAS'
  | 'TABLERO_MOSCOW'
  | 'INSPECCION_SISTEMA'
  | 'SIMULADOR_ESCENARIOS'
  | 'REPARTO_PRESUPUESTO'
  | 'EXPEDIENTE_PROYECTO'
  | 'LINEA_TIEMPO'
  | 'SIMULACION_TURNOS'
  | 'MEMORAMA';

export type TecnicaElicitacion = 'ENTREVISTA' | 'CUESTIONARIO' | 'OBSERVACION' | 'TALLER';
export type ColumnaMoscow = 'MUST' | 'SHOULD' | 'COULD' | 'WONT';
export type TipoRequerimiento = 'FUNCIONAL' | 'NO_FUNCIONAL';
export type AtributoCalidad =
  | 'ADECUACION_FUNCIONAL'
  | 'EFICIENCIA_DESEMPENO'
  | 'COMPATIBILIDAD'
  | 'USABILIDAD'
  | 'FIABILIDAD'
  | 'SEGURIDAD'
  | 'MANTENIBILIDAD'
  | 'PORTABILIDAD';
export type TipoBloque = 'FASE' | 'ACTIVIDAD';
export type TipoElementoPantalla = 'TITULO' | 'TEXTO' | 'CAMPO' | 'BOTON' | 'IMAGEN' | 'MENSAJE' | 'LISTA';

/** GET /fases: el estado viene calculado por el backend para el estudiante autenticado. */
export interface Fase {
  id: number;
  nombre: string;
  tema: TemaFase;
  dificultad: string;
  orden: number;
  /** Descripción narrativa; vive en la base de datos. */
  descripcion: string;
  mecanicas: Mecanica[];
  estado: EstadoFase;
  /** El "reto actual" de la fase: el siguiente sin aprobar, o el último si ya se aprobaron todos. */
  retoId: number | null;
  intentosRealizados: number;
  mejorPorcentaje: number | null;
  mejorCalificacionEstrellas: number | null; // 0-3
  totalRetos: number;
  retosAprobados: number;
  /** % de la fase completado (0-100). */
  progreso: number | null;
  /** Promedio de la mejor marca de cada reto, redondeado. Solo si la fase está completada. */
  calificacionEstrellasFase: number | null;
  /** Suma del QP realmente otorgado por cada reto. Solo si la fase está completada. */
  recompensaQpFase: number | null;
}

export interface ContenidoApoyo {
  id: number;
  contenidoTeorico: string;
  ejemplos: string;
  glosario: string;
}

/** Un reto en el tablón de su fase. */
export interface RetoTablon {
  id: number;
  orden: number;
  titulo: string;
  objetivo: string;
  mecanica: Mecanica;
  recompensaXp: number;
  /** Ya con el multiplicador de racha vigente: coincide con lo que se otorga (RN-02). */
  recompensaQp: number;
  estado: EstadoReto;
  mejorPorcentaje: number | null;
  mejorCalificacionEstrellas: number | null;
}

/** GET /fases/:faseId */
export interface FaseTablon {
  fase: Fase;
  retos: RetoTablon[];
  contenidosApoyo: ContenidoApoyo[];
}

// ---------------------------------------------------------------------
// Intentos
// ---------------------------------------------------------------------

export interface RetoIntento {
  id: number;
  orden: number;
  titulo: string;
  objetivo: string;
  contexto: string;
  mecanica: Mecanica;
  recompensaXp: number;
  recompensaQp: number;
}

export interface FaseIntento {
  id: number;
  nombre: string;
  orden: number;
  totalRetos: number;
}

/** POST /retos/:id/intentos y GET /intentos/:id mientras está EN_CURSO. */
export interface IntentoEnCurso<C = unknown, B = unknown> {
  estado: 'EN_CURSO';
  intentoId: number;
  reto: RetoIntento;
  fase: FaseIntento;
  contenido: C;
  borrador: B;
  ayudaUsada: boolean;
  /** Pista de la ayuda ya usada en este intento (el servidor la guarda); null si no usó ayuda. */
  pista: Pista | null;
  contenidosApoyo: ContenidoApoyo[];
  creadoEn: string;
  actualizadoEn: string;
}

export interface ResultadoIntento {
  id: number;
  retoId: number;
  faseId: number;
  porcentaje: number;
  calificacionEstrellas: number; // 0-3
  aprobado: boolean;
  xpGanado: number;
  qpGanado: number;
  usoAyuda: boolean;
  creadoEn: string;
  calificadoEn: string;
}

/** POST /intentos/:id/enviar y GET /intentos/:id calificado. */
export interface IntentoCalificado {
  estado: 'CALIFICADO';
  intentoId: number;
  reto: RetoIntento;
  fase: FaseIntento;
  resultado: ResultadoIntento;
  retroalimentacion: Retroalimentacion;
  contenidosApoyo: ContenidoApoyo[];
}

export type Intento = IntentoEnCurso | IntentoCalificado;

export interface BorradorGuardado {
  actualizadoEn: string;
}

export interface ObjetoEquipado {
  objetoId: number;
  nombre: string;
  tipo: string;
  efecto: string;
  rareza: string;
  cantidad: number;
  /** null: sirve en cualquier reto; con valor, solo en los retos de esa fase. */
  tema: TemaFase | null;
}

export interface Libreta {
  codigo: string;
  descripcion: string;
}

// ---------------------------------------------------------------------
// Contenido público, borrador y pista de cada mecánica
// ---------------------------------------------------------------------

// CU-08 Línea de tiempo
export interface BloqueContenido {
  id: number;
  tipo: TipoBloque;
  nombre: string;
  duracionSemanas: number;
}
export interface ContenidoLineaTiempo {
  modelo: string;
  duracionMaximaSemanas: number;
  bloques: BloqueContenido[];
  entregables: { id: number; nombre: string }[];
}
export interface BorradorLineaTiempo {
  posiciones: { bloqueId: number; inicioSemana: number }[];
  asociaciones: { entregableId: number; faseBloqueId: number }[];
}
export interface PistaDependencia {
  tipo: 'DEPENDENCIA';
  bloqueId: number | null;
  requiereId: number | null;
}

// CU-03 Tablero MoSCoW
export interface TarjetaContenido {
  id: number;
  orden: number;
  texto: string;
  puntos: number;
}
export interface ContenidoMoscow {
  capacidad: number;
  tarjetas: TarjetaContenido[];
}
export interface BorradorMoscow {
  tarjetas: {
    tarjetaId: number;
    columna: ColumnaMoscow | null;
    tipo: TipoRequerimiento | null;
    ordenMust: number | null;
  }[];
}
export interface PistaColumna {
  tipo: 'COLUMNA_TARJETA';
  tarjetaId: number | null;
  columna: ColumnaMoscow | null;
}

// CU-04 Inspección
export interface ElementoContenido {
  id: number;
  orden: number;
  tipo: TipoElementoPantalla;
  etiqueta: string;
  contenido: string | null;
  variante: string | null;
}
export interface PantallaContenido {
  id: number;
  orden: number;
  titulo: string;
  elementos: ElementoContenido[];
}
export interface ContenidoInspeccion {
  nombreAplicacion: string;
  maxMarcas: number;
  atributos: AtributoCalidad[];
  pantallas: PantallaContenido[];
}
export interface BorradorInspeccion {
  marcas: { elementoId: number; atributo: AtributoCalidad | null }[];
}
export interface PistaPantalla {
  tipo: 'PANTALLA';
  pantallaId: number | null;
}

// CU-06 Reparto de presupuesto
export interface AtributoEscenarioContenido {
  id: number;
  atributo: AtributoCalidad;
  valorBase: number;
  ganancia: number;
  minimoObligatorio: number | null;
}
export interface ContenidoPresupuesto {
  presupuesto: number;
  atributos: AtributoEscenarioContenido[];
  efectos: { origenId: number; destinoId: number; factor: number }[];
  justificaciones: { id: number; texto: string }[];
}
export interface BorradorPresupuesto {
  asignaciones: { atributoEscenarioId: number; puntos: number }[];
  justificacionId: number | null;
}
export interface PistaRestriccion {
  tipo: 'RESTRICCION';
  atributoEscenarioId: number | null;
  minimo: number | null;
}

// CU-01 Diálogo con stakeholder
export interface ContenidoDialogo {
  stakeholder: { nombre: string; rol: string; retrato: string };
  turnosMaximos: number;
  totalRequerimientos: number;
  tecnicas: TecnicaElicitacion[];
}
export interface TurnoDialogo {
  numero: number;
  pregunta: string;
  respuesta: string;
  requerimiento: Libreta | null;
}
/** Estado del diálogo que conduce el servidor (borrador de CU-01). */
export interface EstadoDialogo {
  tecnicaElegida: TecnicaElicitacion | null;
  turnosMaximos: number;
  turnosRestantes: number;
  turnos: TurnoDialogo[];
  libreta: Libreta[];
  nodoActual: { intervencion: string; opciones: { id: number; pregunta: string }[] } | null;
}
export interface PistaOpcionDialogo {
  tipo: 'OPCION_DIALOGO';
  opcionId: number | null;
}

export type TipoPiezaHistoria = 'ROL' | 'FUNCIONALIDAD' | 'BENEFICIO' | 'DADO' | 'CUANDO' | 'ENTONCES';
export interface ContenidoHistorias {
  historias: { id: number; orden: number; necesidad: string; casillas: { id: number; tipo: TipoPiezaHistoria }[] }[];
  piezas: { id: number; tipo: TipoPiezaHistoria; texto: string }[];
}
export interface BorradorHistorias { colocaciones: { casillaId: number; piezaId: number }[] }
export interface PistaDistractores { tipo: 'DISTRACTORES_RETIRADOS'; piezaIds: number[] }
export interface RetroHistorias {
  mecanica: 'ARMADO_PIEZAS'; referenciaCompleta: boolean;
  historias: { historiaId: number; orden: number; necesidad: string; casillas: { casillaId: number; tipo: TipoPiezaHistoria; piezaElegida: string | null; acertada: boolean; /** RN-31 */ piezaCorrecta?: string | null }[] }[];
}

// CU-05 Simulador de escenarios de calidad
export type ParteEscenario = 'FUENTE' | 'ESTIMULO' | 'ARTEFACTO' | 'ENTORNO' | 'RESPUESTA';
export interface ContenidoEscenario {
  necesidadVaga: string;
  contextoApp: string;
  nombreMetrica: string;
  nombreCarga: string;
  unidades: { id: number; nombre: string }[];
  deslizadores: { valorMin: number; valorMax: number; paso: number; cargaMin: number; cargaMax: number; pasoCarga: number };
  limiteSimulaciones: number;
  partes: { parte: ParteEscenario; nombre: string; opciones: { id: number; orden: number; texto: string }[] }[];
}
export interface SimulacionGuardada {
  numero: number;
  valor: number;
  carga: number;
  valorApp: number;
  cumple: boolean;
}
export interface BorradorEscenario {
  elecciones: { parte: ParteEscenario; opcionId: number }[];
  valor: number | null;
  unidadId: number | null;
  carga: number | null;
  simulaciones: SimulacionGuardada[];
  simulacionesRestantes: number;
}
/** POST /intentos/:id/escenario/simular */
export interface ResultadoSimulacion extends SimulacionGuardada {
  restantes: number;
  /** Respuesta de la app a distintas cargas, para la gráfica frente al umbral. */
  curva: { carga: number; valorApp: number }[];
}
export interface PistaRango {
  tipo: 'RANGO_ESCENARIO';
  valorMin: number;
  valorMax: number;
  unidad: string | null;
  cargaMin: number;
  cargaMax: number;
}
export interface RetroEscenario {
  mecanica: 'SIMULADOR_ESCENARIOS';
  referenciaCompleta: boolean;
  necesidadVaga: string;
  nombreMetrica: string;
  nombreCarga: string;
  partes: { parte: ParteEscenario; nombre: string; elegida: string | null; acertada: boolean; /** RN-31 */ correcta?: string | null }[];
  medida: { valor: number | null; unidad: string | null; carga: number | null; unidadAcertada: boolean; dentroDelRango: boolean };
  simulacionesUsadas: number;
  limiteSimulaciones: number;
  /** RN-31 */
  rangoAceptable?: { valorMin: number; valorMax: number; cargaMin: number; cargaMax: number; unidad: string | null };
}

// CU-07 Expediente del proyecto
export type ModeloCicloVida = 'CASCADA' | 'MODELO_V' | 'INCREMENTAL' | 'ESPIRAL' | 'PROTOTIPOS' | 'AGIL';
export interface ContenidoExpediente {
  nombreProyecto: string;
  minimoVinculos: number;
  modelos: ModeloCicloVida[];
  caracteristicas: { id: number; nombre: string }[];
  documentos: {
    id: number;
    orden: number;
    tipo: 'MINUTA' | 'CORREO' | 'FICHA_TECNICA' | 'PRESUPUESTO';
    titulo: string;
    fragmentos: { id: number; orden: number; texto: string }[];
  }[];
}
export interface BorradorExpediente {
  evidencias: { fragmentoId: number; caracteristicaId: number | null }[];
  modelo: ModeloCicloVida | null;
  vinculos: number[];
}
export interface PistaDocumento {
  tipo: 'DOCUMENTO';
  documentoId: number | null;
}
export interface RetroExpediente {
  mecanica: 'EXPEDIENTE_PROYECTO';
  referenciaCompleta: boolean;
  nombreProyecto: string;
  modeloElegido: ModeloCicloVida | null;
  modeloAcertado: boolean;
  evidencias: {
    fragmentoId: number;
    texto: string;
    documento: string;
    caracteristicaElegida: string | null;
    relevante: boolean;
    /** RN-31 */
    caracteristicaCorrecta?: string | null;
    /** RN-31 */
    caracteristicaAcertada?: boolean;
  }[];
  vinculos: number;
  /** RN-31 */
  modeloCorrecto?: ModeloCicloVida;
  /** RN-31 */
  explicacion?: string;
  /** RN-31 */
  fragmentosRelevantes?: {
    fragmentoId: number;
    texto: string;
    documento: string;
    caracteristica: string | null;
    respaldaModelo: boolean;
    seleccionada: boolean;
  }[];
}

// ---------------------------------------------------------------------
// CU-14 Simulación de un proyecto por turnos (RF-21, RN-32)
// ---------------------------------------------------------------------
export interface IndicadoresProyecto {
  presupuesto: number;
  tiempo: number;
  satisfaccion: number;
}
export interface ContenidoSimulacion {
  nombreProyecto: string;
  contexto: string;
  totalTurnos: number;
  indicadoresIniciales: IndicadoresProyecto;
  /** Los seis modelos, en un orden que depende del intento. */
  modelos: ModeloCicloVida[];
}
export interface TurnoSimulacion {
  numero: number;
  titulo: string;
  descripcion: string;
  decisiones: { id: number; texto: string; descartada: boolean }[];
}
export interface EntradaBitacora {
  turno: number;
  evento: { titulo: string; descripcion: string };
  decision: string;
  consecuencia: string;
  indicadores: IndicadoresProyecto;
  cambio: IndicadoresProyecto;
}
/** Estado de la simulación que conduce el servidor (borrador de CU-14). */
export interface EstadoSimulacion {
  modeloElegido: ModeloCicloVida | null;
  indicadores: IndicadoresProyecto;
  turnosJugados: number;
  totalTurnos: number;
  fracasado: boolean;
  terminado: boolean;
  turnoActual: TurnoSimulacion | null;
  bitacora: EntradaBitacora[];
}
/** Respuesta de POST /intentos/:id/simulacion/decisiones. */
export interface ResultadoDecision {
  turno: number;
  decision: { id: number; texto: string };
  consecuencia: string;
  cambio: IndicadoresProyecto;
  indicadores: IndicadoresProyecto;
  fracasado: boolean;
  terminado: boolean;
  turnosJugados: number;
  totalTurnos: number;
  siguienteTurno: TurnoSimulacion | null;
}
export interface PistaDecision {
  tipo: 'DECISION_DESCARTADA';
  decisionId: number | null;
}
export interface RetroSimulacion {
  mecanica: 'SIMULACION_TURNOS';
  referenciaCompleta: boolean;
  nombreProyecto: string;
  modeloElegido: ModeloCicloVida | null;
  indicadores: IndicadoresProyecto;
  fracasado: boolean;
  turnosJugados: number;
  totalTurnos: number;
  turnosInadecuados: { turno: number; evento: string; decision: string }[];
  /** RN-31 */
  modeloAdecuado?: ModeloCicloVida;
  /** RN-31 */
  modeloAcertado?: boolean;
  /** RN-31 */
  explicacionModelo?: string;
  /** RN-31 */
  decisionesRecomendadas?: {
    turno: number;
    evento: string;
    recomendada: string | null;
    explicacion: string | null;
    tuDecision: string | null;
    tuCalidad: 'RECOMENDADA' | 'ACEPTABLE' | 'INADECUADA' | null;
    explicacionTuDecision: string | null;
  }[];
}

// ---------------------------------------------------------------------
// CU-15 Memorama de requerimientos y criterios de aceptación (RF-22, RN-33)
// ---------------------------------------------------------------------
export type LadoCarta = 'REQUERIMIENTO' | 'CRITERIO';
export interface CartaVista {
  posicion: number;
  lado: LadoCarta;
  texto: string;
}
export interface ContenidoMemorama {
  totalCartas: number;
  totalPares: number;
  intentosMaximos: number;
}
/** Estado del memorama que conduce el servidor (borrador de CU-15). */
export interface EstadoMemorama {
  totalCartas: number;
  totalPares: number;
  paresEncontrados: number;
  intentosMaximos: number;
  intentosUsados: number;
  intentosRestantes: number;
  terminado: boolean;
  cartaPendiente: CartaVista | null;
  emparejadas: { requerimiento: CartaVista; criterio: CartaVista }[];
  ayudaUsada: boolean;
}
/** Respuesta de POST /intentos/:id/memorama/cartas/:posicion/voltear. */
export type ResultadoVolteo =
  | { momento: 'PRIMERA'; carta: CartaVista }
  | {
      momento: 'SEGUNDA';
      primera: CartaVista;
      segunda: CartaVista;
      esPar: boolean;
      paresEncontrados: number;
      totalPares: number;
      intentosUsados: number;
      intentosRestantes: number;
      terminado: boolean;
    };
/** Al usar la ayuda trae las dos cartas del par; al retomar el intento solo el tipo. */
export interface PistaPar {
  tipo: 'PAR_REVELADO';
  cartas?: CartaVista[];
}
export interface RetroMemorama {
  mecanica: 'MEMORAMA';
  referenciaCompleta: boolean;
  paresEncontrados: number;
  totalPares: number;
  paresFaltantes: number;
  intentosUsados: number;
  intentosMaximos: number;
  encontrados: { requerimiento: string; criterio: string }[];
  /** RN-31 */
  noEncontrados?: { requerimiento: string; criterio: string; explicacion: string }[];
}

export type Pista =
  | PistaDistractores
  | PistaDependencia
  | PistaColumna
  | PistaPantalla
  | PistaRestriccion
  | PistaOpcionDialogo
  | PistaRango
  | PistaDocumento
  | PistaDecision
  | PistaPar;

/** POST /intentos/:id/ayuda */
export interface AyudaAplicada {
  intentoId: number;
  objetoId: number;
  pista: Pista;
  borradorActualizado?: BorradorMoscow;
}

// ---------------------------------------------------------------------
// Retroalimentación de cada mecánica
// ---------------------------------------------------------------------

/**
 * Los campos marcados «solo aprobado» (la respuesta de referencia) únicamente
 * llegan cuando el intento quedó aprobado (`referenciaCompleta`): un intento
 * no aprobado recibe solo lo que está mal.
 */
export interface RetroLineaTiempo {
  mecanica: 'LINEA_TIEMPO';
  referenciaCompleta: boolean;
  finCalculado: number;
  duracionMaximaSemanas: number;
  dentroDelPlazo: boolean;
  dependenciasIncumplidas: { bloque: string; requiere: string }[];
  entregablesMalAsociados: { entregable: string; faseElegida: string | null; faseCorrecta?: string }[];
  /** solo aprobado */
  planReferencia?: {
    bloqueId: number;
    nombre: string;
    tipo: TipoBloque;
    inicio: number;
    duracionSemanas: number;
    inicioElegido: number | null;
  }[];
  /** solo aprobado */
  finReferencia?: number;
}

export interface RetroMoscow {
  mecanica: 'TABLERO_MOSCOW';
  referenciaCompleta: boolean;
  capacidad: number;
  tarjetas: {
    tarjetaId: number;
    texto: string;
    puntos: number;
    columnaElegida: ColumnaMoscow | null;
    tipoElegido: TipoRequerimiento | null;
    /** solo aprobado */
    columnaCorrecta?: ColumnaMoscow;
    /** solo aprobado */
    tipoCorrecto?: TipoRequerimiento;
    columnaAcertada: boolean;
    tipoAcertado: boolean;
  }[];
  /** solo aprobado */
  ordenMustReferencia?: { tarjetaId: number; texto: string; orden: number }[];
  ordenMustConcordantes: number;
  ordenMustPares: number;
}

export interface RetroInspeccion {
  mecanica: 'INSPECCION_SISTEMA';
  referenciaCompleta: boolean;
  encontradas: {
    elementoId: number;
    etiqueta: string;
    pantalla: string;
    /** solo aprobado */
    atributoCorrecto?: AtributoCalidad;
    atributoElegido: AtributoCalidad | null;
    atributoAcertado: boolean;
    /** solo aprobado */
    explicacion?: string;
  }[];
  /** Cuántas fallas faltaron (sin decir cuáles); solo en intentos no aprobados. */
  fallasNoEncontradas?: number;
  /** solo aprobado */
  noEncontradas?: {
    elementoId: number;
    etiqueta: string;
    pantallaId: number;
    pantalla: string;
    atributoCorrecto: AtributoCalidad;
    explicacion: string;
  }[];
  marcasSinFalla: { elementoId: number; etiqueta: string; pantalla: string }[];
}

export interface RetroPresupuesto {
  mecanica: 'REPARTO_PRESUPUESTO';
  referenciaCompleta: boolean;
  presupuesto: number;
  atributos: {
    atributoEscenarioId: number;
    atributo: AtributoCalidad;
    asignado: number;
    /** solo aprobado */
    referencia?: number;
    medidor: number;
    /** solo aprobado */
    medidorReferencia?: number;
    minimo: number | null;
    cumple: boolean | null;
  }[];
  restriccionesCumplidas: number;
  restriccionesTotales: number;
  justificacionElegida: { id: number; texto: string } | null;
  /** solo aprobado */
  justificacionCorrecta?: { id: number; texto: string } | null;
  justificacionAcertada: boolean;
}

export interface RetroDialogo {
  mecanica: 'DIALOGO_STAKEHOLDER';
  referenciaCompleta: boolean;
  tecnicaElegida: TecnicaElicitacion | null;
  /** solo aprobado */
  tecnicaCorrecta?: TecnicaElicitacion;
  /** solo en intentos no aprobados */
  tecnicaAcertada?: boolean;
  descubiertos: Libreta[];
  /** solo aprobado */
  noDescubiertos?: Libreta[];
  /** solo en intentos no aprobados */
  noDescubiertosCantidad?: number;
  preguntasImproductivas: number;
  turnosUsados: number;
  turnosMaximos: number;
}

export type Retroalimentacion =
  | RetroExpediente
  | RetroEscenario
  | RetroHistorias
  | RetroLineaTiempo
  | RetroMoscow
  | RetroInspeccion
  | RetroPresupuesto
  | RetroDialogo
  | RetroSimulacion
  | RetroMemorama;

// ---------------------------------------------------------------------
// Perfil y sesión
// ---------------------------------------------------------------------

export interface Racha {
  diasActuales: number;
  diasRecord: number;
  multiplicadorQP: number;
}

/** GET /auth/perfil */
export interface PerfilEstudiante {
  id: number;
  email: string;
  nombreAventurero: string;
  avatar: string | null;
  nivel: number;
  xpTotal: number;
  xpSiguienteNivel: number;
  qpTotal: number;
  racha: Racha | null;
}

/** POST /auth/login y POST /auth/registro */
export interface Sesion {
  accessToken: string;
  estudiante: PerfilEstudiante;
}

export interface Credenciales {
  email: string;
  password: string;
}

export interface DatosRegistro extends Credenciales {
  nombreAventurero: string;
}

export interface ObjetoTienda {
  objetoId: number;
  nombre: string;
  tipo: 'POCION' | 'PERGAMINO' | 'RELIQUIA';
  costoQP: number;
  efecto: string;
  rareza: string;
  tema: TemaFase | null;
  dondeSeUsa: string;
  unidades: number;
  equipado: boolean;
}

/** GET /tienda (CU-12). */
export interface Tienda {
  saldoQP: number;
  maxUnidadesPorObjeto: number;
  maxEquipados: number;
  equipados: number;
  catalogo: ObjetoTienda[];
}

export interface ObjetoDetalle extends ObjetoTienda {
  retos: { retoId: number; titulo: string; fase: string }[];
}

export interface CompraRealizada {
  compraId: number;
  objetoId: number;
  nombre: string;
  cantidad: number;
  qpPagados: number;
  saldoQP: number;
  unidades: number;
  equipado: boolean;
}

export interface ObjetoInventario {
  objetoId: number;
  nombre: string;
  tipo: string;
  efecto: string;
  rareza: string;
  tema: TemaFase | null;
  dondeSeUsa: string;
  cantidad: number;
  equipado: boolean;
}

// ---------- CU-09 Repaso con tarjetas ----------

export type Autoevaluacion = 'LO_SABIA' | 'DUDE' | 'NO_LO_SABIA';

export interface TemaEstudio {
  faseId: number;
  orden: number;
  nombre: string;
  tema: TemaFase;
  estado: string;
  bloqueado: boolean;
  totalTarjetas: number;
  tarjetasParaHoy: number;
  sesionPendiente: boolean;
  dominio: number | null;
}

export interface MaterialTema {
  faseId: number;
  nombre: string;
  tema: TemaFase;
  explicacion: string;
  ejemplos: { orden: number; titulo: string; texto: string }[];
  glosario: { termino: string; definicion: string }[];
  totalTarjetas: number;
  sesionPendiente: boolean;
}

export interface TarjetaRepaso {
  tarjetaId: number;
  posicion: number;
  frente: string;
  reverso: string;
}

export interface SesionRepaso {
  sesionId: number;
  faseId: number;
  nombre: string;
  retomada: boolean;
  terminada: boolean;
  total: number;
  completadas: number;
  pendientes: number;
  tarjetaActual: TarjetaRepaso | null;
  resumen: { sabidas: number; dudadas: number; noSabidas: number; xpOtorgada: number; dominio: number } | null;
}

// ---------- CU-10 Diagnóstico y plan de estudio ----------

export interface PreguntaDiagnostico {
  preguntaId: number;
  orden: number;
  enunciado: string;
  opciones: { opcionId: number; texto: string }[];
}

export interface DiagnosticoIniciado {
  diagnosticoId: number;
  preguntas: PreguntaDiagnostico[];
}

export interface ResultadoTema {
  tema: TemaFase;
  nombre: string;
  aciertos: number;
  preguntas: number;
  porcentaje: number;
  dominio: number;
  debil: boolean;
}

export interface RevisionPregunta {
  preguntaId: number;
  enunciado: string;
  opcionElegidaId: number;
  opcionCorrectaId: number;
  correcta: boolean;
  explicacion: string | null;
}

export interface ActividadPlan {
  actividadId: number;
  orden: number;
  tipo: 'RETO' | 'REPASO' | 'DUELO';
  tema: TemaFase;
  temaNombre: string;
  faseId: number;
  retoId: number | null;
  retoTitulo: string | null;
  motivo: string;
  hecha: boolean;
}

export interface PlanEstudio {
  planId: number;
  estado: 'PROPUESTO' | 'ACTIVO' | 'REEMPLAZADO';
  esPlanMejora: boolean;
  creadoEn: string;
  aceptadoEn: string | null;
  actividades: ActividadPlan[];
  avance: { hechas: number; total: number; porcentaje: number };
}

export interface DiagnosticoTerminado {
  diagnosticoId: number;
  resultados: ResultadoTema[];
  revision: RevisionPregunta[];
  plan: PlanEstudio;
}

// ---------- Preguntas cronometradas (CU-11 reto diario y CU-13 duelos) ----------

/** Pregunta habilitada por el servidor: nunca incluye la opción correcta. */
export interface PreguntaCronometrada {
  numero: number;
  total: number;
  enunciado: string;
  opciones: { opcionId: number; texto: string }[];
  limiteSegundos: number;
  segundosRestantes: number;
}

/** Retroalimentación después de responder (la opción correcta se revela solo entonces). */
export interface RetroPregunta {
  correcta: boolean;
  tiempoAgotado: boolean;
}

// ---------- CU-11 Reto diario ----------

export interface RachaDiaria {
  diasActuales: number;
  diasRecord: number;
  multiplicadorQP: number;
}

export interface ResultadoRetoDiario {
  aciertos: number;
  total: number;
  porcentaje: number;
  xpOtorgada: number;
  qpOtorgado: number;
  multiplicadorAplicado: number;
  logroRacha: boolean;
  racha: RachaDiaria;
}

export interface EstadoRetoDiario {
  retoDiarioId: number;
  dia: string;
  multiplicador: number;
  total: number;
  resueltas: number;
  siguiente: number | null;
  segundosRestantes: number | null;
  terminado: boolean;
  preguntas: { numero: number; entregada: boolean; correcta: boolean | null }[];
  resultado: ResultadoRetoDiario | null;
}

export interface HoyRetoDiario {
  dia: string;
  racha: RachaDiaria;
  reglas: {
    preguntas: number;
    segundosPorPregunta: number;
    porcentajeRacha: number;
    xpPorAcierto: number;
    qpPorAcierto: number;
  };
  estado: 'DISPONIBLE' | 'EN_CURSO' | 'TERMINADO';
  reto: EstadoRetoDiario | null;
  segundosHastaSiguiente: number | null;
}

export interface RespuestaRetoDiario extends RetroPregunta {
  numero: number;
  /** Número de la pregunta que sigue; null si el reto terminó. */
  siguiente: number | null;
  /** Aciertos acumulados. */
  aciertos: number;
  terminado: boolean;
  estado: EstadoRetoDiario;
}

// ---------- CU-13 Duelos ----------

export interface Rival {
  nombreAventurero: string;
  nivel: number;
  temasEnComun: { tema: TemaFase; nombre: string }[];
  duelos: { ganados: number; perdidos: number; empatados: number };
}

export interface ResultadoParticipante {
  porcentaje: number;
  segundosTotales: number;
  xpOtorgada: number;
}

export interface Duelo {
  dueloId: number;
  tema: TemaFase;
  temaNombre: string;
  estado: 'PENDIENTE' | 'ACEPTADO' | 'TERMINADO' | 'RECHAZADO' | 'EXPIRADO';
  rol: 'RETADOR' | 'RETADO';
  rival: { nombreAventurero: string; nivel: number };
  creadoEn: string;
  expiraEn: string;
  miRonda: { total: number; resueltas: number; siguiente: number | null; terminada: boolean; segundosRestantes: number | null };
  miResultado: ResultadoParticipante | null;
  accion: 'ACEPTAR_O_RECHAZAR' | 'JUGAR_RONDA' | 'ESPERAR_RIVAL' | 'VER_RESULTADO' | null;
  resultado: {
    yo: ResultadoParticipante;
    rival: ResultadoParticipante;
    ganador: 'YO' | 'RIVAL' | 'EMPATE';
    revision: {
      numero: number;
      enunciado: string;
      opcionElegidaId: number | null;
      opcionCorrectaId: number;
      correcta: boolean;
      explicacion: string | null;
    }[];
  } | null;
}

export interface ListaDuelos {
  pendientes: Duelo[];
  porJugar: Duelo[];
  enEspera: Duelo[];
  historial: Duelo[];
  limitePendientes: number;
  activos: number;
}

export interface AvisoDuelo {
  /** INVITACION: me retaron; CIERRE (D-001): mi duelo como retador fue rechazado o expiró, sin XP. */
  tipo: 'INVITACION' | 'CIERRE';
  dueloId: number;
  retador: { nombreAventurero: string; nivel: number };
  /** El otro participante: quien me retó (INVITACION) o a quien reté (CIERRE). */
  rival: { nombreAventurero: string; nivel: number };
  estado: 'PENDIENTE' | 'RECHAZADO' | 'EXPIRADO';
  xpOtorgada: number;
  tema: TemaFase;
  temaNombre: string;
  expiraEn: string;
}

export interface RespuestaDuelo {
  numero: number;
  registrada: boolean;
  rondaTerminada: boolean;
  duelo: Duelo;
}

// ---------- RF-20 Clasificación y RF-19 Perfil ----------

export interface FilaClasificacion {
  posicion: number;
  nombreAventurero: string;
  nivel: number;
  xpTotal: number;
  estrellas: number;
  esYo: boolean;
}

export interface Clasificacion {
  calculadaEn: string;
  totalEstudiantes: number;
  filas: FilaClasificacion[];
  miPosicion: number;
}

export interface EstrellasFase {
  faseId: number;
  orden: number;
  nombre: string;
  tema: TemaFase;
  retosAprobados: number;
  totalRetos: number;
  estrellas: number;
  estrellasMaximas: number;
  calificacionEstrellasFase: number | null;
}

export interface PerfilCompleto {
  nombreAventurero: string;
  email: string;
  avatar: string | null;
  nivel: number;
  xpTotal: number;
  xpSiguienteNivel: number;
  xpNivelActual: number;
  qpTotal: number;
  racha: RachaDiaria;
  estrellasTotales: number;
  estrellasPorFase: EstrellasFase[];
  inventario: ObjetoInventario[];
  maxEquipados: number;
  planActivo: PlanEstudio | null;
}
