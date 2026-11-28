// Plan de datos de prueba para una empresa de Fixent (Ronda 5, punto 28).
//
// Es una función pura: recibe lo que ya existe en la empresa (especialidades y personal) y devuelve los documentos
// que hay que escribir, sin tocar Firebase. Así se prueba sin base de datos (`tests/scripts/planPruebas.test.js`)
// y el ejecutor (`scripts/sembrarPruebas.js`) solo se ocupa de leer, mostrar el plan y escribir.
//
// Qué genera (todo lo escrito lleva la marca `Lote_Prueba` y el prefijo «Prueba» para borrarlo en bloque):
//   · las especialidades «General» e «Incendios» si la empresa aún no las tiene;
//   · etiquetas QR de prueba (un ticket abierto por etiqueta: RN-101);
//   · 54 tickets repartidos entre hoy, ayer, 2–6, 8–29 y 31–89 días atrás, en todas las especialidades, con los
//     cuatro impactos, ambos orígenes (QR_PUBLICO y MANUAL), asignación AUTO/MANUAL/TECNICO, pausas y bloqueos;
//   · los registros de la bitácora de auditoría que dejaría el flujo real (asignación, cancelación, pausa, bloqueo).
// No genera técnicos (cada uno es una persona con cuenta de acceso: se dan de alta desde «Añadir técnico») ni
// tickets «Cerrado» (nada los escribe hasta el Paso 3.3), ni numeración: los números TK/QR los pone el motor de la
// sesión del administrador, en orden de llegada, como con cualquier ticket real.

import { randomUUID } from 'node:crypto';
import { cubreEspecialidad } from '../../src/utils/especialidadesTecnico.js';

export const MARCA_LOTE = 'sembrarPruebas-v1';
export const PREFIJO = 'Prueba';

const MIN = 60 * 1000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;
// Colombia no tiene horario de verano: siempre UTC-5.
const DESFASE_COLOMBIA_MS = 5 * HORA;

/** Instante (ms UTC) en que empezó el día de hoy en Colombia. */
export const inicioDelDiaColombia = (ahora) => Math.floor((ahora - DESFASE_COLOMBIA_MS) / DIA) * DIA + DESFASE_COLOMBIA_MS;

const normalizar = (texto) => String(texto ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

const ESPECIALIDADES_BASE = [
  { nombre: 'General', sla_base: '24' },
  { nombre: 'Incendios', sla_base: '4' },
];

const BANCOS = {
  electrico: {
    equipos: ['Tablero eléctrico', 'Luminaria de pasillo', 'Toma corriente', 'Transformador'],
    fallas: ['Salta el breaker al encender el equipo.', 'La luminaria no enciende desde ayer.', 'El toma corriente chispea al conectar.', 'Se va la luz por momentos en toda la zona.'],
  },
  hidraulico: {
    equipos: ['Bomba de agua', 'Lavamanos', 'Tanque elevado', 'Sanitario'],
    fallas: ['Hay una fuga de agua constante en la tubería.', 'Muy baja presión de agua en el grifo.', 'El desagüe está tapado y huele mal.', 'La bomba hace ruido y no sube el agua.'],
  },
  clima: {
    equipos: ['Aire acondicionado', 'Unidad de ventilación', 'Extractor', 'Nevera industrial'],
    fallas: ['El aire no enfría y gotea agua.', 'Ruido fuerte en la unidad del techo.', 'La temperatura de la sala está muy alta.', 'El extractor no arranca.'],
  },
  incendio: {
    equipos: ['Extintor', 'Detector de humo', 'Gabinete contra incendios', 'Alarma de emergencia'],
    fallas: ['El extintor está vencido.', 'El detector de humo suena de forma intermitente.', 'El gabinete no tiene manguera.', 'La alarma no se activó en el simulacro.'],
  },
  general: {
    equipos: ['Puerta principal', 'Ventana lateral', 'Mesa de trabajo', 'Persiana'],
    fallas: ['La puerta no cierra bien.', 'Hay un vidrio roto en la ventana.', 'La mesa tiene una pata suelta.', 'La persiana está atascada.'],
  },
  otro: {
    equipos: ['Equipo del área', 'Máquina de producción', 'Estantería', 'Montacargas'],
    fallas: ['El equipo falla de forma intermitente y requiere revisión.', 'Hace un ruido extraño al funcionar.', 'Se detuvo y no vuelve a arrancar.', 'Presenta una vibración fuera de lo normal.'],
  },
  sin: {
    equipos: ['Equipo sin identificar', 'Cuarto técnico', 'Área común'],
    fallas: ['Hay un ruido raro y no se sabe de dónde viene.', 'Huele extraño cerca del cuarto técnico.', 'Un equipo está apagado y no se ve la causa.'],
  },
};

const familiaDe = (nombre) => {
  const n = normalizar(nombre);
  if (/electr/.test(n)) return 'electrico';
  if (/hidr|plom|agua/.test(n)) return 'hidraulico';
  if (/hvac|aire|clima|refrig/.test(n)) return 'clima';
  if (/incend/.test(n)) return 'incendio';
  if (/general/.test(n)) return 'general';
  return 'otro';
};

const SEDES = ['Sede Central', 'Sede Norte'];
const PISOS = ['Piso 1', 'Piso 2', 'Piso 3', 'Sótano'];
const ZONAS = ['Bodega', 'Recepción', 'Cafetería', 'Taller', 'Sala de juntas', 'Parqueadero', 'Laboratorio', 'Pasillo principal'];

const MOTIVOS_BLOQUEO = [
  ['FALTA_REPUESTO', 'Se necesita un repuesto que no hay en bodega; ya se pidió al proveedor.'],
  ['ESPERA_TERCERO', 'Se espera la visita del proveedor para revisar el equipo.'],
  ['ACCESO_RESTRINGIDO', 'El área está cerrada hasta que llegue quien tiene la llave.'],
];

const JUSTIFICACIONES = [
  'Reporte duplicado: ya lo atiende otro ticket.',
  'La falla era una falsa alarma, el equipo funciona bien.',
  'Lo resolvió el personal del área antes de la visita.',
];

// Cada caso es un ticket. Tiempos en minutos DESPUÉS de la creación (`asig`, `ini`, `susp`, `canc`). La creación es
// `hace` (minutos atrás, solo hoy) o `dia` + `hora` (días atrás, hora de Colombia).
//   espec: 'cubierta' (hay un técnico activo que la cubre), 'descubierta' (nadie la cubre), 'cualquiera' o 'sin'.
//   asignacion: AUTO / MANUAL / TECNICO. Los En Progreso y los asignados necesitan una especialidad cubierta; si no
//   hay técnico para ellos, el ticket se crea sin técnico (y el plan lo avisa).
//   qr: en MANUAL, true si se registra sobre una etiqueta (con cerrojo RN-101); por defecto, sin etiqueta.
//   Opcionales para los escenarios de `scripts/sembrarEscenarios.js`: `especialidad` (nombre exacto, en lugar de `espec`),
//   `escenario` (rótulo que se antepone a la descripción), `descripcion`, `equipo`, `justificacion` (texto de la
//   cancelación), `motivo` + `detalle` (de una pausa o un bloqueo) y `ciclos` (pausas ya reanudadas antes del estado
//   final: cada una deja dos registros en la bitácora).
export const hoy = (hace, c) => ({ ventana: 'hoy', hace, ...c });
export const dia = (n, hora, c, minutos = 0) => ({ ventana: n <= 1 ? 'ayer' : n <= 6 ? 'sem' : n <= 29 ? 'mes' : n <= 89 ? 'trim' : 'antiguo', dia: n, hora, minutos, ...c });
export const A = (extra) => ({ estado: 'Abierto', ...extra });
export const P = (extra) => ({ estado: 'En Progreso', ...extra });
export const C = (extra) => ({ estado: 'Cancelado', ...extra });

export const CASOS = [
  // ---- Hoy (20): ocho sin asignar con más de 1 h de espera, el resto en distintos puntos del flujo.
  hoy(340, A({ impacto: 'Crítico', espec: 'descubierta', origen: 'QR_PUBLICO' })),
  hoy(260, A({ impacto: 'Alto', espec: 'descubierta', origen: 'MANUAL' })),
  hoy(190, A({ impacto: 'Medio', espec: 'sin', origen: 'QR_PUBLICO' })),
  hoy(150, A({ impacto: 'Bajo', espec: 'descubierta', origen: 'MANUAL' })),
  hoy(125, A({ impacto: 'Alto', espec: 'sin', origen: 'MANUAL' })),
  hoy(95, A({ impacto: 'Medio', espec: 'descubierta', origen: 'QR_PUBLICO' })),
  hoy(75, A({ impacto: 'Crítico', espec: 'descubierta', origen: 'QR_PUBLICO' })),
  hoy(68, A({ impacto: 'Bajo', espec: 'sin', origen: 'QR_PUBLICO' })),
  hoy(35, A({ impacto: 'Alto', espec: 'cubierta', origen: 'QR_PUBLICO' })),
  hoy(22, A({ impacto: 'Medio', espec: 'cubierta', origen: 'MANUAL' })),
  hoy(12, A({ impacto: 'Bajo', espec: 'cubierta', origen: 'QR_PUBLICO' })),
  hoy(6, A({ impacto: 'Crítico', espec: 'cubierta', origen: 'QR_PUBLICO' })),
  hoy(200, A({ impacto: 'Medio', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'MANUAL', asig: 50 })),
  hoy(110, A({ impacto: 'Alto', espec: 'cubierta', origen: 'MANUAL', qr: true, asignacion: 'AUTO', asig: 2 })),
  hoy(300, P({ impacto: 'Alto', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 5, ini: 60 })),
  hoy(180, P({ impacto: 'Medio', espec: 'cubierta', origen: 'MANUAL', asignacion: 'TECNICO', asig: 60, ini: 60 })),
  hoy(260, P({ impacto: 'Crítico', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 5, ini: 60, suspension: 'PAUSA', motivo: 'DESCANSO', susp: 220 })),
  hoy(230, P({ impacto: 'Alto', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'MANUAL', asig: 10, ini: 60, suspension: 'BLOQUEO', bloqueo: 0, susp: 130 })),
  hoy(280, C({ impacto: 'Bajo', espec: 'cualquiera', origen: 'QR_PUBLICO', canc: 30 })),
  hoy(150, C({ impacto: 'Medio', espec: 'cualquiera', origen: 'MANUAL', canc: 10 })),
  // ---- Ayer (10).
  dia(1, 8, A({ impacto: 'Alto', espec: 'descubierta', origen: 'QR_PUBLICO' }), 10),
  dia(1, 10, A({ impacto: 'Medio', espec: 'sin', origen: 'MANUAL' }), 30),
  dia(1, 9, A({ impacto: 'Crítico', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 2 })),
  dia(1, 14, A({ impacto: 'Bajo', espec: 'cubierta', origen: 'MANUAL', qr: true, asignacion: 'MANUAL', asig: 40 }), 20),
  dia(1, 7, P({ impacto: 'Alto', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 1, ini: 45 }), 30),
  dia(1, 11, P({ impacto: 'Medio', espec: 'cubierta', origen: 'MANUAL', asignacion: 'TECNICO', asig: 20, ini: 20 })),
  dia(1, 13, P({ impacto: 'Crítico', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'MANUAL', asig: 20, ini: 55, suspension: 'BLOQUEO', bloqueo: 1, susp: 180 })),
  dia(1, 15, C({ impacto: 'Bajo', espec: 'cualquiera', origen: 'QR_PUBLICO', canc: 40 })),
  dia(1, 16, C({ impacto: 'Medio', espec: 'cualquiera', origen: 'MANUAL', canc: 30 }), 30),
  dia(1, 18, A({ impacto: 'Alto', espec: 'descubierta', origen: 'MANUAL' }), 45),
  // ---- Entre 2 y 6 días (8).
  dia(2, 9, A({ impacto: 'Medio', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 2 })),
  dia(2, 14, C({ impacto: 'Bajo', espec: 'cualquiera', origen: 'MANUAL', canc: 25 })),
  dia(3, 8, P({ impacto: 'Alto', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 3, ini: 50 }), 30),
  dia(3, 11, A({ impacto: 'Crítico', espec: 'descubierta', origen: 'QR_PUBLICO' }), 15),
  dia(4, 10, C({ impacto: 'Medio', espec: 'cualquiera', origen: 'QR_PUBLICO', canc: 60 })),
  dia(5, 15, A({ impacto: 'Bajo', espec: 'cubierta', origen: 'MANUAL', asignacion: 'MANUAL', asig: 35 }), 20),
  dia(6, 9, P({ impacto: 'Medio', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'TECNICO', asig: 25, ini: 25 }), 40),
  dia(6, 16, C({ impacto: 'Alto', espec: 'cualquiera', origen: 'MANUAL', canc: 90 }), 10),
  // ---- Entre 8 y 29 días (8).
  dia(9, 9, C({ impacto: 'Bajo', espec: 'cualquiera', origen: 'QR_PUBLICO', canc: 45 })),
  dia(12, 13, A({ impacto: 'Medio', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 2 }), 30),
  dia(15, 8, P({ impacto: 'Alto', espec: 'cubierta', origen: 'MANUAL', asignacion: 'MANUAL', asig: 30, ini: 90 }), 15),
  dia(18, 10, C({ impacto: 'Crítico', espec: 'cualquiera', origen: 'MANUAL', canc: 120 })),
  dia(21, 14, A({ impacto: 'Bajo', espec: 'descubierta', origen: 'QR_PUBLICO' }), 20),
  dia(24, 11, P({ impacto: 'Medio', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 2, ini: 70 }), 5),
  dia(27, 16, C({ impacto: 'Alto', espec: 'cualquiera', origen: 'QR_PUBLICO', canc: 35 })),
  dia(29, 9, A({ impacto: 'Medio', espec: 'cubierta', origen: 'MANUAL', asignacion: 'MANUAL', asig: 60 }), 40),
  // ---- Entre 31 y 89 días (8).
  dia(35, 10, A({ impacto: 'Alto', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 2 })),
  dia(42, 8, C({ impacto: 'Bajo', espec: 'cualquiera', origen: 'MANUAL', canc: 50 }), 30),
  dia(51, 15, P({ impacto: 'Medio', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 4, ini: 80 })),
  dia(58, 9, C({ impacto: 'Crítico', espec: 'cualquiera', origen: 'QR_PUBLICO', canc: 20 }), 20),
  dia(66, 12, A({ impacto: 'Medio', espec: 'descubierta', origen: 'MANUAL' })),
  dia(73, 14, C({ impacto: 'Alto', espec: 'cualquiera', origen: 'MANUAL', canc: 75 })),
  dia(81, 10, A({ impacto: 'Bajo', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'MANUAL', asig: 45 }), 30),
  dia(88, 11, C({ impacto: 'Medio', espec: 'cualquiera', origen: 'QR_PUBLICO', canc: 40 })),
];

/**
 * Construye el plan. Entradas:
 *   ahora (ms), idCuenta, nombreEmpresa, admin { uid, nombre } (quien figura como autor de asignaciones y cancelaciones),
 *   especialidades [{ id, nombre, estado }], personal [{ id, nombre, rol, estado, uidAuth, ID_Especialidad(es) }].
 */
export const construirPlan = ({ ahora, idCuenta, nombreEmpresa = '', admin, especialidades, personal, generarId = randomUUID, casos = CASOS, marca = MARCA_LOTE }) => {
  const avisos = [];
  const inicioHoy = inicioDelDiaColombia(ahora);

  // ------------------------------------------------------------------ especialidades
  const todas = especialidades.map((e) => ({ ...e }));
  const especialidadesNuevas = [];
  ESPECIALIDADES_BASE.forEach((base) => {
    if (todas.some((e) => normalizar(e.nombre) === normalizar(base.nombre))) return;
    const nueva = { id: generarId(), nombre: base.nombre, sla_base: base.sla_base, tipo_ruteo: 'automatico', estado: 'Activa' };
    especialidadesNuevas.push(nueva);
    todas.push(nueva);
  });
  const activas = todas.filter((e) => (e.estado ?? 'Activa') === 'Activa');

  // ------------------------------------------------------------------ técnicos
  const tecnicos = personal.filter((p) => (p.rol ?? 'tecnico') === 'tecnico' && p.estado === 'Activo');
  if (tecnicos.length === 0) avisos.push('No hay técnicos activos: los tickets asignados o en progreso se crean sin técnico.');
  const cubiertas = activas.filter((e) => tecnicos.some((t) => cubreEspecialidad(t, e)));
  const descubiertas = activas.filter((e) => !cubiertas.includes(e));
  if (cubiertas.length === 0 && tecnicos.length > 0) {
    avisos.push('Ningún técnico activo tiene una especialidad enlazada por ID: abre el Panel con la sesión del administrador para que el motor enlace a los anteriores, o edítalos.');
  }
  if (descubiertas.length === 0) avisos.push('Todas las especialidades tienen técnico: los tickets «sin asignar» de especialidades sin cobertura se crean sin categoría.');
  const sinCuenta = tecnicos.filter((t) => !t.uidAuth).length;
  if (sinCuenta) avisos.push(`${sinCuenta} técnico(s) aún no entraron con su cuenta: no se les asignan tickets «En Progreso».`);
  if (ahora - inicioHoy < 3 * HORA) {
    avisos.push('Faltan menos de 3 h desde que empezó el día en Colombia: los tickets de hoy quedan muy juntos y varios de «más de 1 h sin asignar» no alcanzan esa espera. Es mejor correrlo más tarde.');
  }

  const rotor = {};
  const siguiente = (clave, lista) => {
    if (lista.length === 0) return null;
    const i = rotor[clave] ?? 0;
    rotor[clave] = i + 1;
    return lista[i % lista.length];
  };
  const elegirEspecialidad = (tipo, nombre = null) => {
    if (nombre) return activas.find((e) => normalizar(e.nombre) === normalizar(nombre)) ?? null;
    if (tipo === 'sin') return null;
    if (tipo === 'cubierta') return siguiente('cubierta', cubiertas) ?? siguiente('descubierta', descubiertas);
    if (tipo === 'descubierta') return siguiente('descubierta', descubiertas);
    return siguiente('cualquiera', activas);
  };

  const carga = new Map();
  const elegirTecnico = (especialidad, { requiereCuenta }) => {
    const candidatos = tecnicos
      .filter((t) => cubreEspecialidad(t, especialidad) && (!requiereCuenta || t.uidAuth))
      .sort((a, b) => (carga.get(a.id) ?? 0) - (carga.get(b.id) ?? 0) || String(a.nombre).localeCompare(String(b.nombre)));
    const elegido = candidatos[0] ?? null;
    if (elegido) carga.set(elegido.id, (carga.get(elegido.id) ?? 0) + 1);
    return elegido;
  };

  // ------------------------------------------------------------------ etiquetas QR
  // Un ticket abierto o en curso necesita su propia etiqueta (cerrojo RN-101). Los cancelados comparten unas pocas
  // etiquetas aparte: así ninguna etiqueta tiene a la vez un cerrojo y otros tickets de prueba.
  const ubicaciones = [];
  const poolCancelados = new Map();
  let contadorUbicacion = 0;
  const contadorEquipo = {};
  const nuevaUbicacion = (especialidad, equipoForzado = null) => {
    const familia = especialidad ? familiaDe(especialidad.nombre) : 'sin';
    const banco = BANCOS[familia];
    const n = contadorUbicacion++;
    contadorEquipo[familia] = (contadorEquipo[familia] ?? 0) + 1;
    const equipo = banco.equipos[(contadorEquipo[familia] - 1) % banco.equipos.length];
    const ubicacion = {
      ID_QR: generarId(),
      Sede: SEDES[n % SEDES.length],
      Piso: PISOS[n % PISOS.length],
      Zona: ZONAS[n % ZONAS.length],
      Equipo: (equipoForzado ? `${PREFIJO} · ${equipoForzado}` : `${PREFIJO} · ${equipo} ${String(contadorEquipo[familia]).padStart(2, '0')}`).slice(0, 80),
      Estado_Configuracion: true,
      idCuenta,
      nombreEmpresa,
      ...(especialidad ? { ID_Especialidad: especialidad.id, Especialidad_Nombre: especialidad.nombre } : {}),
      Lote_Prueba: marca,
      primerUso: Infinity,
    };
    ubicaciones.push(ubicacion);
    return ubicacion;
  };
  const etiquetaParaCerrojo = (especialidad, equipoForzado) => nuevaUbicacion(especialidad, equipoForzado);
  const etiquetaParaCancelado = (especialidad) => {
    const clave = especialidad?.id ?? 'sin';
    const lista = poolCancelados.get(clave) ?? [];
    poolCancelados.set(clave, lista);
    if (lista.length < 2) {
      const nueva = nuevaUbicacion(especialidad);
      lista.push(nueva);
      return nueva;
    }
    return siguiente(`cancelados:${clave}`, lista);
  };

  // ------------------------------------------------------------------ tickets
  const tickets = [];
  const bloqueos = [];
  const auditoria = [];
  const contadorFalla = {};
  const contadorLugar = {};

  casos.forEach((caso) => {
    const especialidad = elegirEspecialidad(caso.espec, caso.especialidad);
    const familia = especialidad ? familiaDe(especialidad.nombre) : 'sin';
    const id = generarId();

    // Tiempos. Hoy se recorta al día en curso y al pasado; los días anteriores quedan donde caen.
    const acotar = (ms) => (caso.ventana === 'hoy' ? Math.min(Math.max(ms, inicioHoy + MIN), ahora - MIN) : ms);
    const creado = acotar(caso.ventana === 'hoy'
      ? ahora - caso.hace * MIN
      : inicioHoy - caso.dia * DIA + caso.hora * HORA + (caso.minutos ?? 0) * MIN);
    const despues = (minutos) => acotar(creado + minutos * MIN);

    // Técnico: solo si el caso lo pide y hay quien cubra la especialidad.
    let tecnico = null;
    if (caso.asignacion && especialidad) {
      tecnico = elegirTecnico(especialidad, { requiereCuenta: caso.estado === 'En Progreso' || caso.asignacion === 'TECNICO' });
    }
    if (caso.asignacion && !tecnico) avisos.push(`Ticket ${tickets.length + 1} (${caso.ventana}): sin técnico que cubra «${especialidad?.nombre ?? 'sin categoría'}»; se crea sin asignar.`);
    const estado = caso.estado === 'En Progreso' && !tecnico ? 'Abierto' : caso.estado;

    // Ubicación
    const conEtiqueta = caso.origen === 'QR_PUBLICO' || caso.qr === true;
    let ubicacion = null;
    if (conEtiqueta) {
      ubicacion = estado === 'Cancelado' ? etiquetaParaCancelado(especialidad) : etiquetaParaCerrojo(especialidad, caso.equipo);
      ubicacion.primerUso = Math.min(ubicacion.primerUso, creado);
    }
    const lugar = ubicacion ?? (() => {
      const n = contadorLugar.n = (contadorLugar.n ?? 0) + 1;
      const banco = BANCOS[familia];
      return {
        Sede: SEDES[n % SEDES.length],
        Piso: PISOS[(n + 1) % PISOS.length],
        Zona: ZONAS[(n + 3) % ZONAS.length],
        Equipo: `${PREFIJO} · ${caso.equipo ?? banco.equipos[n % banco.equipos.length]}`.slice(0, 80),
      };
    })();

    const falla = BANCOS[familia].fallas[(contadorFalla[familia] = (contadorFalla[familia] ?? 0) + 1) % BANCOS[familia].fallas.length];
    const datos = {
      ID_Ticket: id,
      Titulo_Autogenerado: `${lugar.Equipo} · ${lugar.Zona} · ${lugar.Sede}`.slice(0, 200),
      Estado: estado,
      Impacto: caso.impacto,
      Descripcion: `${PREFIJO} · ${caso.escenario ? `[${caso.escenario}] ` : ''}${caso.descripcion ?? falla}`.slice(0, 500),
      Origen: caso.origen,
      idCuenta,
      Creado_En: creado,
      Reportante_Nombre: `${PREFIJO} · ${caso.origen === 'MANUAL' ? 'Administración' : 'Visitante'}`,
      Lote_Prueba: marca,
      ...(ubicacion ? { ID_QR: ubicacion.ID_QR } : { Ubicacion_Manual: { Sede: lugar.Sede, Piso: lugar.Piso, Zona: lugar.Zona, Equipo: lugar.Equipo } }),
      ...(especialidad ? { ID_Categoria_Falla: especialidad.id, Categoria_Nombre: especialidad.nombre } : {}),
    };

    if (tecnico) {
      const origen = caso.asignacion;
      const asignadoEn = despues(caso.asig ?? 2);
      Object.assign(datos, {
        ID_Tecnico: tecnico.id,
        Tecnico_Nombre: String(tecnico.nombre).slice(0, 80),
        Asignado_En: asignadoEn,
        Asignado_Por: origen === 'TECNICO' ? tecnico.uidAuth : admin.uid,
        Origen_Asignacion: origen,
      });
      if (origen !== 'TECNICO') {
        auditoria.push({
          id: `prueba_${id}_asig`,
          datos: {
            idCuenta, ID_Ticket: id, Tipo: 'ASIGNACION', Origen: origen, Actor_UID: admin.uid,
            ...(origen === 'MANUAL' ? { Actor_Nombre: String(admin.nombre).slice(0, 80) } : {}),
            Tecnico_Nuevo_ID: tecnico.id, Tecnico_Nuevo_Nombre: String(tecnico.nombre).slice(0, 80),
            Creado_En: asignadoEn, Lote_Prueba: marca,
          },
        });
      }
      if (estado === 'En Progreso') {
        Object.assign(datos, { Iniciado_En: despues(caso.ini ?? caso.asig ?? 2), Iniciado_Por: tecnico.uidAuth });
        // Pausas ya reanudadas antes del estado final: cada ciclo son dos registros de la bitácora (pausa y reanudación),
        // numerados como los escribe la aplicación (`<id>_e1`, `<id>_e2`...).
        const ciclos = caso.ciclos ?? 0;
        const inicio = caso.ini ?? caso.asig ?? 2;
        const pausasPrevias = ['DESCANSO', 'CAMBIO_TURNO', 'OTRA_URGENCIA'];
        for (let k = 1; k <= ciclos; k += 1) {
          const motivoCiclo = pausasPrevias[(k - 1) % pausasPrevias.length];
          const pausadoEn = despues(inicio + k * 20);
          const reanudadoEn = despues(inicio + k * 20 + 10);
          auditoria.push({ id: `${id}_e${2 * k - 1}`, datos: { idCuenta, ID_Ticket: id, Tipo: 'PAUSA', Actor_UID: tecnico.uidAuth, Actor_Nombre: String(tecnico.nombre).slice(0, 80), Motivo_Codigo: motivoCiclo, Creado_En: pausadoEn, Lote_Prueba: marca } });
          auditoria.push({ id: `${id}_e${2 * k}`, datos: { idCuenta, ID_Ticket: id, Tipo: 'REANUDACION', Actor_UID: tecnico.uidAuth, Actor_Nombre: String(tecnico.nombre).slice(0, 80), Motivo_Codigo: motivoCiclo, Creado_En: reanudadoEn, Lote_Prueba: marca } });
        }
        if (ciclos > 0) datos.Num_Eventos = 2 * ciclos;
        if (caso.suspension) {
          const desde = despues(caso.susp ?? 60);
          let motivo = caso.motivo;
          let detalle = caso.detalle ?? null;
          if (caso.suspension === 'BLOQUEO' && !caso.motivo) [motivo, detalle] = MOTIVOS_BLOQUEO[caso.bloqueo ?? 0];
          const numero = 2 * ciclos + 1;
          Object.assign(datos, {
            Suspension_Tipo: caso.suspension, Suspension_Motivo: motivo, Suspension_Desde: desde, Suspension_Por: tecnico.uidAuth, Num_Eventos: numero,
            ...(detalle ? { Suspension_Detalle: detalle } : {}),
          });
          auditoria.push({
            id: `${id}_e${numero}`,
            datos: {
              idCuenta, ID_Ticket: id, Tipo: caso.suspension, Actor_UID: tecnico.uidAuth, Actor_Nombre: String(tecnico.nombre).slice(0, 80),
              Motivo_Codigo: motivo, ...(detalle ? { Detalle: detalle } : {}), Creado_En: desde, Lote_Prueba: marca,
            },
          });
        }
      }
    }

    if (estado === 'Cancelado') {
      const canceladoEn = despues(caso.canc ?? 30);
      const justificacion = caso.justificacion ?? JUSTIFICACIONES[tickets.length % JUSTIFICACIONES.length];
      Object.assign(datos, { Justificacion_Cancelacion: justificacion, Cancelado_En: canceladoEn, Cancelado_Por: admin.uid });
      auditoria.push({
        id: `prueba_${id}_canc`,
        datos: {
          idCuenta, ID_Ticket: id, Tipo: 'CANCELACION', Actor_UID: admin.uid, Actor_Nombre: String(admin.nombre).slice(0, 80),
          Motivo: justificacion, Creado_En: canceladoEn, Lote_Prueba: marca,
        },
      });
    } else if (ubicacion) {
      bloqueos.push({ idQR: ubicacion.ID_QR, datos: { ID_QR: ubicacion.ID_QR, ID_Ticket: id, idCuenta, Creado_En: creado, Lote_Prueba: marca } });
    }

    tickets.push({ id, ventana: caso.ventana, datos });
  });

  // Una etiqueta existe antes de su primer ticket.
  ubicaciones.forEach((u) => {
    u.Creado_En = (Number.isFinite(u.primerUso) ? u.primerUso : ahora) - HORA;
    delete u.primerUso;
  });

  return { avisos, especialidadesNuevas, ubicaciones, tickets, bloqueos, auditoria };
};

/** Conteos para mostrar el plan antes de escribir. */
export const resumirPlan = (plan) => {
  const contar = (lista, clave) => lista.reduce((acc, t) => ({ ...acc, [clave(t)]: (acc[clave(t)] ?? 0) + 1 }), {});
  return {
    tickets: plan.tickets.length,
    porVentana: contar(plan.tickets, (t) => t.ventana),
    porEstado: contar(plan.tickets, (t) => t.datos.Estado),
    porImpacto: contar(plan.tickets, (t) => t.datos.Impacto),
    porOrigen: contar(plan.tickets, (t) => t.datos.Origen),
    porEspecialidad: contar(plan.tickets, (t) => t.datos.Categoria_Nombre ?? 'Sin categoría'),
    sinAsignar: plan.tickets.filter((t) => t.datos.Estado === 'Abierto' && !t.datos.ID_Tecnico).length,
    ubicaciones: plan.ubicaciones.length,
    cerrojos: plan.bloqueos.length,
    auditoria: plan.auditoria.length,
    especialidadesNuevas: plan.especialidadesNuevas.map((e) => e.nombre),
  };
};
