import { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Inbox, Bell, WifiOff, Wifi,
  Activity, Briefcase, ShieldCheck, CheckCircle2, Check, AlertTriangle
} from 'lucide-react';
import { db, COLECCIONES, aprovisionarPersonal } from '../firebase';
import { collection, addDoc, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { useSearchParams } from 'react-router-dom';
import { SECCIONES } from './panel/secciones';
import { codigoEspecialidad, codigoTicket, idCortoPersonal } from '../utils/idCorto';
import GeneradorQR from './GeneradorQR';
import BandejaTickets from './BandejaTickets';
import ModalConfirmacion from './ModalConfirmacion';
import SeccionEquipo from './panel/SeccionEquipo';
import SeccionConfiguracion from './panel/SeccionConfiguracion';
import SeccionInicio from './panel/SeccionInicio';
import SeccionEstadisticas from './panel/SeccionEstadisticas';
import SeccionExportacion from './panel/SeccionExportacion';
import SeccionNuevoReporte from './panel/SeccionNuevoReporte';
import SeccionMisTareas from './panel/SeccionMisTareas';
import SeccionAtencion from './panel/SeccionAtencion';
import SeccionAgenda from './panel/SeccionAgenda';
import SeccionActividad from './panel/SeccionActividad';
import { esPrincipal, esRolGerencial, seccionInicial, seccionesPermitidas } from '../utils/permisosRol';
import { estaAbierto } from '../utils/metricasTickets';
import { tecnicoDeSesion } from '../utils/ejecucionTecnica';
import { camposDeEspecialidades, cubreEspecialidad, idsDeEspecialidad, nombresDeEspecialidad } from '../utils/especialidadesTecnico';
import { identidadDeEtiqueta, leerConfiguracion, umbralesDeSalud } from '../utils/configuracionCuenta';
import { esServicioEnCampo } from '../utils/servicioCampo';
import { SEDE_BASE_MAX, sedeBaseDe, sedesDeLaEmpresa } from '../utils/asignacionPorSede';
import { sanearTexto } from '../utils/ubicacionQR';
import BarraLateral from './panel/BarraLateral';
import EncabezadoPanel from './panel/EncabezadoPanel';
import VistaBusqueda from './panel/VistaBusqueda';
import VistaNotificaciones from './panel/VistaNotificaciones';
import AvisosFlotantes from './panel/AvisosFlotantes';
import ModalAprovisionamiento from './panel/ModalAprovisionamiento';
import { useEstadoRed } from '../hooks/useEstadoRed';
import { useSesionCorporativa } from '../hooks/useSesionCorporativa';
import { useColeccionDeCuenta } from '../hooks/useColeccionDeCuenta';
import { useCierresPendientes } from '../hooks/useCierresPendientes';
import { useAsignacionesNuevas } from '../hooks/useAsignacionesNuevas';
import { useAvisos } from '../hooks/useAvisos';
import { useNotificaciones } from '../hooks/useNotificaciones';
import { agruparNotificaciones, contarSinLeer, ordenarRecientesPrimero } from '../utils/notificacionesAgrupadas';
import { useTurno } from '../hooks/useTurno';
import { usePreferenciasPersona } from '../hooks/usePreferenciasPersona';
import { ContextoAnimaciones, debeAnimar, useMovimientoReducido } from '../hooks/useAnimaciones';
import { ContextoDesplazamiento } from '../hooks/useDesplazamiento';
import { useFlechasEnListas } from '../hooks/useFlechasEnListas';
import { useEsqueleto } from '../hooks/useEsqueleto';
import CambioSuave from './panel/CambioSuave';
import ConEsqueleto, { EsqueletoGenerico } from './panel/Esqueletos';
import VolverArriba from './panel/VolverArriba';
import { useMotorTickets } from '../hooks/useMotorTickets';
import VentanaSuspension from './panel/inicio/VentanaSuspension';
import { pestanaDeTicket } from '../utils/bandejaTickets';
import { useJornadaEquipo } from '../hooks/useJornadaEquipo';
import { useUltimaVisita } from '../hooks/useUltimaVisita';
import { obtenerTexto } from '../utils/texto';

// === PADRÓN UNIFICADO DE PERSONAL ===
// Técnicos, Empleados base y Administradores son el mismo tipo de registro (colección
// `tecnicos`, alias COLECCIONES.PERSONAL) discriminado por el campo `rol`. Un
// documento legado sin `rol` se trata como técnico por retrocompatibilidad,
// ya que esa era la única colección que existía antes de esta unificación.
// Destino de Estadísticas sin nada pedido (se llega a la pestaña Resumen, sin periodo, cifra ni tarjeta fijados).
const DESTINO_ESTADISTICAS_INICIAL = { pestana: 'resumen', idTecnico: null, resaltar: null, periodo: null, contador: 0 };

const ROL_TECNICO = 'tecnico';
const ROL_EMPLEADO = 'empleado';

const inicialesDeNombre = (nombre) =>
  String(nombre || 'FX').split(' ').filter(Boolean).map((parte) => parte[0]).join('').substring(0, 2).toUpperCase();

// Funciones puras de módulo: viven fuera del componente para no ejecutarse como
// parte del render (regla react-hooks/purity) y para que el borrador sea leído
// una sola vez como estado inicial.
const marcaDeTiempo = () => Date.now();

const normalizarNotificacion = (id, data) => ({
  id,
  tipo: data.tipo || 'sistema',
  titulo: data.titulo || { es: 'Alerta', en: 'Alert' },
  mensaje: data.mensaje || { es: 'Sin descripción.', en: 'No description.' },
  tiempo: data.tiempo || { es: 'Reciente', en: 'Recent' },
  leido: data.leido || false,
  snoozed: data.snoozed || false,
  expandido: data.expandido || false,
  snoozeUntil: data.snoozeUntil || null,
  timestamp: data.timestamp,
  ...data,
});

const normalizarEspecialidad = (id, data) => ({
  id,
  nombre: data.nombre || 'Sin nombre',
  sla_base: data.sla_base || '24',
  tipo_ruteo: data.tipo_ruteo || 'automatico',
  estado: data.estado || 'Activa',
  ...data,
});

const normalizarPersonal = (id, data) => ({
  id,
  nombre: data.nombre || 'Usuario desconocido',
  email: data.email || 'sin-correo@fixent.coop',
  estado: data.estado || 'Inactivo',
  rol: data.rol || ROL_TECNICO,
  // «General» ya es una especialidad real: sin especialidad, el texto queda vacío (nombresDeEspecialidad lo lee así).
  especialidad: data.especialidad || '',
  departamento: data.departamento || '',
  // Sede base (RD-104): opcional; las fichas anteriores no traen el campo y cuentan como de todas las sedes.
  sedeBase: sedeBaseDe(data),
  tickets: data.tickets || 0,
  ...data,
});

// Traduce el fallo de `invitarPersonal` a un mensaje accionable. El código llega
// en `error.details.codigo` (HttpsError) y, de no existir, en `error.code`.
const mensajeFalloInvitacion = (error) => {
  const codigo = error?.details?.codigo || error?.code || '';
  const textos = {
    'correo-en-uso': {
      es: 'Ese correo ya está registrado en Fixent y no puede asociarse a esta cuenta.',
      en: 'That email is already registered in Fixent and cannot be linked to this account.',
    },
    'ya-activo': {
      es: 'Esa persona ya activó su acceso al sistema.',
      en: 'That person has already activated their access.',
    },
    'limite-invitaciones': {
      es: 'Se alcanzó el límite de invitaciones por hora. Inténtalo de nuevo más tarde.',
      en: 'The hourly invitation limit was reached. Try again later.',
    },
    'sin-permiso': {
      es: 'Tu perfil no tiene permiso para registrar personal.',
      en: 'Your profile is not allowed to register team members.',
    },
    'correo-invalido': {
      es: 'El correo electrónico no es válido.',
      en: 'The email address is not valid.',
    },
    'tiempo-agotado': {
      es: 'El servidor tardó demasiado en responder. Revisa la lista antes de volver a intentarlo.',
      en: 'The server took too long to respond. Check the list before retrying.',
    },
  };
  return textos[codigo] || {
    es: 'No se pudo guardar al colaborador. Revisa tu conexión e inténtalo de nuevo.',
    en: 'Could not save the team member. Check your connection and try again.',
  };
};

const CLAVE_BORRADOR = 'fixent_draft_tecnico';

const formularioVacio = (rol) => ({
  nombre: '', email: '', ID_Especialidades: [], sedeBase: '', departamento: '', estado: 'Activo', rol,
});

// Devuelve el borrador guardado solo si pertenece al mismo rol y tiene contenido.
const leerBorradorPersonal = (rol) => {
  try {
    const crudo = localStorage.getItem(CLAVE_BORRADOR);
    if (!crudo) return null;
    const borrador = JSON.parse(crudo);
    if (!(borrador?.rol === rol && (borrador.nombre || borrador.email))) return null;
    // Un borrador guardado antes de las especialidades múltiples tiene una sola (`ID_Especialidad`).
    const resto = { ...borrador };
    const unica = resto.ID_Especialidad;
    delete resto.ID_Especialidad;
    delete resto.especialidad;
    return { ...formularioVacio(rol), ...resto, ID_Especialidades: idsDeEspecialidad({ ID_Especialidades: resto.ID_Especialidades, ID_Especialidad: unica }) };
  } catch (error) {
    console.error('[Fixent][Borrador] No se pudo restaurar el borrador local:', error);
    return null;
  }
};

const guardarBorradorPersonal = (datos) => {
  try {
    localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(datos));
  } catch (error) {
    console.error('[Fixent][Borrador] No se pudo guardar el borrador local:', error);
  }
};

const descartarBorradorPersonal = () => {
  try {
    localStorage.removeItem(CLAVE_BORRADOR);
  } catch (error) {
    console.error('[Fixent][Borrador] No se pudo descartar el borrador local:', error);
  }
};

// ¿El formulario difiere de su estado inicial? Ignora espacios al inicio y al final.
const huboCambios = (inicial, actual) =>
  !inicial || Object.keys(inicial).some((campo) =>
    String(inicial[campo] ?? '').trim() !== String(actual?.[campo] ?? '').trim());

export default function PanelControl({ usuario }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Navegación de primer nivel (clave de SECCIONES) y pestañas internas de la
  // sección de equipo. Separar ambos ejes evita que una pestaña pueda "apagar"
  // una sección completa.
  // La sección activa vive en la URL (?seccion=qrs): al recargar con F5 o compartir el
  // enlace se vuelve al mismo lugar, y el botón Atrás del navegador funciona.
  const [parametrosUrl, setParametrosUrl] = useSearchParams();
  const seccionUrl = parametrosUrl.get('seccion');
  const setSeccionActiva = (seccion) => setParametrosUrl({ seccion });
  const [tabActiva, setTabActiva] = useState('tecnicos'); 
  // Día que muestra Inicio (Hoy o Ayer). Vive aquí, no en Inicio, para que se conserve al ir a otra sección y volver
  // (RD-062); al abrir o recargar la aplicación vuelve a «Hoy» porque es solo memoria de la pantalla.
  const [diaInicio, setDiaInicio] = useState('hoy');
  // Ticket que la Bandeja abre al entrar desde Inicio (un clic: de «requiere atención» al detalle).
  const [ticketAAbrir, setTicketAAbrir] = useState(null);
  // Vista con la que la Bandeja nace al llegar desde las cifras o los asuntos de Inicio ({ filtro, estado }); `contadorVista` fuerza el remontaje.
  const [vistaBandeja, setVistaBandeja] = useState(null);
  const [contadorVista, setContadorVista] = useState(0);
  // Acción rápida: ticket abierto en su ventana encima de la pantalla actual (sin cambiar de sección).
  const [ticketVentana, setTicketVentana] = useState(null);
  // Acción rápida de un asunto bloqueado o en pausa: su ficha encima de la pantalla actual (id del ticket).
  const [suspensionVentana, setSuspensionVentana] = useState(null);
  // Destino dentro de Estadísticas al llegar desde Inicio ({ pestana, idTecnico, resaltar, periodo }).
  const [destinoEstadisticas, setDestinoEstadisticas] = useState(DESTINO_ESTADISTICAS_INICIAL);
  // Periodo con el que debe abrirse Actividad cuando se llega desde Inicio («Ver todo» de Novedades); null = el suyo propio.
  const [periodoActividad, setPeriodoActividad] = useState(null);
  // Zona con scroll de todas las secciones: al cambiar de sección vuelve arriba (si no, conservaría el scroll de la anterior).
  const principalRef = useRef(null);
  
  // === ESTADO Y PERSISTENCIA DE IDIOMA (i18n) ===
  const [idioma, setIdioma] = useState(() => {
    return localStorage.getItem('fixent_idioma') || 'es';
  });

  useEffect(() => {
    localStorage.setItem('fixent_idioma', idioma);
  }, [idioma]);
  
  // === ESTADOS DEL BUSCADOR GLOBAL Y FILTROS ===
  const [busqueda, setBusqueda] = useState('');
  const [categoriasSeleccionadas, setCategoriasSeleccionadas] = useState([]); 
  const [filtroEstado, setFiltroEstado] = useState('todos'); 
  
  // === ESTADO DE RED (fuente única compartida con el Login) ===
  const { isOffline, conexionRestaurada } = useEstadoRed();
  
  // === ESTADOS DEL MODAL Y FORMULARIO ===
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('usuario'); // Controla si es Usuario o Especialidad
  const [modalEditId, setModalEditId] = useState(null); // null = alta; string = edición de ese registro real
  const [especialidadBloqueada, setEspecialidadBloqueada] = useState(false); // alta con la especialidad fija (viene de una alerta)
  const [guardando, setGuardando] = useState(false);
  const [borradorRestaurado, setBorradorRestaurado] = useState(false);
  const [formData, setFormData] = useState(() => formularioVacio('tecnico'));
  // Valores con los que se abrió el modal en modo edición (null en altas).
  const [formInicial, setFormInicial] = useState(null);
  // En edición, «Guardar cambios» solo se habilita si algo cambió.
  const hayCambios = !modalEditId || huboCambios(formInicial, formData);

  // === ESTADOS DE UI (NOTIFICACIONES Y PERFIL) ===
  const [showNotificaciones, setShowNotificaciones] = useState(false);
  const dropdownRef = useRef(null); 
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const profileRef = useRef(null);


  const { perfil, cuenta, idCuenta } = useSesionCorporativa(usuario);

  // Vistas por rol: cada rol solo llega a las secciones que le corresponden (la URL no las salta).
  // Mientras el perfil carga (rol sin resolver) no se decide ninguna sección.
  const rolSesion = perfil?.rol ?? null;
  // Solo el Administrador principal nombra, edita y retira administradores (las reglas lo exigen en el servidor).
  const puedeGestionarAdmins = esPrincipal(rolSesion);
  const seccionSolicitada = Object.hasOwn(SECCIONES, seccionUrl) ? seccionUrl : null;
  // La Agenda existe solo con «Servicios en campo» activo (RD-099). Mientras la cuenta carga no se sabe: se respeta la sección de la
  // URL para no sacar a la persona de la Agenda al recargar; el menú, en cambio, no la ofrece hasta saberlo.
  const serviciosEnCampoActivo = cuenta ? leerConfiguracion(cuenta).serviciosEnCampo : false;
  const seccionActiva = !rolSesion
    ? (seccionSolicitada ?? 'inicio')
    : (seccionesPermitidas(rolSesion, { serviciosEnCampo: cuenta ? serviciosEnCampoActivo : true }).includes(seccionSolicitada) ? seccionSolicitada : seccionInicial(rolSesion));
  const { toastsActivos, lanzarToast, removerToast, mostrarAviso } = useAvisos(idCuenta);
  const { estadoTurno, turnoDesde, confirmModal, solicitarCambioTurno, ejecutarCambioTurno, cancelarCambioTurno } = useTurno({ usuario, perfil, idCuenta, idioma, lanzarToast });
  // «Animaciones» es una preferencia de la persona; si el dispositivo pide reducir el movimiento, nunca se anima.
  const { animaciones, cambiarAnimaciones } = usePreferenciasPersona({ usuario, perfil });
  const movimientoReducido = useMovimientoReducido();
  const animar = debeAnimar(animaciones, movimientoReducido);
  useFlechasEnListas(principalRef, animar); // flechas arriba/abajo entre las filas de toda lista o tabla del panel (RD-062)

  // Eliminación de registros: { tipo: 'personal' | 'especialidad', id, nombre } o null.
  const [solicitudEliminacion, setSolicitudEliminacion] = useState(null);
  const [eliminando, setEliminando] = useState(false);
  
  // Una cuenta nueva no hereda avisos ni equipo de otra: cada listener filtra por idCuenta.
  const manejarFalloListener = (error, coleccion) => {
    lanzarToast({
      tipo: 'alerta',
      titulo: {es: 'Sincronización interrumpida', en: 'Sync interrupted'},
      mensaje: {
        es: `No se pudo mantener la conexión en tiempo real con "${coleccion}". Recarga la página si el problema persiste.`,
        en: `The real-time connection to "${coleccion}" could not be maintained. Reload the page if the problem persists.`,
      },
      tiempo: {es: 'Justo ahora', en: 'Just now'}
    }, 'info');
  };

  const { datos: notificaciones } = useColeccionDeCuenta({
    coleccion: COLECCIONES.NOTIFICACIONES, idCuenta,
    normalizar: normalizarNotificacion, ordenarPor: 'timestamp', alError: manejarFalloListener,
  });
  const { datos: especialidadesBD, cargando: cargandoEspecialidades } = useColeccionDeCuenta({
    coleccion: COLECCIONES.ESPECIALIDADES, idCuenta,
    normalizar: normalizarEspecialidad, ordenarPor: 'fechaCreacion', alError: manejarFalloListener,
  });
  const { datos: personal, cargando: cargandoPersonal } = useColeccionDeCuenta({
    coleccion: COLECCIONES.PERSONAL, idCuenta,
    normalizar: normalizarPersonal, ordenarPor: 'fechaCreacion', alError: manejarFalloListener,
  });
  const { datos: tickets, cargando: cargandoTickets } = useColeccionDeCuenta({
    coleccion: COLECCIONES.TICKETS, idCuenta, ordenarPor: 'Creado_En', alError: manejarFalloListener,
    // `_pendiente`: el ticket tiene escrituras locales que el servidor aún no confirmó (cierres hechos sin red, Paso 3.3 · 1C).
    conMetadatos: true,
    normalizar: (id, data, metadata) => ({ id, ...data, _pendiente: metadata?.hasPendingWrites === true }),
  });
  const cierresPendientes = useCierresPendientes({
    tickets, uid: usuario?.uid, listo: !cargandoTickets,
    alAvisar: (avisos) => avisos.forEach((aviso) => lanzarToast(aviso, 'info_local')),
  });
  const { datos: ubicacionesQR, cargando: cargandoUbicaciones } = useColeccionDeCuenta({
    coleccion: COLECCIONES.UBICACIONES_QR, idCuenta, alError: manejarFalloListener,
  });
  // Esqueletos de carga (RD-066). Una pantalla espera a TODAS las colecciones que dibuja (tickets, personas, especialidades y
  // etiquetas): con solo los tickets, los nombres y las cifras aparecerían a medias. `faseRol` cubre el momento en que aún
  // no se sabe quién es la persona (y, por tanto, qué pantalla le toca); vive aquí arriba para que su mínimo de 0,5 s no se
  // pierda al cambiar de pantalla.
  const cargandoDatos = cargandoTickets || cargandoPersonal || cargandoEspecialidades || cargandoUbicaciones;
  const faseRol = useEsqueleto(!rolSesion);
  // Jornada de las cuentas (solo la lee la gerencia) y «desde tu última visita» de esta persona.
  const jornadaCuentas = useJornadaEquipo({ idCuenta, habilitado: esRolGerencial(rolSesion) });
  const ultimaVisita = useUltimaVisita({ usuario, perfil });
  const ticketsSinAsignar = tickets.filter((ticket) => ticket.Estado === 'Abierto' && !ticket.ID_Tecnico).length;
  const serviciosAbiertos = tickets.filter((ticket) => esServicioEnCampo(ticket) && estaAbierto(ticket)).length;
  const tecnicoActual = tecnicoDeSesion(personal, usuario?.uid);
  const tareasPendientes = tecnicoActual
    ? tickets.filter((ticket) => ticket.ID_Tecnico === tecnicoActual.id && estaAbierto(ticket)).length
    : 0;
  // Aviso al técnico cuando le asignan un servicio en campo (2E-iii): local, sin servidor; solo para quien es técnico.
  useAsignacionesNuevas({
    tickets, uid: usuario?.uid, idTecnico: tecnicoActual?.id,
    listo: !cargandoTickets && !cargandoPersonal,
    alAvisar: (avisos) => avisos.forEach((aviso) => lanzarToast(aviso, 'info_local')),
  });

  const nombreOperador = perfil?.nombre || usuario?.displayName || usuario?.email || 'Operador';
  const inicialesOperador = inicialesDeNombre(nombreOperador);
  const nombreEmpresa = cuenta?.nombreEmpresa || '';

  const configuracion = leerConfiguracion(cuenta);
  const identidadEtiqueta = identidadDeEtiqueta(cuenta);

  // Motor de tickets (RD-009): numeración consecutiva y RN-201 desde la sesión del administrador.
  useMotorTickets({
    // Espera a TODAS las colecciones que decide el motor: sin las etiquetas no se conoce la sede del ticket y sin el equipo no hay
    // técnicos; asignar con datos a medias repartiría mal (RD-104).
    idCuenta, uid: usuario?.uid, rol: perfil?.rol, isOffline, cargando: cargandoDatos || !cuenta,
    autoAsignacion: configuracion.autoAsignacion, limiteCarga: Number(configuracion.limiteCargaTecnico),
    tickets, ubicaciones: ubicacionesQR, personal, especialidades: especialidadesBD,
    // Hecho de la operación: se guarda una sola vez por ticket (aunque haya varias sesiones de
    // administración abiertas o se recargue la página) para que la administración lo pueda revisar.
    avisarSinTecnico: (ticket, especialidad) => lanzarToast({
      persistir: true,
      idUnico: `sinTecnico_${ticket.id}`,
      tipo: 'alerta',
      titulo: { es: 'Ticket sin técnico disponible', en: 'No technician available' },
      mensaje: {
        es: `${codigoTicket(ticket)} (${especialidad.nombre}): no hay técnicos activos. Asígnalo manualmente.`,
        en: `${codigoTicket(ticket)} (${especialidad.nombre}): no active technicians. Assign it manually.`,
      },
      tiempo: { es: 'Justo ahora', en: 'Just now' },
      // Si llegan varios a la vez (p. ej. al registrar muchos tickets), el aviso flotante cuenta cuántos son en lugar de apilarlos.
      agrupar: {
        clave: 'sinTecnico',
        titulo: (n) => ({ es: `${n} tickets sin técnico disponible`, en: `${n} tickets with no technician available` }),
        mensaje: (n) => ({ es: `${n} tickets no encontraron técnicos activos. Asígnalos manualmente desde la Bandeja.`, en: `${n} tickets found no active technicians. Assign them manually from the Inbox.` }),
      },
    }),
    // Hay técnicos de la especialidad, pero todos llegaron al máximo de tareas abiertas (RD-104): el ticket espera en la Bandeja abierta.
    avisarCargaCompleta: (ticket, especialidad, limite) => lanzarToast({
      persistir: true,
      idUnico: `cargaCompleta_${ticket.id}`,
      tipo: 'alerta',
      titulo: { es: 'Técnicos con la carga completa', en: 'Technicians at full capacity' },
      mensaje: {
        es: `${codigoTicket(ticket)} (${especialidad.nombre}): todos los técnicos llegaron a su máximo de ${limite} tareas. Asígnalo a mano o sube el máximo en Configuración.`,
        en: `${codigoTicket(ticket)} (${especialidad.nombre}): every technician reached their maximum of ${limite} tasks. Assign it by hand or raise the maximum in Settings.`,
      },
      tiempo: { es: 'Justo ahora', en: 'Just now' },
      agrupar: {
        clave: 'cargaCompleta',
        titulo: (n) => ({ es: `${n} tickets esperan cupo`, en: `${n} tickets awaiting capacity` }),
        mensaje: (n) => ({ es: `${n} tickets esperan en la Bandeja abierta: todos los técnicos llegaron a su máximo. Asígnalos a mano o sube el máximo en Configuración.`, en: `${n} tickets are waiting in the Open inbox: every technician reached their maximum. Assign them by hand or raise the maximum in Settings.` }),
      },
    }),
  });

  const {
    marcarTodasComoLeidas,
    toggleLeido, posponerNotificacion, toggleExpandir, clickEnNotificacion, toggleLeidoGrupo, clickEnGrupo,
  } = useNotificaciones({ notificaciones, lanzarToast, mostrarAviso });
  // Campana: siempre lo más reciente primero y los avisos del mismo tipo en uno solo (RD-067). El Centro de
  // Notificaciones es el registro completo: cada aviso por separado, también de lo más reciente a lo más antiguo.
  const notificacionesCampana = useMemo(() => agruparNotificaciones(notificaciones), [notificaciones]);
  const notificacionesRegistro = useMemo(() => ordenarRecientesPrimero(notificaciones), [notificaciones]);
  const notificacionesNoLeidas = contarSinLeer(notificacionesCampana);

  // === ESCUDO RENDERIZADOR Y FORMATEO DE TIEMPO REAL ===
  const formatearFecha = (timestamp, lang) => {
    if (!timestamp) return '';
    const fecha = new Date(timestamp);
    return new Intl.DateTimeFormat(lang === 'es' ? 'es-CO' : 'en-US', {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    }).format(fecha);
  };

  // `ahora` lo entrega un reloj que se actualiza cada minuto (useAhora) para que «Hace 5 min» no se quede congelado.
  const obtenerTiempoRelativo = (timestamp, lang, ahora = marcaDeTiempo()) => {
    if (!timestamp) return lang === 'es' ? 'Justo ahora' : 'Just now';
    const segundos = Math.floor((ahora - timestamp) / 1000);
    if (segundos < 60) return lang === 'es' ? 'Justo ahora' : 'Just now';
    const minutos = Math.floor(segundos / 60);
    if (minutos < 60) return lang === 'es' ? `Hace ${minutos} min` : `${minutos} min ago`;
    const horas = Math.floor(minutos / 60);
    if (horas < 24) return lang === 'es' ? `Hace ${horas} h` : `${horas} h ago`;
    const dias = Math.floor(horas / 24);
    return lang === 'es' ? `Hace ${dias} d` : `${dias} d ago`;
  };

  // Las escuchas en tiempo real viven en useColeccionDeCuenta (cleanup y manejo de errores centralizados).

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) setShowNotificaciones(false);
      if (profileRef.current && !profileRef.current.contains(event.target)) setShowProfileMenu(false);
    }
    // Esc cierra la campana de notificaciones y el menú del perfil (accesibilidad por teclado).
    function handleEscape(event) {
      if (event.key !== 'Escape') return;
      setShowNotificaciones(false);
      setShowProfileMenu(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  // Navegación de primer nivel. Limpia la búsqueda global porque su vista tiene
  // precedencia de render sobre cualquier sección, y cierra el sidebar móvil.
  const irASeccion = (seccion) => {
    principalRef.current?.scrollTo({ top: 0 });
    setSeccionActiva(seccion);
    setSidebarOpen(false);
    setBusqueda('');
    setCategoriasSeleccionadas([]);
    setFiltroEstado('todos');
    setTicketAAbrir(null);
    setTicketVentana(null);
    setSuspensionVentana(null);
    setVistaBandeja(null);
    setDestinoEstadisticas((previo) => ({ ...DESTINO_ESTADISTICAS_INICIAL, contador: previo.contador + 1 }));
    setPeriodoActividad(null);
  };

  // Abre Actividad en el periodo que se estaba mirando en Inicio (hoy o ayer).
  const irAActividad = (periodo) => {
    irASeccion('actividad');
    setPeriodoActividad(periodo ?? null);
  };

  // Abre la Bandeja ya filtrada ({ filtro: 'abierta'|'asignados'|'cerrados'|'todos', estado?: 'activos'|'enprogreso' }).
  const irABandeja = (vista) => {
    irASeccion('tickets');
    setVistaBandeja(vista);
    setContadorVista((n) => n + 1);
  };

  // Abre Estadísticas en la pestaña pedida y, si se indica: en el desempeño de un técnico, en un periodo
  // (el que se estaba mirando en Inicio) o con una cifra resaltada. Siempre se abre desde arriba (RD-067).
  const irAEstadisticas = ({ pestana = 'resumen', idTecnico = null, resaltar = null, periodo = null } = {}) => {
    irASeccion('estadisticas');
    setDestinoEstadisticas((previo) => ({ pestana, idTecnico, resaltar, periodo, contador: previo.contador + 1 }));
  };

  // Lleva a la Bandeja con la lista sola, en la pestaña donde vive el ticket y con su fila resaltada unos segundos.
  const irALaListaConTicket = (idTicket) => {
    irABandeja({ filtro: pestanaDeTicket(tickets.find((x) => x.id === idTicket)), resaltar: idTicket });
  };

  // Abre la Bandeja directamente en el detalle del ticket indicado.
  const irAlTicket = (idTicket) => {
    irASeccion('tickets');
    setTicketAAbrir(idTicket);
  };

  // Acciones rápidas (RD-040): se abren encima de la pantalla actual. El detalle del ticket reutiliza la ventana de
  // la Bandeja; añadir técnico reutiliza el alta de Equipo con la especialidad ya elegida.
  const accionesRapidas = {
    abrirTicket: (idTicket) => setTicketVentana(idTicket),
    abrirSuspension: (idTicket) => setSuspensionVentana(idTicket),
    anadirTecnico: (especialidad) => abrirModal('tecnico', null, { ID_Especialidades: [especialidad.id] }),
  };

  // «Mi perfil» del menú del operador: la pestaña Cuenta de Configuración (nombre, idioma, contraseña).
  const irAMiPerfil = () => {
    setParametrosUrl({ seccion: 'configuracion', pestana: 'cuenta' });
    setSidebarOpen(false);
    setBusqueda('');
  };

  const abrirHistorialCompleto = () => {
    setShowNotificaciones(false);
    irASeccion('notificaciones');
  };

  const handleGuardarUsuario = async (e) => {
    e.preventDefault();
    if (isOffline || !formData.email || !idCuenta || !hayCambios) return;
    if (esRolGerencial(formData.rol) && !puedeGestionarAdmins) return;
    setGuardando(true);

    const rolRegistro = formData.rol || ROL_TECNICO;
    // RN-201: el técnico se enlaza a sus especialidades por ID (hasta 5; la primera es la principal). Un ID que ya
    // no existe en la matriz se descarta. Los demás roles no llevan especialidad.
    const camposEspecialidad = rolRegistro === ROL_TECNICO
      ? camposDeEspecialidades(formData.ID_Especialidades, especialidadesBD)
      : { ID_Especialidades: [], ID_Especialidad: null, especialidad: 'N/A' };
    const payload = {
      nombre: formData.nombre || 'Nuevo Usuario',
      email: formData.email,
      rol: rolRegistro,
      ...camposEspecialidad,
      // Solo los técnicos reciben tickets por sede; en los demás roles el campo queda vacío.
      sedeBase: rolRegistro === ROL_TECNICO ? sanearTexto(sedeBaseDe(formData), SEDE_BASE_MAX) : '',
      departamento: rolRegistro === ROL_EMPLEADO ? (formData.departamento || '') : '',
      estado: formData.estado || 'Activo',
    };

    let resultadoInvitacion = null;

    try {
      if (modalEditId) {
        await updateDoc(doc(db, COLECCIONES.PERSONAL, modalEditId), payload);
      } else {
        resultadoInvitacion = await aprovisionarPersonal(payload, { idioma, idCuenta });
      }

      cerrarModal();

      const sinCorreo = resultadoInvitacion && !resultadoInvitacion.invitacionEnviada;
      lanzarToast({
        tipo: sinCorreo ? 'alerta' : 'sistema',
        titulo: modalEditId
          ? {es: 'Registro actualizado', en: 'Record updated'}
          : sinCorreo
            ? {es: 'Alta registrada, invitación pendiente', en: 'Registered, invitation pending'}
            : resultadoInvitacion?.reenvio
              ? {es: 'Invitación reenviada', en: 'Invitation resent'}
              : {es: 'Invitación enviada', en: 'Invitation sent'},
        mensaje: modalEditId
          ? {
              es: `Los datos de ${payload.nombre} quedaron actualizados en el equipo.`,
              en: `${payload.nombre} was updated in the team.`,
            }
          : sinCorreo
            ? {
                es: `${payload.nombre} quedó registrado, pero el correo no pudo enviarse a ${payload.email}. Vuelve a registrar el mismo correo para reintentar.`,
                en: `${payload.nombre} was registered, but the email could not be sent to ${payload.email}. Register the same email again to retry.`,
              }
            : {
                es: `${payload.nombre} ya forma parte del equipo. Recibirá en ${payload.email} la invitación para crear su contraseña.`,
                en: `${payload.nombre} is now on the team. They will receive an invitation at ${payload.email} to create their password.`,
              },
        tiempo: {es: 'Justo ahora', en: 'Just now'}
      });
      if (sinCorreo) {
        console.error('[Fixent][Invitación] Correo no enviado:', resultadoInvitacion.motivo, resultadoInvitacion.detalle);
      }
      if (!modalEditId) descartarBorradorPersonal();
      setFormData(formularioVacio('tecnico'));
    } catch (error) {
      console.error("Error Firebase:", error);
      lanzarToast({
        tipo: 'alerta',
        titulo: {es: 'Fallo de guardado', en: 'Save failure'},
        mensaje: mensajeFalloInvitacion(error),
        tiempo: {es: 'Justo ahora', en: 'Just now'}
      });
    } finally { setGuardando(false); }
  };

  // Los botones de la lista solo abren la confirmación; la baja real ocurre en
  // `confirmarEliminacion` tras la decisión explícita del operador.
  const handleEliminarPersonal = (id) => {
    const registro = personal.find((p) => p.id === id);
    if (esRolGerencial(registro?.rol) && !puedeGestionarAdmins) return;
    setSolicitudEliminacion({ tipo: 'personal', id, nombre: registro?.nombre || '' });
  };

  const getEstiloNotificacion = (tipo) => {
    switch(tipo) {
      case 'seguridad': return { bg: 'bg-red-50', border: 'border-red-500', icon: ShieldCheck, color: 'text-red-500' };
      case 'alerta': return { bg: 'bg-orange-50', border: 'border-orange-500', icon: AlertTriangle, color: 'text-orange-500' };
      case 'operacion': return { bg: 'bg-indigo-50', border: 'border-indigo-500', icon: Briefcase, color: 'text-indigo-500' };
      case 'sistema': return { bg: 'bg-cyan-50', border: 'border-cyan-500', icon: CheckCircle2, color: 'text-cyan-500' };
      case 'red': return { bg: 'bg-yellow-50', border: 'border-yellow-500', icon: Activity, color: 'text-yellow-600' };
      default: return { bg: 'bg-slate-50', border: 'border-slate-500', icon: Bell, color: 'text-slate-500' };
    }
  };

  // === VISTAS DERIVADAS DEL PADRÓN ÚNICO (sin arreglos de prueba) ===
  // Técnicos, Empleados y Administradores son el mismo equipo filtrado por `rol`.
  // El nombre mostrado sale de la matriz vigente (por ID), de modo que renombrar una especialidad
  // se refleja en sus técnicos; los registros anteriores al enlace por ID conservan su texto.
  const tecnicosData = personal
    .filter(p => (p.rol || ROL_TECNICO) === ROL_TECNICO)
    .map(p => ({ ...p, especialidad: nombresDeEspecialidad(p, especialidadesBD) }));
  const empleadosData = personal.filter(p => p.rol === ROL_EMPLEADO);
  // Administrador principal (rol guardado 'socio') y Administrador comparten la pestaña de administradores.
  const administradoresData = personal.filter(p => esRolGerencial(p.rol));

  // === EFECTO DE AUTOGUARDADO (la vigilancia de red vive en useEstadoRed) ===
  const handleInputChange = (campo, valor) => {
    const nuevosDatos = { ...formData, [campo]: valor };
    setFormData(nuevosDatos);
    // El borrador solo protege el alta de personal: no se mezcla con ediciones
    // de registros existentes ni con el formulario de especialidades.
    if (modalMode === 'usuario' && !modalEditId) guardarBorradorPersonal(nuevosDatos);
  };

  // `registro` viene poblado al abrir el modal en modo edición: precarga el
  // formulario y activa la rama `updateDoc` en el guardado.
  const abrirModal = (param = 'tecnico', registro = null, preseleccion = null) => {
    // Modo Lectura: ningún formulario de aprovisionamiento se abre sin red.
    if (isOffline) return;
    // Los administradores solo los gestiona el Administrador principal.
    if ((esRolGerencial(param) || esRolGerencial(registro?.rol)) && !puedeGestionarAdmins) return;

    setModalEditId(registro?.id ?? null);
    // Con una especialidad preseleccionada (alerta «especialidad sin técnicos») la alta nace con ella fija; desde Equipo el selector es libre.
    setEspecialidadBloqueada(param !== 'especialidad' && !registro && Boolean(preseleccion?.ID_Especialidades?.length));

    let inicial;
    let restaurado = false;
    if (param === 'especialidad') {
      setModalMode('especialidad');
      inicial = registro
        ? { nombre: registro.nombre, sla: String(registro.sla_base ?? '24'), ruteo: registro.tipo_ruteo ?? 'automatico' }
        : { nombre: '', sla: configuracion.slaBaseHoras, ruteo: 'automatico' };
      setFormData(inicial);
    } else {
      setModalMode('usuario');
      // Las especialidades vigentes del técnico, en su orden (la primera es la principal); un registro antiguo que
      // solo guardaba el nombre se enlaza por ese nombre.
      const idsVigentes = registro ? idsDeEspecialidad(registro).filter((id) => especialidadesBD.some((esp) => esp.id === id)) : [];
      const idsEspecialidad = idsVigentes.length
        ? idsVigentes
        : especialidadesBD.filter((esp) => cubreEspecialidad(registro, esp)).map((esp) => esp.id);
      inicial = registro
        ? { nombre: registro.nombre, email: registro.email, ID_Especialidades: idsEspecialidad, sedeBase: sedeBaseDe(registro), departamento: registro.departamento ?? '', estado: registro.estado ?? 'Activo', rol: registro.rol ?? param }
        : formularioVacio(param);
      // En altas se recupera el borrador pendiente del mismo rol, si existe.
      const borrador = registro ? null : leerBorradorPersonal(param);
      restaurado = Boolean(borrador);
      setFormData({ ...(borrador ?? inicial), ...(preseleccion ?? {}) });
    }
    setFormInicial(registro ? inicial : null);
    setIsModalOpen(true);
    if (restaurado) {
      setBorradorRestaurado(true);
      setTimeout(() => setBorradorRestaurado(false), 6000);
    }
  };

  // === FUNCIÓN QUE GUARDA LA ESPECIALIDAD REAL EN FIREBASE (alta o edición) ===
  const handleGuardarEspecialidad = async (e) => {
    e.preventDefault();
    if (isOffline || !formData.nombre || !hayCambios) return;
    setGuardando(true);

    const payload = {
      nombre: formData.nombre,
      sla_base: formData.sla || configuracion.slaBaseHoras,
      tipo_ruteo: formData.ruteo || 'automatico',
      estado: 'Activa',
    };

    try {
      if (modalEditId) {
        await updateDoc(doc(db, COLECCIONES.ESPECIALIDADES, modalEditId), payload);
      } else {
        await addDoc(collection(db, COLECCIONES.ESPECIALIDADES), {
          ...payload,
          idCuenta,
          fechaCreacion: marcaDeTiempo(),
          creadoPor: usuario?.uid ?? null,
        });
      }
      cerrarModal();
      lanzarToast({
        tipo: 'sistema',
        titulo: modalEditId
          ? {es: 'Especialidad actualizada', en: 'Specialty updated'}
          : {es: 'Área operativa creada', en: 'Operational area created'},
        mensaje: {es: `"${formData.nombre}" quedó guardada.`, en: `"${formData.nombre}" was saved.`},
        tiempo: {es: 'Justo ahora', en: 'Just now'}
      });
    } catch (error) {
      console.error("Error Firebase:", error);
      lanzarToast({
        tipo: 'alerta',
        titulo: {es: 'Fallo de guardado', en: 'Save failure'},
        mensaje: {es: 'No se pudo guardar la especialidad. Inténtalo de nuevo.', en: 'Could not save the specialty. Try again.'},
        tiempo: {es: 'Justo ahora', en: 'Just now'}
      });
    } finally { setGuardando(false); }
  };

  const handleEliminarEspecialidad = (id) => {
    const registro = especialidadesBD.find((e) => e.id === id);
    setSolicitudEliminacion({ tipo: 'especialidad', id, nombre: registro?.nombre || '' });
  };

  const cancelarEliminacion = () => { if (!eliminando) setSolicitudEliminacion(null); };

  const confirmarEliminacion = async () => {
    if (!solicitudEliminacion || eliminando) return;
    const { tipo, id } = solicitudEliminacion;
    const esPersonal = tipo === 'personal';
    setEliminando(true);

    try {
      await deleteDoc(doc(db, esPersonal ? COLECCIONES.PERSONAL : COLECCIONES.ESPECIALIDADES, id));
      lanzarToast({
        tipo: 'alerta',
        titulo: esPersonal
          ? {es: 'Registro eliminado', en: 'Record deleted'}
          : {es: 'Especialidad eliminada', en: 'Specialty deleted'},
        mensaje: esPersonal
          ? {es: 'El colaborador se retiró del equipo.', en: 'The team member was removed from the team.'}
          : {es: 'El área operativa se eliminó.', en: 'The operational area was deleted.'},
        tiempo: {es: 'Justo ahora', en: 'Just now'}
      });
      setSolicitudEliminacion(null);
    } catch (error) {
      console.error('[Fixent][Eliminación] No se pudo eliminar el registro:', error);
      lanzarToast({
        tipo: 'alerta',
        titulo: {es: 'No se pudo eliminar', en: 'Could not delete'},
        mensaje: {es: 'Revisa tu conexión y tus permisos e inténtalo de nuevo.', en: 'Check your connection and permissions and try again.'},
        tiempo: {es: 'Justo ahora', en: 'Just now'}
      });
    } finally {
      setEliminando(false);
    }
  };

  const cerrarModal = () => { setIsModalOpen(false); setModalEditId(null); setBorradorRestaurado(false); };

  // === BUSCADOR GLOBAL NORMALIZADO Y BLINDADO ===
  const normalizarTexto = (texto) => String(texto || '').normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const isSearching = busqueda.trim().length > 0;
  const terminoBusqueda = normalizarTexto(busqueda);
  
  // También se busca por el código corto que muestran las tablas (TEC-XXXXXX, EMP-…, ADM-…).
  const matchBusqueda = (item) => Object.values(item).some(val => val != null && normalizarTexto(val).includes(terminoBusqueda))
    || normalizarTexto(idCortoPersonal(item)).includes(terminoBusqueda);
  // El estado se persiste siempre en español ('Activo'/'Inactivo'): es un valor
  // de dominio, no una cadena de interfaz. El filtro compara contra esa forma
  // canónica sin importar el idioma activo de la UI (antes divergía en inglés).
  const matchEstado = (item) => filtroEstado === 'todos' || (item.estado || '').toLowerCase() === filtroEstado;
  const mostrarCategoria = (categoria) => categoriasSeleccionadas.length === 0 || categoriasSeleccionadas.includes(categoria);

  const tecnicosFiltrados = tecnicosData.filter(t => matchBusqueda(t) && matchEstado(t));
  const empleadosFiltrados = empleadosData.filter(e => matchBusqueda(e) && matchEstado(e));
  const administradoresFiltrados = administradoresData.filter(a => matchBusqueda(a) && matchEstado(a));
  const especialidadesFiltradas = especialidadesBD.filter(esp => normalizarTexto(esp.nombre).includes(terminoBusqueda) || normalizarTexto(codigoEspecialidad(esp)).includes(terminoBusqueda));

  const totalResultados = 
    (mostrarCategoria('tecnicos') ? tecnicosFiltrados.length : 0) +
    (mostrarCategoria('especialidades') ? especialidadesFiltradas.length : 0) +
    (mostrarCategoria('empleados') ? empleadosFiltrados.length : 0) +
    (mostrarCategoria('administradores') ? administradoresFiltrados.length : 0);


  // === DICCIONARIOS DE TRADUCCIÓN CORPORATIVA ===

  const traducirEspecialidad = (esp) => {
    if (idioma === 'es') return esp;
    const dict = { 'Hidráulico': 'Hydraulic', 'Eléctrico': 'Electrical', 'Obra Civil': 'Civil Work', 'Estructural': 'Structural', 'HVAC': 'HVAC' };
    // Un técnico puede tener varias («Eléctrico, General»): se traduce cada una.
    return String(esp ?? '').split(', ').map((nombre) => dict[nombre] || nombre).join(', ');
  };

  const traducirDepto = (depto) => {
    if (idioma === 'es') return depto;
    const dict = { 'Mantenimiento': 'Maintenance', 'Logística': 'Logistics' };
    return dict[depto] || depto;
  };

  return (
    // INYECCIÓN DE ANTIALIASED
    <ContextoAnimaciones.Provider value={{ animar }}>
    <ContextoDesplazamiento.Provider value={principalRef}>
    <div data-animaciones={animar ? 'si' : 'no'} className="flex h-screen bg-[#F8FAFC] font-sans antialiased text-slate-900 selection:bg-cyan-500/30 overflow-hidden relative">

      {/* === SISTEMA DE TOASTS FLOTANTES === */}
      <AvisosFlotantes
        getEstiloNotificacion={getEstiloNotificacion}
        idioma={idioma}
        obtenerTexto={obtenerTexto}
        removerToast={removerToast}
        toastsActivos={toastsActivos}
      />

      {/* === MODALES DE CONFIRMACIÓN (componente reutilizable) === */}
      <ModalConfirmacion
        abierto={confirmModal.isOpen}
        tono="informativo"
        titulo={idioma === 'es' ? 'Confirmar acción' : 'Confirm action'}
        subtitulo={idioma === 'es' ? 'Control de turno' : 'Shift control'}
        mensaje={confirmModal.mensaje}
        textoCancelar={idioma === 'es' ? 'Cancelar' : 'Cancel'}
        textoConfirmar={idioma === 'es' ? 'Confirmar' : 'Confirm'}
        onCancelar={cancelarCambioTurno}
        onConfirmar={ejecutarCambioTurno}
      />

      <ModalConfirmacion
        abierto={solicitudEliminacion !== null}
        tono="peligro"
        titulo={solicitudEliminacion?.tipo === 'especialidad'
          ? (idioma === 'es' ? 'Eliminar especialidad' : 'Delete specialty')
          : (idioma === 'es' ? 'Eliminar registro' : 'Delete record')}
        subtitulo={idioma === 'es' ? 'Acción irreversible' : 'Irreversible action'}
        mensaje={solicitudEliminacion?.tipo === 'especialidad'
          ? (idioma === 'es'
              ? `Se eliminará permanentemente la especialidad «${solicitudEliminacion?.nombre}». Esta acción no se puede deshacer.`
              : `The specialty “${solicitudEliminacion?.nombre}” will be permanently deleted. This cannot be undone.`)
          : (idioma === 'es'
              ? `Se eliminará permanentemente a «${solicitudEliminacion?.nombre}» del equipo. Esta acción no se puede deshacer.`
              : `“${solicitudEliminacion?.nombre}” will be permanently removed from the team. This cannot be undone.`)}
        textoCancelar={idioma === 'es' ? 'Cancelar' : 'Cancel'}
        textoConfirmar={eliminando
          ? (idioma === 'es' ? 'Eliminando...' : 'Deleting...')
          : (idioma === 'es' ? 'Eliminar' : 'Delete')}
        cargando={eliminando}
        onCancelar={cancelarEliminacion}
        onConfirmar={confirmarEliminacion}
      />

      {/* === MODAL DE APROVISIONAMIENTO === */}
      <ModalAprovisionamiento
        borradorRestaurado={borradorRestaurado}
        cerrarModal={cerrarModal}
        conexionRestaurada={conexionRestaurada}
        especialidadBloqueada={especialidadBloqueada}
        especialidadesBD={especialidadesBD}
        sedes={sedesDeLaEmpresa(ubicacionesQR)}
        formData={formData}
        guardando={guardando}
        handleGuardarEspecialidad={handleGuardarEspecialidad}
        handleGuardarUsuario={handleGuardarUsuario}
        handleInputChange={handleInputChange}
        hayCambios={hayCambios}
        idioma={idioma}
        isModalOpen={isModalOpen}
        isOffline={isOffline}
        modalEditId={modalEditId}
        modalMode={modalMode}
        alIrALaPagina={seccionActiva === 'equipo' ? undefined : () => { cerrarModal(); irASeccion('equipo'); }}
      />

      {/* === ACCIÓN RÁPIDA: detalle del ticket encima de la pantalla actual === */}
      {ticketVentana && (
        <BandejaTickets
          ventana
          key={`ventana-${ticketVentana}`}
          ticketInicial={ticketVentana}
          alCerrarVentana={() => setTicketVentana(null)}
          alAbrirEnBandeja={() => irALaListaConTicket(ticketVentana)}
          idioma={idioma}
          isOffline={isOffline}
          tickets={tickets}
          cargando={cargandoTickets}
          especialidades={especialidadesBD}
          personal={personal}
          ubicaciones={ubicacionesQR}
          rol={perfil?.rol ?? ''}
          uidOperador={usuario?.uid ?? ''}
          nombreOperador={nombreOperador}
          idCuenta={idCuenta}
          onNotificar={(alerta) => lanzarToast(alerta, 'info_local')}
        />
      )}

      {suspensionVentana && tickets.some((x) => x.id === suspensionVentana) && (
        <VentanaSuspension
          ticket={tickets.find((x) => x.id === suspensionVentana)}
          idioma={idioma}
          ubicaciones={ubicacionesQR}
          personal={personal}
          alCerrar={() => setSuspensionVentana(null)}
          alIrALaBandeja={() => irALaListaConTicket(suspensionVentana)}
        />
      )}

      {/* === SIDEBAR === */}
      <BarraLateral
        idioma={idioma}
        irASeccion={irASeccion}
        rol={rolSesion}
        seccionActiva={seccionActiva}
        serviciosEnCampo={serviciosEnCampoActivo}
        setSidebarOpen={setSidebarOpen}
        sidebarOpen={sidebarOpen}
        tareasPendientes={tareasPendientes}
        ticketsSinAsignar={ticketsSinAsignar}
      />

      {/* === ÁREA DE CONTENIDO PRINCIPAL === */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        <EncabezadoPanel
          abrirHistorialCompleto={abrirHistorialCompleto}
          busqueda={busqueda}
          clickEnNotificacion={clickEnNotificacion}
          animaciones={animaciones}
          cambiarAnimaciones={cambiarAnimaciones}
          dropdownRef={dropdownRef}
          estadoTurno={estadoTurno}
          turnoDesde={turnoDesde}
          isOffline={isOffline}
          rol={perfil?.rol}
          getEstiloNotificacion={getEstiloNotificacion}
          idioma={idioma}
          inicialesOperador={inicialesOperador}
          irAMiPerfil={irAMiPerfil}
          lanzarToast={lanzarToast}
          marcarTodasComoLeidas={marcarTodasComoLeidas}
          nombreEmpresa={nombreEmpresa}
          seccionInicio={seccionInicial(rolSesion)}
          alIrAInicio={() => irASeccion(seccionInicial(rolSesion))}
          nombreOperador={nombreOperador}
          notificaciones={notificacionesCampana}
          notificacionesNoLeidas={notificacionesNoLeidas}
          clickEnGrupo={clickEnGrupo}
          toggleLeidoGrupo={toggleLeidoGrupo}
          alVerGrupo={(destino) => { setShowNotificaciones(false); irABandeja({ filtro: 'todos', estado: destino.estado }); }}
          obtenerTexto={obtenerTexto}
          obtenerTiempoRelativo={obtenerTiempoRelativo}
          posponerNotificacion={posponerNotificacion}
          profileRef={profileRef}
          seccionActiva={seccionActiva}
          setBusqueda={setBusqueda}
          setCategoriasSeleccionadas={setCategoriasSeleccionadas}
          setFiltroEstado={setFiltroEstado}
          setIdioma={setIdioma}
          setShowNotificaciones={setShowNotificaciones}
          setShowProfileMenu={setShowProfileMenu}
          setSidebarOpen={setSidebarOpen}
          showNotificaciones={showNotificaciones}
          showProfileMenu={showProfileMenu}
          solicitarCambioTurno={solicitarCambioTurno}
          toggleExpandir={toggleExpandir}
          toggleLeido={toggleLeido}
          usuario={usuario}
          movimientoReducido={movimientoReducido}
        />

        {isOffline && <div className="bg-orange-500 text-white px-6 py-2.5 flex items-center justify-center gap-2.5 text-sm font-medium shadow-sm z-20 shrink-0 animate-in slide-in-from-top-2"><WifiOff className="h-4.5 w-4.5 shrink-0" /> <span>{esRolGerencial(perfil?.rol)
          ? (idioma === 'es' ? 'Modo lectura: se perdió la conexión. Los cambios se desactivan hasta que vuelva la red.' : 'Read-only mode: connection lost. Changes are disabled until the network is back.')
          : (idioma === 'es' ? 'Sin conexión: solo puedes cerrar tus tareas en curso. Se enviarán al volver la red.' : 'Offline: you can only close your tasks in progress. They will be sent when the network is back.')}</span></div>}
        {conexionRestaurada && !isOffline && <div className="bg-emerald-500 text-white px-6 py-2.5 flex items-center justify-center gap-2.5 text-sm font-medium shadow-sm z-20 shrink-0 animate-in fade-in slide-in-from-top-2"><Wifi className="h-4.5 w-4.5 shrink-0" /> <span>{idioma === 'es' ? 'Conexión restaurada. La sincronización está activa.' : 'Connection restored. Synchronization is active.'}</span></div>}

        <main ref={principalRef} className="flex-1 overflow-y-auto">
          <div className={`mx-auto flex min-h-full max-w-6xl flex-col space-y-8 px-6 pb-6 lg:px-10 lg:pb-10 transition-opacity duration-300 ${isOffline ? 'opacity-80 grayscale-[0.2]' : ''}`}>
            
            <CambioSuave clave={isSearching ? 'busqueda' : seccionActiva} className="flex flex-1 flex-col">
            {faseRol !== 'listo' ? (
              <ConEsqueleto fase={faseRol} idioma={idioma} esqueleto={<EsqueletoGenerico />} />
            ) : isSearching ? (
              <VistaBusqueda
                abrirModal={abrirModal}
                administradoresFiltrados={administradoresFiltrados}
                busqueda={busqueda}
                categoriasSeleccionadas={categoriasSeleccionadas}
                empleadosFiltrados={empleadosFiltrados}
                especialidadesFiltradas={especialidadesFiltradas}
                handleEliminarEspecialidad={handleEliminarEspecialidad}
                setCategoriasSeleccionadas={setCategoriasSeleccionadas}
                tecnicosData={tecnicosData}
                filtroEstado={filtroEstado}
                handleEliminarPersonal={handleEliminarPersonal}
                idioma={idioma}
                isOffline={isOffline}
                mostrarCategoria={mostrarCategoria}
                setFiltroEstado={setFiltroEstado}
                puedeGestionarAdmins={puedeGestionarAdmins}
                tecnicosFiltrados={tecnicosFiltrados}
                totalResultados={totalResultados}
                traducirDepto={traducirDepto}
                traducirEspecialidad={traducirEspecialidad}
              />
            ) : seccionActiva === 'mistareas' ? (
              <SeccionMisTareas
                idioma={idioma}
                isOffline={isOffline}
                cargando={cargandoDatos}
                tickets={tickets}
                ubicaciones={ubicacionesQR}
                especialidades={especialidadesBD}
                personal={personal}
                uid={usuario?.uid ?? ''}
                cierresPendientes={cierresPendientes.length}
                toleranciaMin={Number(configuracion.toleranciaPuntualidadMin)}
                onNotificar={(alerta) => lanzarToast(alerta, 'info_local')}
              />
            ) : seccionActiva === 'tickets' ? (
              <BandejaTickets
                key={`${ticketAAbrir ?? 'lista'}-${contadorVista}`}
                ticketInicial={ticketAAbrir}
                vistaInicial={vistaBandeja}
                idioma={idioma}
                isOffline={isOffline}
                tickets={tickets}
                cargando={cargandoDatos}
                especialidades={especialidadesBD}
                personal={personal}
                ubicaciones={ubicacionesQR}
                rol={perfil?.rol ?? ''}
                uidOperador={usuario?.uid ?? ''}
                nombreOperador={nombreOperador}
                idCuenta={idCuenta}
                onNotificar={(alerta) => lanzarToast(alerta, 'info_local')}
                sinAsignarMin={umbralesDeSalud(configuracion).sinAsignarMin}
                toleranciaMin={Number(configuracion.toleranciaPuntualidadMin)}
              />
            ) : seccionActiva === 'agenda' ? (
              <SeccionAgenda
                idioma={idioma}
                cargando={cargandoDatos}
                tickets={tickets}
                personal={personal}
                especialidades={especialidadesBD}
                toleranciaMin={Number(configuracion.toleranciaPuntualidadMin)}
                irASeccion={irASeccion}
                irABandeja={irABandeja}
                alAbrirTicket={accionesRapidas.abrirTicket}
              />
            ) : seccionActiva === 'nuevo' ? (
              <SeccionNuevoReporte
                idioma={idioma}
                isOffline={isOffline}
                idCuenta={idCuenta}
                uid={usuario?.uid}
                nombreOperador={nombreOperador}
                ubicaciones={ubicacionesQR}
                tickets={tickets}
                especialidades={especialidadesBD}
                tecnicos={tecnicosData}
                esAdmin={esRolGerencial(perfil?.rol)}
                serviciosEnCampo={configuracion.serviciosEnCampo}
                irASeccion={irASeccion}
                onNotificar={(alerta) => lanzarToast(alerta, 'info_local')}
              />
            ) : seccionActiva === 'inicio' ? (
              <SeccionInicio
                idioma={idioma}
                nombre={nombreOperador}
                tickets={tickets}
                cargando={cargandoDatos}
                especialidades={especialidadesBD}
                personal={personal}
                ubicaciones={ubicacionesQR}
                umbralesSalud={umbralesDeSalud(configuracion)}
                jornadaCuentas={jornadaCuentas}
                irASeccion={irASeccion}
                irAActividad={irAActividad}
                irAlTicket={irAlTicket}
                irABandeja={irABandeja}
                irAEstadisticas={irAEstadisticas}
                accionesRapidas={accionesRapidas}
                dia={diaInicio}
                alCambiarDia={setDiaInicio}
              />
            ) : seccionActiva === 'atencion' ? (
              <SeccionAtencion
                idioma={idioma}
                cargando={cargandoDatos}
                tickets={tickets}
                especialidades={especialidadesBD}
                personal={personal}
                ubicaciones={ubicacionesQR}
                jornadaCuentas={jornadaCuentas}
                umbralesSalud={umbralesDeSalud(configuracion)}
                irASeccion={irASeccion}
                irAActividad={irAActividad}
                irAlTicket={irAlTicket}
                irABandeja={irABandeja}
                accionesRapidas={accionesRapidas}
              />
            ) : seccionActiva === 'actividad' ? (
              <SeccionActividad
                idioma={idioma}
                cargando={cargandoDatos}
                idCuenta={idCuenta}
                tickets={tickets}
                personal={personal}
                ubicaciones={ubicacionesQR}
                ultimaVisita={ultimaVisita}
                periodoInicial={periodoActividad}
                irASeccion={irASeccion}
                irAlTicket={accionesRapidas.abrirTicket}
              />
            ) : seccionActiva === 'estadisticas' ? (
              <SeccionEstadisticas
                key={destinoEstadisticas.contador}
                idioma={idioma}
                cargando={cargandoDatos}
                tickets={tickets}
                especialidades={especialidadesBD}
                personal={personal}
                ubicaciones={ubicacionesQR}
                pestanaInicial={destinoEstadisticas.pestana}
                idTecnicoInicial={destinoEstadisticas.idTecnico}
                resaltarInicial={destinoEstadisticas.resaltar}
                periodoInicial={destinoEstadisticas.periodo}
                toleranciaMin={Number(configuracion.toleranciaPuntualidadMin)}
                irAlTicket={accionesRapidas.abrirTicket}
                irABandeja={irABandeja}
              />
            ) : seccionActiva === 'exportacion' ? (
              <SeccionExportacion
                idioma={idioma}
                cargando={cargandoDatos}
                rol={perfil?.rol ?? ''}
                isOffline={isOffline}
                tickets={tickets}
                ubicaciones={ubicacionesQR}
                personal={personal}
                especialidades={especialidadesBD}
                nombreEmpresa={nombreEmpresa}
                toleranciaMin={Number(configuracion.toleranciaPuntualidadMin)}
              />
            ) : seccionActiva === 'qrs' ? (
              <GeneradorQR
                idioma={idioma}
                isOffline={isOffline}
                nombreEmpresa={nombreEmpresa}
                idCuenta={idCuenta}
                especialidades={especialidadesBD}
                identidad={identidadEtiqueta}
                onNotificar={(alerta) => lanzarToast(alerta, 'info_local')}
              />
            ) : seccionActiva === 'configuracion' ? (
              <SeccionConfiguracion
                idioma={idioma}
                setIdioma={setIdioma}
                isOffline={isOffline}
                cuenta={cuenta}
                perfil={perfil}
                usuario={usuario}
                idCuenta={idCuenta}
                especialidades={especialidadesBD}
                tecnicos={tecnicosData}
                serviciosAbiertos={serviciosAbiertos}
                irASeccion={irASeccion}
                onNotificar={(alerta) => lanzarToast(alerta, 'info_local')}
              />
            ) : seccionActiva === 'notificaciones' ? (
              <VistaNotificaciones
                formatearFecha={formatearFecha}
                getEstiloNotificacion={getEstiloNotificacion}
                idioma={idioma}
                alVolver={() => irASeccion(seccionInicial(rolSesion))}
                notificaciones={notificacionesRegistro}
                obtenerTexto={obtenerTexto}
                toggleLeido={toggleLeido}
              />
            ) : (
              // === MODO PESTAÑAS NORMAL ===
              <SeccionEquipo
                abrirModal={abrirModal}
                administradoresData={administradoresData}
                empleadosData={empleadosData}
                cargando={cargandoDatos}
                especialidadesBD={especialidadesBD}
                handleEliminarEspecialidad={handleEliminarEspecialidad}
                handleEliminarPersonal={handleEliminarPersonal}
                idioma={idioma}
                isOffline={isOffline}
                puedeGestionarAdmins={puedeGestionarAdmins}
                setTabActiva={setTabActiva}
                tabActiva={tabActiva}
                tecnicosData={tecnicosData}
                traducirDepto={traducirDepto}
                traducirEspecialidad={traducirEspecialidad}
              />
            )}
            </CambioSuave>

          </div>
        </main>
        <VolverArriba contenedor={principalRef} idioma={idioma} />
      </div>
    </div>
    </ContextoDesplazamiento.Provider>
    </ContextoAnimaciones.Provider>
  );
}
