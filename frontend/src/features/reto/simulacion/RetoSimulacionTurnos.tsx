import React, { useEffect, useMemo, useRef, useState } from 'react';
import { decidirSimulacion, elegirModeloSimulacion } from '../../../services/api';
import { mensajeDeError } from '../../../services/errores';
import type {
  ContenidoSimulacion,
  EstadoSimulacion,
  IndicadoresProyecto,
  ModeloCicloVida,
  Pista,
  ResultadoDecision,
} from '../../../types';
import { NOMBRE_MODELO } from '../expediente/modelos';
import type { EstadoEnvio } from '../tipos';

/**
 * CU-14 Dirigir un proyecto en una simulación por turnos (RF-21, RN-32).
 * La simulación la conduce el servidor turno por turno: aquí solo llega el evento actual y el texto de las decisiones.
 * La calidad de cada decisión, sus efectos y el modelo adecuado no existen en el navegador; la consecuencia y el
 * cambio de cada indicador aparecen DESPUÉS de elegir (paso 6).
 */
const DESCRIPCION_MODELO: Record<ModeloCicloVida, string> = {
  CASCADA: 'Etapas en secuencia: cada una empieza cuando termina la anterior.',
  MODELO_V: 'Como la cascada, pero cada etapa de construcción tiene su etapa de pruebas asociada.',
  INCREMENTAL: 'Se entrega el sistema por partes, cada una más completa que la anterior.',
  ESPIRAL: 'Ciclos repetidos que analizan los riesgos antes de avanzar.',
  PROTOTIPOS: 'Se construyen versiones de prueba para aclarar lo que quiere el cliente.',
  AGIL: 'Iteraciones cortas, con cambios bienvenidos y retroalimentación constante del cliente.',
};

const INDICADORES: { clave: keyof IndicadoresProyecto; nombre: string; icono: string }[] = [
  { clave: 'presupuesto', nombre: 'Presupuesto', icono: 'payments' },
  { clave: 'tiempo', nombre: 'Tiempo', icono: 'schedule' },
  { clave: 'satisfaccion', nombre: 'Satisfacción del cliente', icono: 'sentiment_satisfied' },
];

/** Tras la última decisión se deja leer la consecuencia unos segundos antes de enviar sola la simulación. */
const MS_ANTES_DE_ENVIAR = 3500;

function colorDe(valor: number): string {
  if (valor <= 25) return 'bg-error';
  if (valor <= 50) return 'bg-primary';
  return 'bg-gradient-to-r from-tertiary to-secondary';
}

const Cambio: React.FC<{ nombre: string; valor: number }> = ({ nombre, valor }) => (
  <li
    className={`flex items-center gap-1 font-label-md text-label-md font-bold ${
      valor > 0 ? 'text-tertiary' : valor < 0 ? 'text-error' : 'text-on-surface-variant'
    }`}
    data-cambio={nombre}
  >
    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
      {valor > 0 ? 'arrow_drop_up' : valor < 0 ? 'arrow_drop_down' : 'remove'}
    </span>
    {nombre}: {valor > 0 ? `▲ +${valor}` : valor < 0 ? `▼ −${Math.abs(valor)}` : '= 0'}
  </li>
);

interface Props {
  intentoId: number;
  contenido: ContenidoSimulacion;
  estadoInicial: EstadoSimulacion;
  pista: Pista | null;
  deshabilitado: boolean;
  onEstado: (estado: EstadoEnvio) => void;
  /** CU-14, paso 7: al terminar los turnos (o al fracasar) la simulación se envía sola. */
  onEnviarAutomatico: () => void;
  onError: (mensaje: string) => void;
}

export const RetoSimulacionTurnos: React.FC<Props> = ({
  intentoId,
  contenido,
  estadoInicial,
  pista,
  deshabilitado,
  onEstado,
  onEnviarAutomatico,
  onError,
}) => {
  const [estado, setEstado] = useState<EstadoSimulacion>(estadoInicial);
  const [modeloPendiente, setModeloPendiente] = useState<ModeloCicloVida | null>(estadoInicial.modeloElegido);
  /** Resultado de la última decisión: se muestra antes de pasar al siguiente turno. */
  const [resultado, setResultado] = useState<ResultadoDecision | null>(null);
  const [bitacoraAbierta, setBitacoraAbierta] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const enviado = useRef(false);
  const decidioAqui = useRef(false);

  const decisionDeLaPistaId = pista?.tipo === 'DECISION_DESCARTADA' ? pista.decisionId : null;
  const descartadaDelTurno = estado.turnoActual?.decisiones.find(
    (decision) => decision.descartada || decision.id === decisionDeLaPistaId,
  );
  const turnosPendientes = estado.totalTurnos - estado.turnosJugados;

  useEffect(() => {
    const faltantes: string[] = [];
    if (estado.modeloElegido === null) faltantes.push('Falta elegir el modelo de ciclo de vida');
    if (!estado.fracasado && turnosPendientes > 0) {
      faltantes.push(turnosPendientes === 1 ? 'Falta 1 turno por decidir' : `Faltan ${turnosPendientes} turnos por decidir`);
    }
    onEstado({ faltantes });
  }, [estado.modeloElegido, estado.fracasado, turnosPendientes, onEstado]);

  // Paso 7 y FE1: al terminar, la simulación se envía sola (con una pausa si el estudiante acaba de decidir).
  useEffect(() => {
    if (!estado.terminado || enviado.current) return;
    const espera = decidioAqui.current ? MS_ANTES_DE_ENVIAR : 0;
    const id = window.setTimeout(() => {
      if (enviado.current) return;
      enviado.current = true;
      onEnviarAutomatico();
    }, espera);
    return () => window.clearTimeout(id);
  }, [estado.terminado, onEnviarAutomatico]);

  const bloqueado = ocupado || deshabilitado;

  const comenzar = async () => {
    if (modeloPendiente === null) return;
    setOcupado(true);
    setAviso(null);
    try {
      setEstado(await elegirModeloSimulacion<EstadoSimulacion>(intentoId, modeloPendiente));
    } catch (e) {
      onError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  };

  const decidir = async (decisionId: number) => {
    setOcupado(true);
    setAviso(null);
    try {
      const r = await decidirSimulacion<ResultadoDecision>(intentoId, decisionId);
      decidioAqui.current = true;
      setResultado(r);
      setEstado((previo) => ({
        ...previo,
        indicadores: r.indicadores,
        turnosJugados: r.turnosJugados,
        fracasado: r.fracasado,
        terminado: r.terminado,
        turnoActual: previo.turnoActual,
        bitacora: [
          ...previo.bitacora,
          {
            turno: r.turno,
            evento: { titulo: previo.turnoActual?.titulo ?? '', descripcion: previo.turnoActual?.descripcion ?? '' },
            decision: r.decision.texto,
            consecuencia: r.consecuencia,
            indicadores: r.indicadores,
            cambio: r.cambio,
          },
        ],
      }));
    } catch (e) {
      // FE2: las decisiones de un turno cerrado no se pueden deshacer.
      const mensaje = mensajeDeError(e);
      setAviso(mensaje);
      onError(mensaje);
    } finally {
      setOcupado(false);
    }
  };

  const continuar = () => {
    if (!resultado) return;
    setEstado((previo) => ({ ...previo, turnoActual: resultado.siguienteTurno }));
    setResultado(null);
  };

  const modelo = estado.modeloElegido;
  const eligiendoModelo = modelo === null;
  const turnoMostrado = resultado ? resultado.turno : estado.turnoActual?.numero ?? Math.min(estado.turnosJugados + 1, estado.totalTurnos);
  const indicadorEnCero = useMemo(
    () => INDICADORES.find((i) => estado.indicadores[i.clave] <= 0)?.nombre ?? null,
    [estado.indicadores],
  );

  return (
    <div className="flex flex-col gap-space-md">
      {/* Indicadores y turno siempre visibles (RNF-US-05) */}
      <section
        aria-label="Indicadores del proyecto"
        className="sticky top-40 z-20 bg-surface-container-low/95 backdrop-blur-md rounded-xl p-space-md shadow-xl border border-surface-container-high/40"
      >
        <div className="flex flex-wrap items-center justify-between gap-space-sm mb-space-sm">
          <h2 className="font-title-md text-title-md text-on-surface font-bold flex items-center gap-space-xs">
            <span className="material-symbols-outlined text-secondary" aria-hidden="true">
              monitoring
            </span>
            {contenido.nombreProyecto}
          </h2>
          <div className="flex items-center gap-space-sm">
            <span
              id="turno-actual"
              className="px-space-sm py-0.5 rounded-full bg-surface-container-high text-on-surface font-label-md text-label-md font-bold"
            >
              Turno {turnoMostrado} de {estado.totalTurnos}
            </span>
            {modelo && (
              <span className="px-space-sm py-0.5 rounded-full bg-secondary-container/40 text-secondary font-label-md text-label-md font-bold" id="modelo-elegido">
                {NOMBRE_MODELO[modelo]}
              </span>
            )}
            <button
              type="button"
              id="btn-bitacora"
              onClick={() => setBitacoraAbierta(true)}
              className="px-space-md py-space-xs rounded-lg bg-surface-container-high hover:bg-surface-bright text-on-surface font-label-md text-label-md font-bold flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                history_edu
              </span>
              Bitácora
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-md">
          {INDICADORES.map((i) => {
            const valor = estado.indicadores[i.clave];
            return (
              <div key={i.clave} data-indicador={i.clave}>
                <div className="flex justify-between font-label-md text-label-md text-on-surface-variant mb-1">
                  <span className="flex items-center gap-1">
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      {i.icono}
                    </span>
                    {i.nombre}
                  </span>
                  <span className="font-bold text-on-surface" id={`valor-${i.clave}`}>
                    {valor} / 100
                  </span>
                </div>
                <div
                  className="w-full h-3 rounded-full bg-surface-container-highest overflow-hidden"
                  role="progressbar"
                  aria-label={i.nombre}
                  aria-valuenow={valor}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div className={`h-full transition-all duration-500 ${colorDe(valor)}`} style={{ width: `${valor}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {eligiendoModelo ? (
        /* Paso 3: elección del modelo */
        <section aria-label="Elección del modelo" className="bg-surface-container-low rounded-xl p-space-lg shadow-xl border border-surface-container-high/40">
          <h2 className="font-title-lg text-title-lg text-on-surface font-bold mb-1">1. Elige el modelo de ciclo de vida</h2>
          <p className="font-body-md text-body-md text-on-surface-variant mb-space-md">{contenido.contexto}</p>
          <div role="radiogroup" aria-label="Modelo de ciclo de vida" className="grid grid-cols-1 md:grid-cols-2 gap-space-sm">
            {contenido.modelos.map((m) => (
              <label
                key={m}
                className={`flex items-start gap-space-sm p-space-md rounded-xl cursor-pointer border transition-all ${
                  modeloPendiente === m ? 'bg-primary-container/15 border-primary-container' : 'bg-surface-container-high border-transparent hover:bg-surface-bright'
                }`}
              >
                <input
                  type="radio"
                  name="modelo-simulacion"
                  value={m}
                  checked={modeloPendiente === m}
                  disabled={bloqueado}
                  onChange={() => setModeloPendiente(m)}
                  className="mt-1 accent-primary-container"
                />
                <span>
                  <span className="block font-title-md text-title-md text-on-surface">{NOMBRE_MODELO[m]}</span>
                  <span className="block font-body-sm text-body-sm text-on-surface-variant">{DESCRIPCION_MODELO[m]}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="flex justify-end mt-space-md">
            <button
              type="button"
              id="btn-comenzar"
              disabled={bloqueado || modeloPendiente === null}
              onClick={() => void comenzar()}
              className="px-space-xl py-space-sm rounded-xl bg-primary-container hover:bg-primary disabled:opacity-50 text-on-primary-container font-title-md text-title-md font-bold"
            >
              {ocupado ? 'Preparando...' : 'Comenzar el proyecto'}
            </button>
          </div>
        </section>
      ) : resultado ? (
        /* Paso 6: consecuencia de la decisión y cambio de cada indicador */
        <section aria-label="Consecuencia de tu decisión" className="bg-surface-container-low rounded-xl p-space-lg shadow-xl border border-surface-container-high/40 flex flex-col gap-space-sm" data-resultado-decision>
          <h2 className="font-title-lg text-title-lg text-on-surface font-bold">Turno {resultado.turno}: tu decisión</h2>
          <p className="font-body-md text-body-md text-on-surface italic">«{resultado.decision.texto}»</p>
          <p className="font-body-md text-body-md text-on-surface" id="consecuencia">
            {resultado.consecuencia}
          </p>
          <ul className="flex flex-wrap gap-space-md" aria-label="Cambio de los indicadores">
            <Cambio nombre="Presupuesto" valor={resultado.cambio.presupuesto} />
            <Cambio nombre="Tiempo" valor={resultado.cambio.tiempo} />
            <Cambio nombre="Satisfacción" valor={resultado.cambio.satisfaccion} />
          </ul>
          {resultado.fracasado && (
            <p role="alert" className="bg-error-container/20 text-error rounded-xl p-space-md font-title-md text-title-md" id="aviso-fracaso">
              El proyecto fracasó: {indicadorEnCero ? `el indicador de ${indicadorEnCero.toLowerCase()} llegó a 0` : 'un indicador llegó a 0'}. Se enviará tu simulación.
            </p>
          )}
          {resultado.terminado ? (
            <p className="font-body-md text-body-md text-on-surface-variant" role="status">
              {resultado.fracasado ? 'La simulación terminó.' : 'Completaste todos los turnos.'} Enviando tu simulación...
            </p>
          ) : (
            <button
              type="button"
              id="btn-continuar"
              onClick={continuar}
              className="self-end px-space-lg py-space-sm rounded-lg bg-primary-container hover:bg-primary text-on-primary-container font-title-md text-title-md font-bold"
            >
              Continuar al turno {resultado.turno + 1}
            </button>
          )}
        </section>
      ) : estado.turnoActual ? (
        /* Pasos 4 y 5: el evento del turno y sus decisiones */
        <section aria-label={`Turno ${estado.turnoActual.numero}`} className="bg-surface-container-low rounded-xl p-space-lg shadow-xl border border-surface-container-high/40 flex flex-col gap-space-sm">
          <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">Evento del turno {estado.turnoActual.numero}</span>
          <h2 className="font-title-lg text-title-lg text-on-surface font-bold" id="evento-titulo">
            {estado.turnoActual.titulo}
          </h2>
          <p className="font-body-md text-body-md text-on-surface-variant">{estado.turnoActual.descripcion}</p>
          <h3 className="font-title-md text-title-md text-on-surface font-bold mt-space-sm">¿Qué decides?</h3>
          <ul className="flex flex-col gap-space-xs">
            {estado.turnoActual.decisiones.map((d) => {
              const descartada = d.id === descartadaDelTurno?.id;
              return (
                <li key={d.id}>
                  <button
                    type="button"
                    data-decision-id={d.id}
                    disabled={bloqueado || descartada}
                    aria-disabled={descartada || undefined}
                    onClick={() => void decidir(d.id)}
                    className={`w-full text-left px-space-md py-space-sm rounded-lg font-body-md text-body-md transition-all flex items-start gap-space-sm border ${
                      descartada
                        ? 'bg-surface-container-lowest text-on-surface-variant line-through border-dashed border-outline-variant/50 opacity-60 cursor-not-allowed'
                        : 'bg-surface-container-high hover:bg-surface-bright text-on-surface border-transparent hover:border-primary disabled:opacity-60'
                    }`}
                  >
                    <span className="material-symbols-outlined text-primary text-title-md shrink-0" aria-hidden="true">
                      {descartada ? 'block' : 'radio_button_unchecked'}
                    </span>
                    <span>
                      {d.texto}
                      {descartada && <span className="no-underline block font-label-sm text-label-sm text-tertiary">Descartada por la ayuda</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="font-body-sm text-body-sm text-on-surface-variant">Las decisiones no se pueden deshacer.</p>
          {aviso && (
            <p className="font-body-md text-body-md text-error" role="alert" data-aviso-turno-cerrado>
              {aviso}
            </p>
          )}
          {descartadaDelTurno && (
            <p className="font-body-sm text-body-sm text-tertiary" role="note" data-pista="decision">
              <strong>Pista:</strong> la ayuda descartó una decisión inadecuada de ese turno.
            </p>
          )}
        </section>
      ) : (
        <p className="bg-surface-container-low rounded-xl p-space-lg text-on-surface-variant" role="status">
          La simulación terminó. Enviando tu simulación...
        </p>
      )}

      {/* FA4: bitácora del proyecto */}
      {bitacoraAbierta && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-surface-container-lowest/70 backdrop-blur-sm"
          onClick={() => setBitacoraAbierta(false)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="bitacora-titulo"
            className="bg-surface-container w-full max-w-lg h-full overflow-y-auto p-space-lg shadow-2xl border-l border-primary-container/40 flex flex-col gap-space-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-space-sm">
              <h2 id="bitacora-titulo" className="font-headline-sm text-headline-sm text-on-surface">
                Bitácora del proyecto
              </h2>
              <button
                type="button"
                aria-label="Cerrar la bitácora"
                onClick={() => setBitacoraAbierta(false)}
                className="text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            {estado.bitacora.length === 0 ? (
              <p className="font-body-md text-body-md text-on-surface-variant" id="bitacora-vacia">
                Todavía no tomas ninguna decisión. Aquí aparecerá cada turno con su evento, tu decisión y su efecto.
              </p>
            ) : (
              <ol className="flex flex-col gap-space-md">
                {estado.bitacora.map((b) => (
                  <li key={b.turno} data-bitacora-turno={b.turno} className="bg-surface-container-high rounded-xl p-space-md flex flex-col gap-1">
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">Turno {b.turno}</span>
                    <p className="font-title-md text-title-md text-on-surface">{b.evento.titulo}</p>
                    <p className="font-body-sm text-body-sm text-on-surface">
                      <strong>Decidiste:</strong> {b.decision}
                    </p>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">{b.consecuencia}</p>
                    <ul className="flex flex-wrap gap-space-sm">
                      <Cambio nombre="Presupuesto" valor={b.cambio.presupuesto} />
                      <Cambio nombre="Tiempo" valor={b.cambio.tiempo} />
                      <Cambio nombre="Satisfacción" valor={b.cambio.satisfaccion} />
                    </ul>
                    <p className="font-label-sm text-label-sm text-on-surface-variant">
                      Después: presupuesto {b.indicadores.presupuesto}, tiempo {b.indicadores.tiempo}, satisfacción {b.indicadores.satisfaccion}.
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};
