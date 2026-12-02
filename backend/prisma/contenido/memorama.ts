import { MemoramaSeed } from './tipos';

/**
 * CU-15 Memorama de requerimientos y criterios de aceptación (RF-22, RN-33). Fase 2, reto 4 (después de CU-03).
 *
 * Sistema de biblioteca escolar: 8 pares de requerimiento y criterio de aceptación (16 cartas), 20 intentos.
 * Cada criterio es verificable (condición, dato y resultado esperado) y evita repetir las palabras clave de su
 * requerimiento para que el emparejamiento exija entender qué verifica cada criterio.
 */
export const MEMORAMA: MemoramaSeed = {
  titulo: 'Empareja los requerimientos de la biblioteca',
  objetivo:
    'Voltea cartas de dos en dos y une cada requerimiento de una biblioteca escolar con el criterio de aceptación que sirve para comprobarlo.',
  contexto:
    'El colegio «Benito Juárez» renovará el sistema de su biblioteca. El equipo ya escribió ocho requerimientos y ocho criterios de aceptación, pero las tarjetas se revolvieron. Voltea las cartas de dos en dos: si una es un requerimiento y la otra es el criterio que lo verifica, forman un par y quedan descubiertas. Tienes 20 intentos, y cada pareja de cartas que volteas cuenta como un intento.',
  recompensaXp: 230,
  recompensaQp: 140,
  intentosMaximos: 20,
  pares: [
    {
      requerimiento: 'Cuando una obra está agotada, el alumno debe poder esperar su turno para llevársela.',
      criterio:
        'Dado un título sin copias libres, cuando el alumno pulsa «Apartar», entonces queda en la fila de espera y recibe un correo cuando se libera una.',
      explicacion:
        'El criterio verifica la lista de espera: qué pasa al pedir un título agotado y cómo se le avisa al alumno cuando le toca.',
    },
    {
      requerimiento: 'El sistema debe cobrar una sanción cuando un material se regresa fuera de plazo.',
      criterio:
        'Dado un préstamo vencido hace 3 días con tarifa de $5 diarios, cuando se registra la entrega, entonces se genera un cargo de $15 en la cuenta del usuario.',
      explicacion: 'El criterio comprueba el cálculo de la multa con un ejemplo numérico: días de atraso por tarifa diaria.',
    },
    {
      requerimiento: 'Solo el personal bibliotecario puede registrar obras nuevas en el catálogo.',
      criterio:
        'Dado un usuario con rol de alumno, cuando intenta abrir la pantalla de altas, entonces ve el mensaje «No tienes permiso» y no se muestra el formulario.',
      explicacion: 'El criterio verifica el control de acceso por rol: lo que ve quien no tiene permiso.',
    },
    {
      requerimiento: 'El catálogo debe responder con agilidad en las horas de mayor uso.',
      criterio:
        'Dado que 200 personas consultan el catálogo al mismo tiempo, cuando se ejecuta una búsqueda por título, entonces los resultados aparecen en menos de 2 segundos.',
      explicacion:
        'Es un requerimiento no funcional de desempeño: el criterio lo vuelve medible con una carga concreta y un tiempo máximo.',
    },
    {
      requerimiento: 'El sistema debe enviar recordatorios antes de la fecha límite de cada préstamo.',
      criterio:
        'Dado un ejemplar que debe regresar el viernes, cuando llegan las 8:00 a. m. del miércoles, entonces el alumno recibe un correo con el título y la fecha límite.',
      explicacion: 'El criterio especifica cuándo se envía el aviso y qué datos contiene, de modo que se pueda comprobar.',
    },
    {
      requerimiento: 'Un alumno no puede tener más de tres préstamos activos al mismo tiempo.',
      criterio:
        'Dado un alumno con 3 libros sin devolver, cuando intenta llevarse uno más, entonces el sistema lo rechaza con el aviso «Límite de 3 alcanzado».',
      explicacion: 'El criterio verifica la regla de negocio del límite en el momento en que se intenta rebasarlo.',
    },
    {
      requerimiento: 'La dirección necesita saber qué obras tienen mayor demanda cada mes.',
      criterio:
        'Dado el mes de octubre con 120 préstamos, cuando la persona bibliotecaria elige ese mes en el reporte, entonces ve los diez títulos con más préstamos, de mayor a menor.',
      explicacion: 'El criterio comprueba el contenido y el orden del reporte con un periodo y un volumen concretos.',
    },
    {
      requerimiento: 'La información de los alumnos debe quedar ilegible para quien obtenga una copia sin autorización.',
      criterio:
        'Dado un archivo de copia de seguridad, cuando se abre sin la llave de descifrado, entonces los nombres y correos se muestran como texto cifrado sin sentido.',
      explicacion:
        'Es un requerimiento no funcional de seguridad: el criterio describe cómo comprobar que los datos están cifrados.',
    },
  ],
};
