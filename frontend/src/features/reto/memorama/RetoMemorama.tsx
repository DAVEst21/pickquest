import React, { useEffect, useRef, useState } from 'react';
import { voltearCarta } from '../../../services/api';
import { mensajeDeError } from '../../../services/errores';
import type { CartaVista, ContenidoMemorama, EstadoMemorama, LadoCarta, Pista, ResultadoVolteo } from '../../../types';
import type { EstadoEnvio } from '../tipos';

/**
 * CU-15 Emparejar requerimientos con sus criterios de aceptación en un memorama (RF-22, RN-33).
 * El tablero vive en el servidor: aquí solo se conoce el texto de las cartas ya volteadas o ya emparejadas. Voltear una
 * carta es una operación del servidor; la segunda carta de cada pareja consume un intento y dice si forman par.
 */
const MS_VOLTEAR_DE_NUEVO = 1500;
const MS_AYUDA_VISIBLE = 3000;
const MS_ANTES_DE_ENVIAR = 1800;

const LADO: Record<LadoCarta, { nombre: string; icono: string; color: string }> = {
  REQUERIMIENTO: { nombre: 'Requerimiento', icono: 'assignment', color: 'border-secondary text-secondary' },
  CRITERIO: { nombre: 'Criterio de aceptación', icono: 'rule', color: 'border-tertiary text-tertiary' },
};

interface Props {
  intentoId: number;
  contenido: ContenidoMemorama;
  estadoInicial: EstadoMemorama;
  pista: Pista | null;
  deshabilitado: boolean;
  onEstado: (estado: EstadoEnvio) => void;
  /** CU-15, paso 7: al encontrar todos los pares o agotar los intentos (FE1) el memorama se envía solo. */
  onEnviarAutomatico: () => void;
  onError: (mensaje: string) => void;
}

export const RetoMemorama: React.FC<Props> = ({
  intentoId,
  contenido,
  estadoInicial,
  pista,
  deshabilitado,
  onEstado,
  onEnviarAutomatico,
  onError,
}) => {
  const [estado, setEstado] = useState<EstadoMemorama>(estadoInicial);
  /** Cartas boca arriba que todavía no forman par (la pendiente y, un instante, las dos de un intento fallido). */
  const [reveladas, setReveladas] = useState<Map<number, CartaVista>>(
    () => new Map(estadoInicial.cartaPendiente ? [[estadoInicial.cartaPendiente.posicion, estadoInicial.cartaPendiente]] : []),
  );
  /** Las dos cartas que muestra la ayuda durante unos segundos. */
  const [deLaAyuda, setDeLaAyuda] = useState<CartaVista[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ultimo, setUltimo] = useState<'PAR' | 'NO_PAR' | null>(null);
  const enviado = useRef(false);
  const jugoAqui = useRef(false);
  const ayudaMostrada = useRef<unknown>(null);

  const emparejadas = new Map<number, CartaVista>();
  for (const p of estado.emparejadas) {
    emparejadas.set(p.requerimiento.posicion, p.requerimiento);
    emparejadas.set(p.criterio.posicion, p.criterio);
  }

  useEffect(() => {
    onEstado({ faltantes: estado.terminado ? [] : ['Encuentra todos los pares o agota los intentos para enviar'] });
  }, [estado.terminado, onEstado]);

  // Paso 7 y FE1: al terminar, el memorama se envía solo (con una pausa si el estudiante acaba de jugar).
  useEffect(() => {
    if (!estado.terminado || enviado.current) return;
    const id = window.setTimeout(
      () => {
        if (enviado.current) return;
        enviado.current = true;
        onEnviarAutomatico();
      },
      jugoAqui.current ? MS_ANTES_DE_ENVIAR + MS_VOLTEAR_DE_NUEVO : 0,
    );
    return () => window.clearTimeout(id);
  }, [estado.terminado, onEnviarAutomatico]);

  // FA2: al usar la ayuda se muestran unos segundos las dos cartas de un par (no consume intento).
  useEffect(() => {
    if (pista?.tipo !== 'PAR_REVELADO' || !pista.cartas || ayudaMostrada.current === pista) return;
    ayudaMostrada.current = pista;
    setDeLaAyuda(pista.cartas);
    const id = window.setTimeout(() => setDeLaAyuda([]), MS_AYUDA_VISIBLE);
    return () => window.clearTimeout(id);
  }, [pista]);

  const ayudaYaUsada = estado.ayudaUsada || pista?.tipo === 'PAR_REVELADO';
  const bloqueado = ocupado || deshabilitado || deLaAyuda.length > 0;

  const voltear = async (posicion: number) => {
    if (bloqueado || estado.terminado) return;
    setOcupado(true);
    setAviso(null);
    try {
      const r = await voltearCarta<ResultadoVolteo>(intentoId, posicion);
      jugoAqui.current = true;
      if (r.momento === 'PRIMERA') {
        setReveladas((previo) => new Map(previo).set(r.carta.posicion, r.carta));
        setEstado((previo) => ({ ...previo, cartaPendiente: r.carta }));
        setUltimo(null);
        return;
      }
      // Segunda carta: se muestran las dos y se consume un intento.
      setReveladas((previo) => new Map(previo).set(r.segunda.posicion, r.segunda));
      setUltimo(r.esPar ? 'PAR' : 'NO_PAR');
      setEstado((previo) => ({
        ...previo,
        cartaPendiente: null,
        paresEncontrados: r.paresEncontrados,
        intentosUsados: r.intentosUsados,
        intentosRestantes: r.intentosRestantes,
        terminado: r.terminado,
        emparejadas: r.esPar
          ? [
              ...previo.emparejadas,
              r.primera.lado === 'REQUERIMIENTO'
                ? { requerimiento: r.primera, criterio: r.segunda }
                : { requerimiento: r.segunda, criterio: r.primera },
            ]
          : previo.emparejadas,
      }));
      if (r.esPar) {
        setReveladas((previo) => {
          const copia = new Map(previo);
          copia.delete(r.primera.posicion);
          copia.delete(r.segunda.posicion);
          return copia;
        });
      } else {
        // Las cartas que no forman par se vuelven a voltear después de unos segundos.
        await new Promise((resolver) => window.setTimeout(resolver, MS_VOLTEAR_DE_NUEVO));
        setReveladas((previo) => {
          const copia = new Map(previo);
          copia.delete(r.primera.posicion);
          copia.delete(r.segunda.posicion);
          return copia;
        });
      }
    } catch (e) {
      // FE2: una carta ya emparejada o la misma carta dos veces no se admite y no cuesta un intento.
      const mensaje = mensajeDeError(e);
      setAviso(mensaje);
      onError(mensaje);
    } finally {
      setOcupado(false);
    }
  };

  const cartas = Array.from({ length: estado.totalCartas }, (_, i) => i);
  const encontroTodo = estado.paresEncontrados >= estado.totalPares;

  return (
    <div className="flex flex-col gap-space-md">
      {/* Contadores siempre visibles (RNF-US-05) */}
      <section
        aria-label="Marcador del memorama"
        className="sticky top-40 z-20 bg-surface-container-low/95 backdrop-blur-md rounded-xl p-space-md shadow-xl border border-surface-container-high/40 flex flex-wrap items-center justify-between gap-space-md"
      >
        <p className="font-title-md text-title-md text-on-surface" id="pares-encontrados">
          Pares encontrados: {estado.paresEncontrados} de {estado.totalPares}
        </p>
        <p
          className={`font-title-md text-title-md ${estado.intentosRestantes <= 3 ? 'text-error' : 'text-on-surface'}`}
          id="intentos-restantes"
        >
          Intentos restantes: {estado.intentosRestantes} de {contenido.intentosMaximos}
        </p>
      </section>

      <p className="font-body-md text-body-md text-on-surface-variant">
        Voltea las cartas de dos en dos. Cada requerimiento tiene exactamente un criterio de aceptación que sirve para comprobarlo.
        Cada pareja que volteas cuenta como un intento.
      </p>

      <ul className="grid grid-cols-2 sm:grid-cols-4 gap-space-sm" aria-label="Cartas del memorama">
        {cartas.map((posicion) => {
          const encontrada = emparejadas.get(posicion);
          const volteada = reveladas.get(posicion) ?? deLaAyuda.find((c) => c.posicion === posicion);
          const visible = encontrada ?? volteada;
          const esPendiente = estado.cartaPendiente?.posicion === posicion;
          const estadoCarta = encontrada ? 'EMPAREJADA' : volteada ? 'VOLTEADA' : 'BOCA_ABAJO';
          return (
            <li key={posicion}>
              <button
                type="button"
                data-posicion={posicion}
                data-estado={estadoCarta}
                data-lado={visible?.lado}
                disabled={bloqueado || estado.terminado || !!encontrada}
                aria-pressed={!!visible}
                aria-label={
                  visible
                    ? `Carta ${posicion + 1}: ${LADO[visible.lado].nombre}. ${visible.texto}${encontrada ? ' (emparejada)' : ''}`
                    : `Carta ${posicion + 1}, boca abajo`
                }
                onClick={() => void voltear(posicion)}
                className={`w-full min-h-40 rounded-xl p-space-sm text-left border-2 transition-all duration-300 flex flex-col gap-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                  visible
                    ? `${LADO[visible.lado].color} ${encontrada ? 'bg-tertiary-container/15 opacity-90' : 'bg-surface-container-high'} ${esPendiente ? 'ring-2 ring-primary' : ''}`
                    : 'bg-primary-container/20 border-primary-container/50 hover:bg-primary-container/30 text-on-surface-variant items-center justify-center'
                } disabled:cursor-default`}
              >
                {visible ? (
                  <>
                    <span className="flex items-center gap-1 font-label-sm text-label-sm uppercase font-bold">
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        {LADO[visible.lado].icono}
                      </span>
                      {LADO[visible.lado].nombre}
                    </span>
                    <span className="font-body-sm text-body-sm text-on-surface">{visible.texto}</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                      help
                    </span>
                    <span className="font-label-sm text-label-sm">Carta {posicion + 1}</span>
                  </>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <div role="status" aria-live="polite" className="min-h-6">
        {ultimo === 'PAR' && !estado.terminado && <p className="font-body-md text-body-md text-tertiary font-bold">¡Par encontrado!</p>}
        {ultimo === 'NO_PAR' && !estado.terminado && <p className="font-body-md text-body-md text-on-surface-variant">No forman par. Se voltearán de nuevo.</p>}
        {estado.cartaPendiente && !ultimo && (
          <p className="font-body-md text-body-md text-on-surface-variant">Elige la segunda carta.</p>
        )}
        {ayudaYaUsada && deLaAyuda.length === 0 && (
          <p className="font-body-sm text-body-sm text-tertiary" data-pista="par">
            Ya usaste la ayuda en este intento.
          </p>
        )}
        {deLaAyuda.length > 0 && (
          <p className="font-body-md text-body-md text-tertiary font-bold" role="note" data-pista="par">
            <strong>Pista:</strong> estas dos cartas forman un par. Memorízalas: se voltearán en unos segundos.
          </p>
        )}
      </div>

      {estado.terminado && (
        <p className="bg-surface-container-low rounded-xl p-space-md font-title-md text-title-md text-on-surface" role="status" id="aviso-fin">
          {encontroTodo ? '¡Encontraste todos los pares!' : 'Se agotaron los intentos: el juego terminó.'} Enviando tu memorama...
        </p>
      )}
      {aviso && (
        <p className="font-body-md text-body-md text-error" role="alert" data-aviso-carta>
          {aviso}
        </p>
      )}
    </div>
  );
};
