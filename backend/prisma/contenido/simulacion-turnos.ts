import { SimulacionSeed } from './tipos';

/**
 * CU-14 Dirigir un proyecto en una simulación por turnos (RF-21, RN-32). Fase 1, reto 3 (después de CU-08).
 *
 * Proyecto: «VetAgenda», una aplicación de citas para una clínica veterinaria. La dueña cambia de opinión con
 * frecuencia, está disponible para opinar, quiere ver avances pronto y el riesgo técnico se puede reducir con
 * pruebas cortas → modelo adecuado: ÁGIL.
 *
 * 6 turnos, indicadores iniciales de 60. Calibración (verificada en simulacion-turnos.calificacion.spec.ts):
 *  - jugar todas las decisiones recomendadas termina con presupuesto, tiempo y satisfacción en 100: con el modelo adecuado
 *    da 100 % y, sin ayuda, 3 estrellas (RN-06);
 *  - elegir siempre las inadecuadas lleva la satisfacción a 0 en el turno 5 (FE1).
 * Cada turno tiene exactamente 1 decisión RECOMENDADA, al menos 1 INADECUADA y el resto ACEPTABLES.
 */
export const SIMULACION_TURNOS: SimulacionSeed = {
  titulo: 'Dirige el proyecto de VetAgenda',
  objetivo:
    'Dirige el proyecto de una clínica veterinaria turno por turno: elige el modelo de ciclo de vida y responde a seis eventos cuidando presupuesto, tiempo y satisfacción del cliente.',
  contexto:
    'La clínica veterinaria «Patitas» te contrata para dirigir el desarrollo de VetAgenda, una aplicación para agendar citas y enviar recordatorios a los dueños de las mascotas. La Dra. Salazar, la dueña, conoce bien su negocio pero cambia de opinión con frecuencia y está disponible casi todos los días. Elige primero el modelo de ciclo de vida con el que trabajarás. Después enfrentarás seis eventos, uno por turno. Cada decisión tiene consecuencias sobre el presupuesto, el tiempo y la satisfacción de la clínica, y no se puede deshacer. Si alguno de los tres indicadores llega a cero, el proyecto fracasa.',
  recompensaXp: 240,
  recompensaQp: 160,
  nombreProyecto: 'VetAgenda (citas y recordatorios para la clínica veterinaria «Patitas»)',
  contextoProyecto:
    'Un equipo de cuatro personas debe entregar en tres meses una aplicación web con agenda de citas, historial básico de cada mascota y recordatorios por mensaje. La Dra. Salazar puede reunirse con el equipo cada semana, pero todavía no tiene claro todo lo que quiere y suele ajustar prioridades. El presupuesto alcanza justo para el plan inicial.',
  modeloAdecuado: 'AGIL',
  explicacionModelo:
    'El modelo ágil encaja porque los requisitos cambian con frecuencia, la clienta está disponible para dar retroalimentación y le conviene ver avances pronto. Trabajar en iteraciones cortas permite absorber los cambios sin rehacer un plan completo y reducir el riesgo técnico con pruebas pequeñas. Un modelo en cascada habría obligado a congelar requisitos que todavía no están claros.',
  presupuestoInicial: 60,
  tiempoInicial: 60,
  satisfaccionInicial: 60,
  eventos: [
    {
      titulo: 'La dueña pide una función nueva',
      descripcion:
        'A mitad de la primera iteración, la Dra. Salazar pide agregar recordatorios por WhatsApp, algo que no estaba en el plan inicial. Dice que sus clientes casi no leen el correo.',
      decisiones: [
        {
          texto: 'Registrar el cambio en la lista de pendientes, priorizarlo con la dueña y programarlo para la siguiente iteración.',
          consecuencia: 'La dueña ve que su petición se toma en serio y queda planeada sin desordenar la iteración en curso.',
          calidad: 'RECOMENDADA',
          explicacion:
            'En un proyecto ágil los cambios son bienvenidos, pero se ordenan: se registran, se priorizan con el cliente y entran en la siguiente iteración sin romper lo que ya está en marcha.',
          deltaPresupuesto: 6,
          deltaTiempo: 6,
          deltaSatisfaccion: 8,
        },
        {
          texto: 'Meter la función de inmediato en la iteración actual y reasignar tareas para alcanzarla.',
          consecuencia: 'Se atiende rápido la petición, pero el equipo deja a medias otras tareas y hay que pagar horas extra.',
          calidad: 'ACEPTABLE',
          explicacion: 'Atender el cambio es válido, pero hacerlo sin priorizar desordena la iteración y cuesta tiempo y dinero.',
          deltaPresupuesto: -6,
          deltaTiempo: -8,
          deltaSatisfaccion: 6,
        },
        {
          texto: 'Pedir que la función espere hasta después de la primera entrega completa.',
          consecuencia: 'El plan no se altera, pero la dueña siente que se pospone algo que para ella es importante.',
          calidad: 'ACEPTABLE',
          explicacion: 'Posponer protege el plan, aunque conviene discutir la prioridad con el cliente en lugar de decidirlo solos.',
          deltaPresupuesto: 0,
          deltaTiempo: 2,
          deltaSatisfaccion: -6,
        },
        {
          texto: 'Rechazar el cambio porque el alcance ya se acordó al inicio del proyecto.',
          consecuencia: 'La dueña se molesta: siente que el equipo no escucha y empieza a dudar del proyecto.',
          calidad: 'INADECUADA',
          explicacion: 'Rechazar todo cambio contradice el espíritu ágil y deteriora la relación con un cliente que ya dijo que su negocio cambia.',
          deltaPresupuesto: 2,
          deltaTiempo: 2,
          deltaSatisfaccion: -20,
        },
      ],
    },
    {
      titulo: 'La integración con el sistema de cobros es incierta',
      descripcion:
        'La clínica quiere cobrar anticipos desde la aplicación, pero nadie del equipo ha trabajado con el proveedor de pagos y su documentación es confusa. El riesgo técnico es alto.',
      decisiones: [
        {
          texto: 'Hacer una prueba corta de la integración con un caso real y decidir con lo que se descubra.',
          consecuencia: 'En dos días el equipo descubre las limitaciones del proveedor y planea con datos en lugar de suposiciones.',
          calidad: 'RECOMENDADA',
          explicacion: 'Un prototipo corto reduce el riesgo técnico pronto y barato: se aprende antes de comprometer el plan.',
          deltaPresupuesto: 8,
          deltaTiempo: 6,
          deltaSatisfaccion: 6,
        },
        {
          texto: 'Contratar a una persona consultora externa para que resuelva toda la integración.',
          consecuencia: 'La integración avanza, pero la consultoría consume buena parte del presupuesto.',
          calidad: 'ACEPTABLE',
          explicacion: 'Pedir ayuda externa puede funcionar, pero es una solución cara cuando una prueba pequeña habría bastado.',
          deltaPresupuesto: -12,
          deltaTiempo: 4,
          deltaSatisfaccion: 2,
        },
        {
          texto: 'Dejar la integración para el final y construir primero todo lo demás.',
          consecuencia: 'Al final el equipo descubre problemas graves con muy poco tiempo y hay que improvisar.',
          calidad: 'INADECUADA',
          explicacion: 'Dejar lo más riesgoso para el final concentra los problemas cuando ya no hay margen para corregirlos.',
          deltaPresupuesto: -4,
          deltaTiempo: -14,
          deltaSatisfaccion: -12,
        },
      ],
    },
    {
      titulo: 'Recortan el presupuesto',
      descripcion:
        'La clínica tuvo un mes difícil y avisa que el presupuesto del proyecto se reduce 15 %. Hay que decidir cómo se absorbe el recorte.',
      decisiones: [
        {
          texto: 'Revisar con la dueña qué funciones le dan más valor y dejar para versiones futuras las menos importantes.',
          consecuencia: 'La dueña participa en la decisión, el recorte se absorbe con lo menos valioso y el equipo conserva lo esencial.',
          calidad: 'RECOMENDADA',
          explicacion: 'Cuando el recurso baja, se recorta alcance por valor para el cliente, no calidad ni transparencia.',
          deltaPresupuesto: 6,
          deltaTiempo: 6,
          deltaSatisfaccion: 6,
        },
        {
          texto: 'Proponer a la clínica pagar el resto por etapas, conforme se entreguen las versiones.',
          consecuencia: 'La clínica acepta, aunque el flujo de dinero queda más apretado para el equipo.',
          calidad: 'ACEPTABLE',
          explicacion: 'Negociar los pagos por etapas ayuda al flujo, pero no resuelve la diferencia entre lo planeado y lo disponible.',
          deltaPresupuesto: -6,
          deltaTiempo: 0,
          deltaSatisfaccion: 1,
        },
        {
          texto: 'Quitar por cuenta del equipo las funciones que parezcan menos útiles, sin consultarlo.',
          consecuencia: 'El ahorro llega, pero la dueña se entera después de que desaparecieron cosas que sí le importaban.',
          calidad: 'ACEPTABLE',
          explicacion: 'Recortar alcance es correcto; hacerlo sin consultar al cliente erosiona la confianza.',
          deltaPresupuesto: -3,
          deltaTiempo: 2,
          deltaSatisfaccion: -8,
        },
        {
          texto: 'Ahorrar reduciendo las pruebas y la documentación del proyecto.',
          consecuencia: 'El gasto baja hoy, pero empiezan a aparecer errores y nadie entiende bien cómo funcionan algunas partes.',
          calidad: 'INADECUADA',
          explicacion: 'Recortar pruebas y documentación traslada el costo al futuro: más errores y más retrabajo.',
          deltaPresupuesto: 2,
          deltaTiempo: -6,
          deltaSatisfaccion: -14,
        },
      ],
    },
    {
      titulo: 'Renuncia una persona clave del equipo',
      descripcion:
        'Quien desarrollaba el módulo de citas avisa que se va en dos semanas. Es la persona que mejor conoce esa parte del sistema.',
      decisiones: [
        {
          texto: 'Documentar lo que sabe, repartir lo pendiente entre quienes quedan y volver a priorizar el trabajo con ritmo sostenible.',
          consecuencia: 'El conocimiento se conserva, el equipo ajusta su plan y el ritmo de entregas casi no se afecta.',
          calidad: 'RECOMENDADA',
          explicacion: 'Documentar, repartir y volver a priorizar protege el conocimiento y mantiene un ritmo realista sin sobrecargar al equipo.',
          deltaPresupuesto: 6,
          deltaTiempo: 5,
          deltaSatisfaccion: 4,
        },
        {
          texto: 'Contratar a una persona de reemplazo y dedicar tiempo a capacitarla.',
          consecuencia: 'Se recupera la capacidad del equipo, pero la contratación y la capacitación cuestan dinero y semanas.',
          calidad: 'ACEPTABLE',
          explicacion: 'Reemplazar es razonable, aunque la curva de aprendizaje retrasa el trabajo y encarece el proyecto.',
          deltaPresupuesto: -10,
          deltaTiempo: -6,
          deltaSatisfaccion: 1,
        },
        {
          texto: 'Repartir sus tareas entre los demás sin revisar el plan y mantener la misma fecha de entrega.',
          consecuencia: 'El equipo se agota, aparecen errores por las prisas y la fecha de entrega se pone en riesgo.',
          calidad: 'INADECUADA',
          explicacion: 'Aumentar la carga sin replantear el plan solo posterga el problema y perjudica la calidad.',
          deltaPresupuesto: -6,
          deltaTiempo: -16,
          deltaSatisfaccion: -10,
        },
      ],
    },
    {
      titulo: 'El cliente no entrega la información acordada',
      descripcion:
        'Para la demostración de la próxima semana, la clínica debía enviar el catálogo de servicios y precios, pero sigue sin hacerlo.',
      decisiones: [
        {
          texto: 'Hacer la demostración con datos de ejemplo y acordar con la dueña una fecha límite para recibir el catálogo real.',
          consecuencia: 'La demostración se hace a tiempo, la dueña ve avances y entiende qué necesita entregar y cuándo.',
          calidad: 'RECOMENDADA',
          explicacion: 'Avanzar con supuestos explícitos y pedir un compromiso con fecha mantiene el ritmo sin culpar al cliente.',
          deltaPresupuesto: 7,
          deltaTiempo: 9,
          deltaSatisfaccion: 6,
        },
        {
          texto: 'Pasar al equipo a otro módulo mientras llega la información.',
          consecuencia: 'No se pierde tiempo del equipo, pero la demostración queda incompleta y se pospone una parte importante.',
          calidad: 'ACEPTABLE',
          explicacion: 'Trabajar en otra parte evita tiempos muertos, aunque deja sin resolver el bloqueo con el cliente.',
          deltaPresupuesto: -2,
          deltaTiempo: -6,
          deltaSatisfaccion: 0,
        },
        {
          texto: 'Detener todo el proyecto hasta que la clínica entregue el catálogo completo.',
          consecuencia: 'El equipo queda sin trabajo, los gastos fijos siguen corriendo y la clínica se siente presionada.',
          calidad: 'INADECUADA',
          explicacion: 'Detener todo por una dependencia paraliza al equipo y encarece el proyecto sin resolver el problema de fondo.',
          deltaPresupuesto: -8,
          deltaTiempo: -16,
          deltaSatisfaccion: -10,
        },
      ],
    },
    {
      titulo: 'Una prueba descubre un error grave antes de la entrega',
      descripcion:
        'Durante las pruebas finales, el equipo descubre que la aplicación borra las citas cuando dos personas agendan a la misma hora. Faltan tres días para la entrega.',
      decisiones: [
        {
          texto: 'Corregir el error, agregar una prueba automática que lo cubra y avisar a la dueña del ajuste en la entrega.',
          consecuencia: 'El error se corrige, no vuelve a aparecer y la dueña aprecia la transparencia del equipo.',
          calidad: 'RECOMENDADA',
          explicacion: 'Corregir, prevenir con una prueba automática y comunicar con transparencia protege la calidad y la confianza.',
          deltaPresupuesto: 7,
          deltaTiempo: 8,
          deltaSatisfaccion: 10,
        },
        {
          texto: 'Corregir el error y entregar sin agregar pruebas para no gastar más tiempo.',
          consecuencia: 'El problema se resuelve ahora, pero nada garantiza que no reaparezca después.',
          calidad: 'ACEPTABLE',
          explicacion: 'Corregir es necesario; sin una prueba que lo cubra, el mismo error puede volver.',
          deltaPresupuesto: -2,
          deltaTiempo: -2,
          deltaSatisfaccion: 0,
        },
        {
          texto: 'Entregar la aplicación tal como está y corregir el error solo si la clínica lo reporta.',
          consecuencia: 'La clínica pierde citas reales en su primera semana de uso y se enoja con el equipo.',
          calidad: 'INADECUADA',
          explicacion: 'Entregar un defecto grave conocido ocultándolo daña al cliente y a la reputación del equipo.',
          deltaPresupuesto: 2,
          deltaTiempo: 2,
          deltaSatisfaccion: -22,
        },
      ],
    },
  ],
};
