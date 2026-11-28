import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, deleteField, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Ban, CheckCircle2, FileText, Inbox, List, MapPin, ShieldAlert, Truck, UserCheck, Users, X } from 'lucide-react';
import { db, COLECCIONES, cambiarImpactoTicket, conLimiteDeTiempo } from '../firebase';
import EncabezadoSeccion from './panel/EncabezadoSeccion';
import PestanasSeccion from './PestanasSeccion';
import Desplegable from './Desplegable';
import BarraFiltros, { BuscadorLista, FiltroLista } from './FiltrosLista';
import { CeldaId, CeldaLista, FilaLista, TablaLista } from './ListaTabla';
import { FilaDato, SeccionDetalle } from './DatosDetalle';
import TiraPlegable from './TiraPlegable';
import EvidenciaCierre from './EvidenciaCierre';
import CabeceraTicket from './CabeceraTicket';
import TarjetaSuspension from './TarjetaSuspension';
import BloqueSla from './BloqueSla';
import BloquePuntualidad from './BloquePuntualidad';
import CambioSuave from './panel/CambioSuave';
import { SeguimientoCompleto, SeguimientoResumen } from './SeguimientoTicket';
import ConEsqueleto, { EsqueletoTabla } from './panel/Esqueletos';
import { useEsqueleto } from '../hooks/useEsqueleto';
import { useAuditoriaTicket } from '../hooks/useAuditoriaTicket';
import { seguimientoDeTicket } from '../utils/seguimientoTicket';
import { codigoQR, codigoTicket, idCorto, referenciaPublicaTicket, textoBuscableTicket } from '../utils/idCorto';
import { ubicacionDeTicket } from '../utils/ubicacionTicket';
import { esServicioEnCampo, estaEnCamino } from '../utils/servicioCampo';
import { puntualidadDeVisita, tiempoDeViaje } from '../utils/puntualidad';
import { duracionCorta } from '../utils/formatoDuracion';
import { formatearDuracion } from '../utils/duracionTurno';
import { ESTILO_ESTADO, ESTILO_IMPACTO, aMilisegundos, formatearFecha } from '../utils/presentacionTicket';
import { ESTILO_SUSPENSION, TEXTOS_SUSPENSION, detieneElSla, suspensionDe } from '../utils/suspension';
import { IMPACTOS, tiempoDetenidoMs, vencimientoPorHoras } from '../utils/metricasTickets';
import { cubreEspecialidad, nombresDeEspecialidad } from '../utils/especialidadesTecnico';
import { CAUSA_NO_INDICADA, etiquetaCausa } from '../utils/cierreTarea';
import { ESTADOS_BANDEJA, FILTROS_BANDEJA as FILTROS, PREDICADOS_BANDEJA as PREDICADOS, coincideConEstado, coincideConTipo } from '../utils/bandejaTickets';
import BotonIcono from './panel/BotonIcono';
import { CLASE_TEXTO_TOCABLE } from './panel/estilosBoton';

const MIN_JUSTIFICACION = 10;
const MAX_JUSTIFICACION = 300;
const ROLES_GESTION = ['socio', 'administrador'];

const ICONOS_FILTRO = { abierta: Inbox, asignados: UserCheck, cerrados: CheckCircle2, todos: List };

const TEXTOS = {
  es: {
    titulo: 'Bandejas de tickets',
    subtitulo: 'Los tickets de tu operación, en tiempo real.',
    buscar: 'Buscar título, referencia...',
    filtros: { abierta: 'Bandeja abierta', asignados: 'Asignados', cerrados: 'Cerrados', todos: 'Todos' },
    vacioTitulo: 'No hay tickets en esta bandeja',
    vacioDetalle: 'Los tickets nuevos aparecerán aquí al instante.',
    cargando: 'Cargando tickets...',
    estados: { Abierto: 'Abierto', 'En Progreso': 'En progreso', Cerrado: 'Cerrado', Cancelado: 'Cancelado' },
    impactos: { Bajo: 'Bajo', Medio: 'Medio', Alto: 'Alto', 'Crítico': 'Crítico' },
    sinAsignar: 'Sin asignar',
    columnaReporte: 'Ticket',
    columnaEstado: 'Estado',
    columnaCreado: 'Recibido',
    justoAhora: 'Justo ahora',
    detalle: 'Detalle del ticket',
    reportadoPor: 'Reportado por',
    anonimo: 'Anónimo (QR público)',
    descripcion: 'Descripción',
    sinSeleccion: 'Sin asignar',
    elegirCategoriaPrimero: 'Elige primero la categoría',
    verOtras: 'Ver otras especialidades',
    avisoOtras: 'Estas personas no son de la especialidad del ticket. Para iniciar la tarea tendrán que firmar el descargo de responsabilidad SST.',
    sinTecnicosEspecialidad: 'No hay técnicos activos en esta especialidad. Puedes dejarlo sin asignar o ver otras especialidades.',
    asignar: 'Guardar asignación',
    guardando: 'Guardando...',
    cancelarReporte: 'Cancelar ticket',
    cancelarAyuda: 'Úselo para tickets falsos, duplicados o resueltos fuera del sistema. Libera la etiqueta QR para nuevos tickets.',
    justificacion: 'Justificación (obligatoria)',
    confirmarCancelar: 'Confirmar cancelación',
    volver: 'Volver',
    cerrar: 'Cerrar panel',
    cerrarVentana: 'Cerrar',
    soloLectura: 'Tu rol permite consultar la bandeja, no gestionarla.',
    sinRed: 'Sin conexión: la gestión de tickets requiere red.',
    canceladoMotivo: 'Motivo de cancelación',
    okAsignado: 'Asignación guardada', okAsignadoDetalle: 'El ticket fue actualizado.',
    motivoReasignacion: 'Motivo de la reasignación (obligatorio)',
    motivoReasignacionAyuda: 'Queda registrado en el historial y no se puede editar.',
    okCancelado: 'Ticket cancelado', okCanceladoDetalle: 'La etiqueta QR quedó liberada.', okCanceladoSinEtiqueta: 'El ticket quedó cancelado y registrado.',
    okImpacto: 'Impacto actualizado', okImpactoDetalle: 'El cambio quedó registrado en el historial del ticket.',
    sinEtiqueta: 'Sin etiqueta (ubicación indicada a mano)',
    errTitulo: 'No se pudo completar la acción',
    errPermisos: 'Tu cuenta no tiene permisos para esta acción o el ticket ya cambió de estado.',
    errTiempo: 'El servidor no confirmó el cambio a tiempo. Revisa tu conexión.',
    errGenerico: 'La operación no se pudo completar. Inténtalo de nuevo.',
    activo: 'Activo',
    sede: 'Sede',
    pisoZona: 'Piso · zona',
    etiquetaQr: { qr: 'Etiqueta QR escaneada', elegida: 'Etiqueta elegida al reportar', ninguna: 'Etiqueta' },
    origen: 'Origen',
    origenQr: 'Ticket público por código QR',
    origenManual: 'Ticket manual de un operador',
    filtroTipo: 'Tipo', todosTipos: 'Todos los tipos', tipoSedes: 'En tus sedes', tipoCampo: 'En campo', enCampo: 'En campo', enCamino: 'En camino', enCaminoDesde: 'En camino desde', tiempoViaje: 'Tiempo de viaje',
    direccion: 'Dirección', programado: 'Programado', sinProgramar: 'Sin hora programada',
    verUbicacion: 'Ver ubicación', verReporte: 'Ver detalles del ticket', verCierre: 'Ver cierre', causaFalla: 'Causa de la falla',
    suspensionAyudaBloqueo: 'El técnico no puede avanzar. Contáctalo o resuelve la causa; él reanuda la tarea.',
    sstFirmado: 'Descargo SST firmado: el técnico asumió el riesgo de intervenir fuera de su especialidad.',
    refPublica: 'Referencia pública',
    sinEspecialidad: 'Sin especialidad',
    filtroImpacto: 'Impacto', filtroEspecialidad: 'Especialidad', filtroTecnico: 'Técnico', filtroSede: 'Sede', filtroFecha: 'Fecha',
    todosImpactos: 'Todos los impactos', todasEspecialidades: 'Todas las especialidades', todosTecnicos: 'Todos los técnicos',
    todasSedes: 'Todas las sedes', cualquierFecha: 'Cualquier fecha', hoy: 'Hoy', sieteDias: 'Últimos 7 días', treintaDias: 'Últimos 30 días',
    filtroEstado: 'Estado', todosEstados: 'Todos los estados',
    estadosFiltro: { abiertos: 'Abiertos', activos: 'Abiertos y en progreso', enprogreso: 'En progreso', cerrados: 'Cerrados', cerradosHoy: 'Cerrados hoy', cancelados: 'Cancelados', abiertosAyer: 'Abiertos ayer', enprogresoAyer: 'En progreso ayer', cerradosAyer: 'Cerrados ayer', slaVencido: 'Plazo vencido', sinTecnico: 'Esperando técnico', bloqueados: 'Bloqueados', proximoSinTecnico: 'Servicio próximo sin técnico' },
    irABandeja: 'Ir a Bandejas de tickets',
    limpiar: 'Limpiar filtros',
    limpiarBusqueda: 'Limpiar búsqueda',
    resultados: (n, total) => `${n} de ${total} tickets`,
    sinResultadosFiltros: 'Ningún ticket coincide con los filtros aplicados.',
  },
  en: {
    titulo: 'Ticket inboxes',
    subtitulo: 'The tickets of your operation, in real time.',
    buscar: 'Search title, reference...',
    filtros: { abierta: 'Open inbox', asignados: 'Assigned', cerrados: 'Closed', todos: 'All' },
    vacioTitulo: 'There are no tickets in this inbox',
    vacioDetalle: 'New tickets will appear here instantly.',
    cargando: 'Loading tickets...',
    estados: { Abierto: 'Open', 'En Progreso': 'In progress', Cerrado: 'Closed', Cancelado: 'Cancelled' },
    impactos: { Bajo: 'Low', Medio: 'Medium', Alto: 'High', 'Crítico': 'Critical' },
    sinAsignar: 'Unassigned',
    columnaReporte: 'Ticket',
    columnaEstado: 'Status',
    columnaCreado: 'Received',
    justoAhora: 'Just now',
    detalle: 'Ticket details',
    reportadoPor: 'Reported by',
    anonimo: 'Anonymous (public QR)',
    descripcion: 'Description',
    sinSeleccion: 'Unassigned',
    elegirCategoriaPrimero: 'Choose the category first',
    verOtras: 'See other specialties',
    avisoOtras: 'These people are not from the ticket’s specialty. To start the task they will have to sign the SST liability waiver.',
    sinTecnicosEspecialidad: 'There are no active technicians in this specialty. You can leave it unassigned or see other specialties.',
    asignar: 'Save assignment',
    guardando: 'Saving...',
    cancelarReporte: 'Cancel ticket',
    cancelarAyuda: 'Use it for false, duplicate or externally resolved tickets. It releases the QR label for new tickets.',
    justificacion: 'Justification (required)',
    confirmarCancelar: 'Confirm cancellation',
    volver: 'Back',
    cerrar: 'Close panel',
    cerrarVentana: 'Close',
    soloLectura: 'Your role can view the inbox but not manage it.',
    sinRed: 'Offline: ticket management requires a connection.',
    canceladoMotivo: 'Cancellation reason',
    okAsignado: 'Assignment saved', okAsignadoDetalle: 'The ticket was updated.',
    motivoReasignacion: 'Reason for the reassignment (required)',
    motivoReasignacionAyuda: 'It is recorded in the history and cannot be edited.',
    okCancelado: 'Ticket cancelled', okCanceladoDetalle: 'The QR label has been released.', okCanceladoSinEtiqueta: 'The ticket was cancelled and recorded.',
    okImpacto: 'Impact updated', okImpactoDetalle: 'The change was recorded in the ticket history.',
    sinEtiqueta: 'No label (location entered by hand)',
    errTitulo: 'The action could not be completed',
    errPermisos: 'Your account lacks permission for this action or the ticket already changed state.',
    errTiempo: 'The server did not confirm the change in time. Check your connection.',
    errGenerico: 'The operation could not be completed. Try again.',
    activo: 'Asset',
    sede: 'Site',
    pisoZona: 'Floor · zone',
    etiquetaQr: { qr: 'Scanned QR label', elegida: 'Label chosen when reporting', ninguna: 'Label' },
    origen: 'Source',
    origenQr: 'Public ticket via QR code',
    origenManual: 'Manual ticket by an operator',
    filtroTipo: 'Type', todosTipos: 'All types', tipoSedes: 'At your sites', tipoCampo: 'In the field', enCampo: 'In the field', enCamino: 'On the way', enCaminoDesde: 'On the way since', tiempoViaje: 'Travel time',
    direccion: 'Address', programado: 'Scheduled', sinProgramar: 'No scheduled time',
    verUbicacion: 'View location', verReporte: 'View ticket details', verCierre: 'View closing', causaFalla: 'Cause of the failure',
    suspensionAyudaBloqueo: 'The technician cannot move forward. Contact them or resolve the cause; they resume the task.',
    sstFirmado: 'OHS waiver signed: the technician accepted the risk of working outside their specialty.',
    refPublica: 'Public reference',
    sinEspecialidad: 'No specialty',
    filtroImpacto: 'Impact', filtroEspecialidad: 'Specialty', filtroTecnico: 'Technician', filtroSede: 'Site', filtroFecha: 'Date',
    todosImpactos: 'All impacts', todasEspecialidades: 'All specialties', todosTecnicos: 'All technicians',
    todasSedes: 'All sites', cualquierFecha: 'Any date', hoy: 'Today', sieteDias: 'Last 7 days', treintaDias: 'Last 30 days',
    filtroEstado: 'Status', todosEstados: 'All statuses',
    estadosFiltro: { abiertos: 'Open', activos: 'Open and in progress', enprogreso: 'In progress', cerrados: 'Closed', cerradosHoy: 'Closed today', cancelados: 'Cancelled', abiertosAyer: 'Open yesterday', enprogresoAyer: 'In progress yesterday', cerradosAyer: 'Closed yesterday', slaVencido: 'Past deadline', sinTecnico: 'Waiting for a technician', bloqueados: 'Blocked', proximoSinTecnico: 'Upcoming service without a technician' },
    irABandeja: 'Go to Ticket inboxes',
    limpiar: 'Clear filters',
    limpiarBusqueda: 'Clear search',
    resultados: (n, total) => `${n} of ${total} tickets`,
    sinResultadosFiltros: 'No ticket matches the applied filters.',
  },
};

const FILTROS_INICIALES = { estado: '', impacto: '', especialidad: '', tecnico: '', sede: '', fecha: '', tipo: '' };
const SIN_VALOR = '__ninguno__';
const marcaActual = () => Date.now();
const MS_DIA = 86400000;

// Código visible: número consecutivo de la empresa. La referencia corta del ID real (la que
// recibe quien reporta por QR) sigue siendo buscable.
const referenciaCorta = (ticket) => codigoTicket(ticket);
const referenciaPublica = (ticket) => referenciaPublicaTicket(ticket);

const normalizar = (texto) =>
  String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Etiqueta con su nombre: «Estado: Abierto», «Impacto: Medio». */
export default function BandejaTickets({
  idioma = 'es', isOffline = false, tickets = [], cargando = false, ticketInicial = null, vistaInicial = null,
  ventana = false, alCerrarVentana, alAbrirEnBandeja,
  especialidades = [], personal = [], ubicaciones = [], rol = '', uidOperador = '', nombreOperador = '', idCuenta = '', onNotificar, sinAsignarMin = 0, toleranciaMin = 15,
}) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const puedeGestionar = ROLES_GESTION.includes(rol);

  // Entrada directa desde Inicio: la Bandeja nace en la pestaña del ticket y con su detalle abierto.
  // (El Panel la remonta con `key` cada vez que cambia el ticket pedido.)
  const [ticketDeEntrada] = useState(() => tickets.find((x) => x.id === ticketInicial) ?? null);
  // Entrada desde las cifras de Inicio: `vistaInicial` = { filtro, estado } deja la lista ya filtrada como la persona la pidió.
  const [filtro, setFiltro] = useState(() => (ticketDeEntrada ? (['abierta', 'asignados', 'cerrados'].find((clave) => PREDICADOS[clave](ticketDeEntrada)) ?? 'todos') : (FILTROS.includes(vistaInicial?.filtro) ? vistaInicial.filtro : 'abierta')));
  const [busqueda, setBusqueda] = useState('');
  const [seleccionadoId, setSeleccionadoId] = useState(ticketDeEntrada?.id ?? null);
  const [categoria, setCategoria] = useState(ticketDeEntrada?.ID_Categoria_Falla || '');
  const [tecnico, setTecnico] = useState(ticketDeEntrada?.ID_Tecnico || '');
  // «Ver otras especialidades»: el selector de técnico muestra también a quien no es de la especialidad elegida.
  const [verOtras, setVerOtras] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [verSeguimiento, setVerSeguimiento] = useState(false);
  const [justificacion, setJustificacion] = useState('');
  const [motivoReasignacion, setMotivoReasignacion] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [filtrosExtra, setFiltrosExtra] = useState(() => ({ ...FILTROS_INICIALES, estado: vistaInicial?.estado ?? '' }));
  // Fila que llegó resaltada desde una acción rápida de Inicio: se apaga a los pocos segundos o al tocar cualquier cosa.
  const [resaltadoId, setResaltadoId] = useState(vistaInicial?.resaltar ?? null);
  useEffect(() => {
    if (!resaltadoId) return undefined;
    document.getElementById(`fila-ticket-${resaltadoId}`)?.scrollIntoView({ block: 'center', behavior: 'auto' });
    const apagar = () => setResaltadoId(null);
    const temporizador = setTimeout(apagar, 5000);
    document.addEventListener('pointerdown', apagar);
    return () => { clearTimeout(temporizador); document.removeEventListener('pointerdown', apagar); };
  }, [resaltadoId]);
  const [ahora, setAhora] = useState(() => Date.now());
  const fase = useEsqueleto(cargando); // esqueleto de carga (RD-066)
  const cambiarFiltro = (clave) => (valor) => setFiltrosExtra((previo) => ({ ...previo, [clave]: valor }));
  const hayFiltrosExtra = Object.values(filtrosExtra).some(Boolean);
  // El filtro «Tipo» aparece cuando la empresa ya tiene algún servicio en campo (con solo trabajo en sedes no aporta nada).
  const hayServicios = tickets.some(esServicioEnCampo);

  const seleccionado = tickets.find((ticket) => ticket.id === seleccionadoId) ?? null;
  // Seguimiento unificado: marcas del ticket + bitácora de auditoría (solo administradores). Sin bitácora se arma solo con las marcas.
  const { auditoria } = useAuditoriaTicket({ idCuenta, idTicket: seleccionadoId, activo: puedeGestionar && Boolean(seleccionadoId) });
  const seguimiento = useMemo(() => seguimientoDeTicket({ ticket: seleccionado, auditoria, personal }), [seleccionado, auditoria, personal]);
  const asignacionCambiada = Boolean(seleccionado)
    && (categoria !== (seleccionado.ID_Categoria_Falla || '') || tecnico !== (seleccionado.ID_Tecnico || ''));

  // Cambiar o quitar un técnico ya asignado es una reasignación: exige motivo y queda auditada.
  const tecnicoCambiado = Boolean(seleccionado) && tecnico !== (seleccionado.ID_Tecnico || '');
  const esReasignacion = tecnicoCambiado && Boolean(seleccionado.ID_Tecnico);
  const motivoLimpio = motivoReasignacion.trim();
  const reasignacionIncompleta = esReasignacion && motivoLimpio.length < MIN_JUSTIFICACION;

  const termino = normalizar(busqueda);
  const ubicacionDe = (ticket) => ubicacionDeTicket(ticket, ubicaciones);
  const coincideFiltros = (ticket) => {
    const { estado, impacto, especialidad, tecnico: tecnicoFiltro, sede, fecha, tipo } = filtrosExtra;
    if (!coincideConTipo(ticket, tipo)) return false;
    if (estado && !coincideConEstado(ticket, estado, ahora, { especialidades, sinAsignarMin, toleranciaMin })) return false;
    if (impacto && ticket.Impacto !== impacto) return false;
    if (especialidad && (especialidad === SIN_VALOR ? Boolean(ticket.ID_Categoria_Falla) : ticket.ID_Categoria_Falla !== especialidad)) return false;
    if (tecnicoFiltro && (tecnicoFiltro === SIN_VALOR ? Boolean(ticket.ID_Tecnico) : ticket.ID_Tecnico !== tecnicoFiltro)) return false;
    if (sede && ubicacionDe(ticket)?.Sede !== sede) return false;
    if (fecha) {
      const creado = aMilisegundos(ticket.Creado_En) ?? ahora;
      const limite = fecha === 'hoy' ? new Date(ahora).setHours(0, 0, 0, 0) : ahora - (fecha === '7' ? 7 : 30) * MS_DIA;
      if (creado < limite) return false;
    }
    return true;
  };
  const visibles = tickets
    .filter(PREDICADOS[filtro])
    .filter(coincideFiltros)
    .filter((ticket) => !termino
      || normalizar(ticket.Titulo_Autogenerado).includes(termino)
      || normalizar(ticket.Descripcion).includes(termino)
      || normalizar(textoBuscableTicket(ticket)).includes(termino)
      || normalizar(ubicacionDe(ticket)?.Equipo).includes(termino)
      || normalizar(ticket.Cliente).includes(termino)
      || normalizar(ticket.Direccion).includes(termino)
      || normalizar(ticket.Tecnico_Nombre).includes(termino));

  const especialidadesActivas = especialidades.filter((esp) => (esp.estado || 'Activa') === 'Activa');
  const tecnicosActivos = personal.filter((p) => p.rol === 'tecnico' && p.estado === 'Activo');
  const especialidadElegida = especialidadesActivas.find((esp) => esp.id === categoria);
  // Asignación en cascada: la categoría define la especialidad y el técnico se elige entre quienes la trabajan (RN-201).
  // Quien no es de esa especialidad solo aparece con «Ver otras especialidades» y firmará el descargo SST al iniciar (RN-302).
  const porNombre = (a, b) => String(a.nombre).localeCompare(String(b.nombre));
  const tecnicosDeLaEspecialidad = tecnicosActivos.filter((p) => cubreEspecialidad(p, especialidadElegida)).sort(porNombre);
  const tecnicosDeOtras = tecnicosActivos.filter((p) => !cubreEspecialidad(p, especialidadElegida)).sort(porNombre);
  const tecnicoElegido = tecnicosActivos.find((p) => p.id === tecnico) ?? null;
  const mostrarOtras = Boolean(especialidadElegida) && (verOtras || (Boolean(tecnicoElegido) && !cubreEspecialidad(tecnicoElegido, especialidadElegida)));
  const opcionesTecnico = !especialidadElegida
    ? [{ valor: tecnico, etiqueta: tecnicoElegido?.nombre ?? t.elegirCategoriaPrimero }]
    : [
      { valor: '', etiqueta: t.sinSeleccion },
      ...tecnicosDeLaEspecialidad.map((p) => ({ valor: p.id, etiqueta: p.nombre })),
      ...(mostrarOtras
        ? tecnicosDeOtras.map((p) => ({ valor: p.id, etiqueta: `${p.nombre} · ${nombresDeEspecialidad(p, especialidades)}` }))
        : [{ valor: 'otras-especialidades', etiqueta: t.verOtras, icono: Users, alElegir: () => setVerOtras(true) }]),
    ];
  // Cambiar la categoría suelta al técnico si no es de la nueva especialidad (si lo es, se conserva).
  const cambiarCategoria = (valor) => {
    setCategoria(valor);
    setVerOtras(false);
    const nueva = especialidadesActivas.find((esp) => esp.id === valor);
    if (!nueva || (tecnicoElegido && !cubreEspecialidad(tecnicoElegido, nueva))) setTecnico('');
  };

  const sedesDisponibles = useMemo(
    () => [...new Set([...ubicaciones.map((u) => u.Sede), ...tickets.map((x) => x.Ubicacion_Manual?.Sede)].filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, idioma)),
    [ubicaciones, tickets, idioma],
  );
  const tecnicosConTickets = useMemo(
    () => [...new Map(tickets.filter((x) => x.ID_Tecnico).map((x) => [x.ID_Tecnico, x.Tecnico_Nombre || x.ID_Tecnico])).entries()]
      .sort((a, b) => String(a[1]).localeCompare(String(b[1]), idioma)),
    [tickets, idioma],
  );

  // Reloj real solo con el detalle abierto: alimenta el plazo SLA y el tiempo transcurrido.
  const hayDetalle = Boolean(seleccionadoId);
  useEffect(() => {
    if (!hayDetalle) return undefined;
    const intervalo = setInterval(() => setAhora(Date.now()), 30000);
    return () => clearInterval(intervalo);
  }, [hayDetalle]);

  const abrirTicket = (ticket) => {
    setAhora(marcaActual());
    setSeleccionadoId(ticket.id);
    setCategoria(ticket.ID_Categoria_Falla || '');
    setTecnico(ticket.ID_Tecnico || '');
    setVerOtras(false);
    setCancelando(false);
    setVerSeguimiento(false);
    setJustificacion('');
    setMotivoReasignacion('');
  };

  // En modo ventana (acción rápida desde Inicio) cerrar el detalle devuelve a la pantalla de origen.
  const cerrarDetalle = useCallback(() => {
    setSeleccionadoId(null);
    setCancelando(false);
    setVerSeguimiento(false);
    if (ventana) alCerrarVentana?.();
  }, [ventana, alCerrarVentana]);

  const cerrarPanel = () => {
    if (guardando) return;
    cerrarDetalle();
  };

  useEffect(() => {
    if (!hayDetalle) return undefined;
    const alPulsarTecla = (evento) => {
      if (evento.key !== 'Escape' || guardando) return;
      // En la vista completa del seguimiento, Esc primero vuelve al detalle.
      if (verSeguimiento) setVerSeguimiento(false);
      else cerrarDetalle();
    };
    document.addEventListener('keydown', alPulsarTecla);
    return () => document.removeEventListener('keydown', alPulsarTecla);
  }, [hayDetalle, guardando, cerrarDetalle, verSeguimiento]);

  const notificar = (tipo, titulo, mensaje) =>
    onNotificar?.({
      tipo,
      titulo: { es: TEXTOS.es[titulo], en: TEXTOS.en[titulo] },
      mensaje: { es: TEXTOS.es[mensaje], en: TEXTOS.en[mensaje] },
      tiempo: { es: TEXTOS.es.justoAhora, en: TEXTOS.en.justoAhora },
    });

  const notificarError = (error) => {
    let clave = 'errGenerico';
    if (error?.code === 'permission-denied') clave = 'errPermisos';
    else if (error?.code === 'tiempo-agotado') clave = 'errTiempo';
    notificar('alerta', 'errTitulo', clave);
  };

  const puedeActuar = puedeGestionar && !isOffline && !guardando
    && seleccionado && seleccionado.Estado === 'Abierto';

  const guardarAsignacion = async () => {
    if (!puedeActuar || !asignacionCambiada || (!categoria && !tecnico) || reasignacionIncompleta) return;
    const especialidad = especialidadesActivas.find((esp) => esp.id === categoria);
    const responsable = tecnicosActivos.find((p) => p.id === tecnico);

    setGuardando(true);
    try {
      // El cambio del ticket y su registro en la bitácora son una sola operación atómica.
      const lote = writeBatch(db);
      const refTicket = doc(db, COLECCIONES.TICKETS, seleccionado.id);
      const numeroReasignacion = (seleccionado.Num_Reasignaciones ?? 0) + 1;
      lote.update(refTicket, {
        ID_Categoria_Falla: especialidad?.id ?? null,
        Categoria_Nombre: especialidad?.nombre ?? null,
        ID_Tecnico: responsable?.id ?? null,
        Tecnico_Nombre: responsable?.nombre ?? null,
        Asignado_En: serverTimestamp(),
        Asignado_Por: uidOperador,
        // Toda asignación declara su origen; quitar un técnico deja el ticket en manos del
        // administrador (el motor automático no lo vuelve a asignar).
        ...(responsable || seleccionado.ID_Tecnico ? { Origen_Asignacion: 'MANUAL' } : {}),
        ...(esReasignacion ? { Num_Reasignaciones: numeroReasignacion } : {}),
        // «En camino» es de quien la marcó: al reasignar o quitar el técnico, la marca se borra (lo exigen también las reglas).
        ...(esReasignacion && seleccionado.En_Camino_En ? { En_Camino_En: deleteField() } : {}),
      });
      if (tecnicoCambiado) {
        const refAuditoria = esReasignacion
          ? doc(db, COLECCIONES.AUDITORIA_TICKETS, `${seleccionado.id}_${numeroReasignacion}`)
          : doc(collection(db, COLECCIONES.AUDITORIA_TICKETS));
        lote.set(refAuditoria, {
          idCuenta,
          ID_Ticket: seleccionado.id,
          Tipo: esReasignacion ? 'REASIGNACION' : 'ASIGNACION',
          Origen: 'MANUAL',
          Actor_UID: uidOperador,
          Actor_Nombre: String(nombreOperador).slice(0, 80),
          ...(seleccionado.ID_Tecnico ? { Tecnico_Anterior_ID: seleccionado.ID_Tecnico, Tecnico_Anterior_Nombre: seleccionado.Tecnico_Nombre ?? null } : {}),
          Tecnico_Nuevo_ID: responsable?.id ?? null,
          Tecnico_Nuevo_Nombre: responsable?.nombre ?? null,
          ...(esReasignacion ? { Motivo: motivoLimpio } : {}),
          Creado_En: serverTimestamp(),
        });
      }
      await conLimiteDeTiempo(lote.commit());
      setMotivoReasignacion('');
      notificar('sistema', 'okAsignado', 'okAsignadoDetalle');
    } catch (error) {
      console.error('[Fixent][Tickets] No se pudo guardar la asignación:', error);
      notificarError(error);
    } finally {
      setGuardando(false);
    }
  };

  // Prioridad: un clic. El cambio y su registro en la bitácora son un solo lote atómico (las reglas lo exigen).
  const puedeCambiarImpacto = puedeGestionar && !isOffline && !guardando && Boolean(seleccionado)
    && (seleccionado.Estado === 'Abierto' || seleccionado.Estado === 'En Progreso');

  const cambiarImpacto = async (nivel) => {
    if (!puedeCambiarImpacto || nivel === seleccionado.Impacto) return;
    setGuardando(true);
    try {
      await conLimiteDeTiempo(cambiarImpactoTicket({ ticket: seleccionado, impacto: nivel, uid: uidOperador, nombre: nombreOperador }));
      notificar('sistema', 'okImpacto', 'okImpactoDetalle');
    } catch (error) {
      console.error('[Fixent][Tickets] No se pudo cambiar el impacto:', error);
      notificarError(error);
    } finally {
      setGuardando(false);
    }
  };

  const justificacionLimpia = justificacion.trim();

  const cancelarReporte = async () => {
    if (!puedeActuar || justificacionLimpia.length < MIN_JUSTIFICACION) return;

    setGuardando(true);
    try {
      // Cancelar el ticket y liberar el cerrojo de la etiqueta (RN-101) es una operación atómica.
      const lote = writeBatch(db);
      lote.update(doc(db, COLECCIONES.TICKETS, seleccionado.id), {
        Estado: 'Cancelado',
        Justificacion_Cancelacion: justificacionLimpia,
        Cancelado_En: serverTimestamp(),
        Cancelado_Por: uidOperador,
      });
      // Un ticket sin etiqueta no tiene cerrojo que liberar.
      if (seleccionado.ID_QR) lote.delete(doc(db, COLECCIONES.TICKETS_ACTIVOS, seleccionado.ID_QR));
      lote.set(doc(collection(db, COLECCIONES.AUDITORIA_TICKETS)), {
        idCuenta,
        ID_Ticket: seleccionado.id,
        Tipo: 'CANCELACION',
        Actor_UID: uidOperador,
        Actor_Nombre: String(nombreOperador).slice(0, 80),
        Motivo: justificacionLimpia,
        Creado_En: serverTimestamp(),
      });
      await conLimiteDeTiempo(lote.commit());
      notificar('sistema', 'okCancelado', seleccionado.ID_QR ? 'okCanceladoDetalle' : 'okCanceladoSinEtiqueta');
      setCancelando(false);
    } catch (error) {
      console.error('[Fixent][Tickets] No se pudo cancelar el ticket:', error);
      notificarError(error);
    } finally {
      setGuardando(false);
    }
  };

  const claseSelect = 'w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500 disabled:opacity-60';
  const etiquetaCampo = 'block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2';

  return (
    <div className={ventana ? undefined : 'space-y-6'}>
      {!ventana && (<div className="space-y-6">
      <EncabezadoSeccion titulo={t.titulo} descripcion={t.subtitulo}>
        <PestanasSeccion
          ariaLabel={t.titulo}
          activa={filtro}
          onCambiar={setFiltro}
          pestanas={FILTROS.map((clave) => ({
            clave,
            etiqueta: t.filtros[clave],
            icono: ICONOS_FILTRO[clave],
            total: fase === 'listo' ? tickets.filter(PREDICADOS[clave]).length : undefined,
          }))}
        />
      </EncabezadoSeccion>

      <ConEsqueleto fase={fase} idioma={idioma} etiqueta={t.cargando} esqueleto={<EsqueletoTabla filas={7} conFiltros />} className="space-y-6">
        <BarraFiltros
          buscador={<BuscadorLista valor={busqueda} onChange={setBusqueda} placeholder={t.buscar} textoLimpiar={t.limpiarBusqueda} />}
          hayFiltros={hayFiltrosExtra}
          onLimpiar={() => setFiltrosExtra(FILTROS_INICIALES)}
          textoLimpiar={t.limpiar}
          resumen={t.resultados(visibles.length, tickets.filter(PREDICADOS[filtro]).length)}
        >
          <FiltroLista etiqueta={t.filtroEstado} valor={filtrosExtra.estado} onChange={cambiarFiltro('estado')}
            opciones={[{ valor: '', etiqueta: t.todosEstados }, ...ESTADOS_BANDEJA.filter((valor) => hayServicios || valor !== 'proximoSinTecnico').map((valor) => ({ valor, etiqueta: t.estadosFiltro[valor] }))]} />
          <FiltroLista etiqueta={t.filtroImpacto} valor={filtrosExtra.impacto} onChange={cambiarFiltro('impacto')}
            opciones={[{ valor: '', etiqueta: t.todosImpactos }, ...Object.keys(t.impactos).map((clave) => ({ valor: clave, etiqueta: t.impactos[clave] }))]} />
          <FiltroLista etiqueta={t.filtroEspecialidad} valor={filtrosExtra.especialidad} onChange={cambiarFiltro('especialidad')}
            opciones={[{ valor: '', etiqueta: t.todasEspecialidades }, { valor: SIN_VALOR, etiqueta: t.sinEspecialidad }, ...especialidades.map((esp) => ({ valor: esp.id, etiqueta: esp.nombre }))]} />
          <FiltroLista etiqueta={t.filtroTecnico} valor={filtrosExtra.tecnico} onChange={cambiarFiltro('tecnico')}
            opciones={[{ valor: '', etiqueta: t.todosTecnicos }, { valor: SIN_VALOR, etiqueta: t.sinAsignar }, ...tecnicosConTickets.map(([id, nombre]) => ({ valor: id, etiqueta: nombre }))]} />
          {hayServicios && (
            <FiltroLista etiqueta={t.filtroTipo} valor={filtrosExtra.tipo} onChange={cambiarFiltro('tipo')}
              opciones={[{ valor: '', etiqueta: t.todosTipos }, { valor: 'SEDES', etiqueta: t.tipoSedes }, { valor: 'CAMPO', etiqueta: t.tipoCampo }]} />
          )}
          {sedesDisponibles.length > 1 && (
            <FiltroLista etiqueta={t.filtroSede} valor={filtrosExtra.sede} onChange={cambiarFiltro('sede')}
              opciones={[{ valor: '', etiqueta: t.todasSedes }, ...sedesDisponibles.map((nombre) => ({ valor: nombre, etiqueta: nombre }))]} />
          )}
          <FiltroLista etiqueta={t.filtroFecha} valor={filtrosExtra.fecha} onChange={cambiarFiltro('fecha')}
            opciones={[{ valor: '', etiqueta: t.cualquierFecha }, { valor: 'hoy', etiqueta: t.hoy }, { valor: '7', etiqueta: t.sieteDias }, { valor: '30', etiqueta: t.treintaDias }]} />
        </BarraFiltros>

        {visibles.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-4 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
            <div className="h-16 w-16 rounded-full bg-slate-100 flex items-center justify-center mb-4"><Inbox className="h-8 w-8 text-slate-400" /></div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">{t.vacioTitulo}</h3>
            <p className="text-sm text-slate-500 max-w-md">{termino || hayFiltrosExtra ? t.sinResultadosFiltros : t.vacioDetalle}</p>
          </div>
        ) : (
          <TablaLista
            columnas={[
              { clave: 'id', etiqueta: 'ID', className: 'hidden w-28 sm:table-cell' },
              { clave: 'ticket', etiqueta: t.columnaReporte },
              { clave: 'impacto', etiqueta: t.filtroImpacto, className: 'hidden w-28 md:table-cell' },
              { clave: 'estado', etiqueta: t.columnaEstado, className: 'w-32' },
              { clave: 'tecnico', etiqueta: t.filtroTecnico, className: 'hidden w-44 lg:table-cell' },
              { clave: 'creado', etiqueta: t.columnaCreado, className: 'hidden w-36 xl:table-cell' },
            ]}
          >
            {visibles.map((ticket) => (
              <FilaLista key={ticket.id} id={`fila-ticket-${ticket.id}`} resaltada={ticket.id === resaltadoId} onClick={() => abrirTicket(ticket)}>
                <CeldaId codigo={referenciaCorta(ticket)} className="hidden sm:table-cell" />
                <CeldaLista>
                  <button type="button" className={`block max-w-full fx-texto text-left text-sm font-bold text-slate-900 ${CLASE_TEXTO_TOCABLE}`}>{ubicacionDe(ticket)?.Equipo ?? ticket.Titulo_Autogenerado}</button>
                  {esServicioEnCampo(ticket) ? (
                    <p className="fx-texto text-xs font-medium text-slate-500">
                      <span className="mr-1.5 inline-flex items-center gap-1 rounded-full border border-cyan-200 bg-cyan-50 px-2 py-0.5 align-middle text-[11px] font-bold text-cyan-700"><Truck className="h-3 w-3" aria-hidden="true" /> {t.enCampo}</span>
                      {ticket.Direccion}
                    </p>
                  ) : (
                    <p className="fx-texto text-xs font-medium text-slate-500">{ticket.Descripcion}</p>
                  )}
                </CeldaLista>
                <CeldaLista className="hidden md:table-cell">
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${ESTILO_IMPACTO[ticket.Impacto] ?? ESTILO_IMPACTO.Medio}`}>{t.impactos[ticket.Impacto] ?? ticket.Impacto}</span>
                </CeldaLista>
                <CeldaLista>
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${ESTILO_ESTADO[ticket.Estado] ?? ESTILO_ESTADO.Abierto}`}>{estaEnCamino(ticket) ? t.enCamino : (t.estados[ticket.Estado] ?? ticket.Estado)}</span>
                  {ticket.Estado === 'En Progreso' && ticket.Suspension_Tipo && (
                    <span className={`mt-1 block w-fit rounded-full border px-2.5 py-0.5 text-xs font-bold ${ESTILO_SUSPENSION[ticket.Suspension_Tipo]}`}>{(TEXTOS_SUSPENSION[idioma] ?? TEXTOS_SUSPENSION.es).tipos[ticket.Suspension_Tipo]}</span>
                  )}
                </CeldaLista>
                <CeldaLista className="hidden lg:table-cell"><span className="block fx-texto text-sm font-semibold text-slate-700">{ticket.Tecnico_Nombre ?? t.sinAsignar}</span></CeldaLista>
                <CeldaLista className="hidden xl:table-cell"><span className="whitespace-nowrap text-xs font-semibold text-slate-500">{formatearFecha(ticket.Creado_En, idioma, t.justoAhora)}</span></CeldaLista>
              </FilaLista>
            ))}
          </TablaLista>
        )}
      </ConEsqueleto>

      </div>)}

      {seleccionado && (() => {
        const ubicacion = ubicacionDe(seleccionado);
        // El nombre de la fila depende de cómo llegó el ticket: escaneando el QR, eligiendo una etiqueta registrada
        // (ticket manual) o sin etiqueta (la persona escribió la ubicación).
        const sinEtiqueta = ubicacion?.manual || !seleccionado.ID_QR;
        const claveEtiqueta = sinEtiqueta ? 'ninguna' : (seleccionado.Origen === 'MANUAL' ? 'elegida' : 'qr');
        const especialidadTicket = especialidades.find((esp) => esp.id === seleccionado.ID_Categoria_Falla) ?? null;
        const creadoMs = aMilisegundos(seleccionado.Creado_En);
        const abiertoActivo = seleccionado.Estado === 'Abierto' || seleccionado.Estado === 'En Progreso';
        const horasSla = Number(especialidadTicket?.sla_base);
        const venceMs = vencimientoPorHoras(seleccionado, horasSla, ahora);
        const suspension = seleccionado.Estado === 'En Progreso' ? suspensionDe(seleccionado) : null;
        const ts = TEXTOS_SUSPENSION[idioma] ?? TEXTOS_SUSPENSION.es;
        const editaAsignacion = puedeGestionar && seleccionado.Estado === 'Abierto';

        return (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-in fade-in duration-200"
            onMouseDown={(evento) => { if (evento.target === evento.currentTarget) cerrarPanel(); }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={t.detalle}
              className="flex max-h-[96vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl animate-in zoom-in-95 duration-150"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-slate-50/50 px-6 py-3">
                <h2 className="text-lg font-bold tracking-tight text-slate-900">{t.detalle}</h2>
                <BotonIcono etiqueta={t.cerrar} alineacion="derecha" onClick={cerrarPanel} className="text-slate-400 transition-colors hover:text-rose-500"><X className="h-5 w-5" aria-hidden="true" /></BotonIcono>
              </div>

              {/* El cuerpo no desplaza: cabe completo en pantallas habituales (el scroll queda solo como respaldo para pantallas diminutas).
                  Pasar del detalle al seguimiento completo, y volver, entra con el mismo desvanecimiento corto de toda la app. */}
              <CambioSuave clave={verSeguimiento ? 'seguimiento' : 'detalle'} className="flex min-h-0 flex-1 flex-col">
                {verSeguimiento ? (
                  <SeguimientoCompleto key={seleccionado.id} eventos={seguimiento} idioma={idioma} limitado={puedeGestionar && !auditoria} alVolver={() => setVerSeguimiento(false)} />
                ) : (
                  <div className="custom-scrollbar grid grid-cols-1 gap-x-8 gap-y-5 overflow-y-auto p-6 md:grid-cols-5">
                    <div className="space-y-4 md:col-span-3">
                      <CabeceraTicket
                        idioma={idioma}
                        codigo={referenciaCorta(seleccionado)}
                        titulo={ubicacion?.Equipo ?? seleccionado.Titulo_Autogenerado}
                        estadoTexto={suspension ? ts.tipos[suspension.tipo] : (estaEnCamino(seleccionado) ? t.enCamino : (t.estados[seleccionado.Estado] ?? seleccionado.Estado))}
                        impactoTexto={t.impactos[seleccionado.Impacto] ?? seleccionado.Impacto}
                        especialidad={seleccionado.Categoria_Nombre}
                        asignado={seleccionado.Tecnico_Nombre}
                        tipoTexto={esServicioEnCampo(seleccionado) ? t.enCampo : null}
                        extras={esServicioEnCampo(seleccionado) ? [
                          { etiqueta: t.direccion, valor: seleccionado.Direccion, ancho: true },
                          { etiqueta: t.programado, valor: formatearFecha(seleccionado.Programado_Para, idioma, t.sinProgramar) },
                          ...(estaEnCamino(seleccionado) ? [{ etiqueta: t.enCaminoDesde, valor: formatearFecha(seleccionado.En_Camino_En, idioma, t.justoAhora) }] : []),
                          ...(tiempoDeViaje(seleccionado) !== null ? [{ etiqueta: t.tiempoViaje, valor: duracionCorta(tiempoDeViaje(seleccionado)) }] : []),
                        ] : []}
                        idImpacto="ticket-impacto"
                        controlImpacto={puedeGestionar && abiertoActivo && !cancelando ? (
                          <Desplegable
                            id="ticket-impacto"
                            valor={seleccionado.Impacto ?? 'Medio'}
                            onChange={cambiarImpacto}
                            deshabilitado={!puedeCambiarImpacto}
                            opciones={IMPACTOS.map((nivel) => ({ valor: nivel, etiqueta: t.impactos[nivel] }))}
                          />
                        ) : null}
                        idEspecialidad="ticket-categoria"
                        controlEspecialidad={editaAsignacion && !cancelando ? (
                          <Desplegable
                            id="ticket-categoria"
                            valor={categoria}
                            onChange={cambiarCategoria}
                            deshabilitado={!puedeActuar}
                            opciones={[{ valor: '', etiqueta: t.sinSeleccion }, ...especialidadesActivas.map((esp) => ({ valor: esp.id, etiqueta: esp.nombre }))]}
                          />
                        ) : null}
                        idAsignado="ticket-tecnico"
                        controlAsignado={editaAsignacion && !cancelando ? (
                          <Desplegable
                            id="ticket-tecnico"
                            valor={tecnico}
                            onChange={setTecnico}
                            deshabilitado={!puedeActuar || !especialidadElegida}
                            opciones={opcionesTecnico}
                          />
                        ) : null}
                      />

                      {editaAsignacion && !cancelando && (
                        <>
                          {especialidadElegida && tecnicosDeLaEspecialidad.length === 0 && !mostrarOtras && (
                            <p className="text-xs font-medium text-slate-500">{t.sinTecnicosEspecialidad}</p>
                          )}
                          {mostrarOtras && (
                            <p className="flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800"><ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {t.avisoOtras}</p>
                          )}
                          {esReasignacion && (
                            <div>
                              <label htmlFor="ticket-motivo" className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.motivoReasignacion}</label>
                              <textarea
                                id="ticket-motivo"
                                rows={2}
                                maxLength={MAX_JUSTIFICACION}
                                value={motivoReasignacion}
                                onChange={(e) => setMotivoReasignacion(e.target.value)}
                                disabled={!puedeActuar}
                                className={`${claseSelect} resize-none`}
                              />
                              <p className="mt-1 text-xs font-medium text-slate-500">{t.motivoReasignacionAyuda}</p>
                            </div>
                          )}
                        </>
                      )}

                      {seleccionado.Estado !== 'Abierto' && seleccionado.Asuncion_Riesgo_SST === true && (
                        <p className="flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800"><ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {t.sstFirmado}</p>
                      )}

                      {!cancelando && esServicioEnCampo(seleccionado) && (abiertoActivo || puntualidadDeVisita(seleccionado, toleranciaMin)) && (
                        <BloquePuntualidad idioma={idioma} ticket={seleccionado} toleranciaMin={toleranciaMin} ahora={ahora} />
                      )}
                      {abiertoActivo && !cancelando && !esServicioEnCampo(seleccionado) && <BloqueSla idioma={idioma} venceMs={venceMs} horas={horasSla} ahora={ahora} detenido={detieneElSla(seleccionado)} detenidoMs={tiempoDetenidoMs(seleccionado, ahora)} />}

                      {!cancelando && suspension && (
                        <TarjetaSuspension key={seleccionado.id} suspension={suspension} tecnico={seleccionado.Tecnico_Nombre} idioma={idioma} ahora={ahora} ayuda={suspension.tipo === 'BLOQUEO' ? t.suspensionAyudaBloqueo : null} />
                      )}

                      {seleccionado.Estado === 'Cancelado' && (
                        <div>
                          <p className={etiquetaCampo}>{t.canceladoMotivo}</p>
                          <p className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-sm font-medium text-slate-800">{seleccionado.Justificacion_Cancelacion}</p>
                        </div>
                      )}

                      <div className="space-y-2">
                        {!esServicioEnCampo(seleccionado) && (
                          <TiraPlegable key={`ubicacion-${seleccionado.id}`} titulo={t.verUbicacion} icono={MapPin}>
                            <FilaDato etiqueta={t.activo}>{ubicacion?.Equipo ?? seleccionado.Titulo_Autogenerado}</FilaDato>
                            {ubicacion && <FilaDato etiqueta={t.sede}>{ubicacion.Sede}</FilaDato>}
                            {ubicacion && <FilaDato etiqueta={t.pisoZona}>{ubicacion.Piso} · {ubicacion.Zona}</FilaDato>}
                            <FilaDato etiqueta={t.etiquetaQr[claveEtiqueta]}>{ubicacion?.manual || !seleccionado.ID_QR ? <span>{t.sinEtiqueta}</span> : <span>{ubicacion ? codigoQR(ubicacion) : idCorto('QR', seleccionado.ID_QR)}</span>}</FilaDato>
                          </TiraPlegable>
                        )}

                        <TiraPlegable key={`ticket-${seleccionado.id}`} titulo={t.verReporte} icono={FileText}>
                          <FilaDato etiqueta={t.reportadoPor}>{seleccionado.Reportante_Nombre || t.anonimo}</FilaDato>
                          <FilaDato etiqueta={t.refPublica}>{referenciaPublica(seleccionado)}</FilaDato>
                          <FilaDato etiqueta={t.origen}>{seleccionado.Origen === 'MANUAL' ? t.origenManual : t.origenQr}</FilaDato>
                          <div className="py-2.5">
                            <p className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-500">{t.descripcion}</p>
                            <p className="whitespace-pre-wrap text-sm font-medium text-slate-800">{seleccionado.Descripcion}</p>
                          </div>
                        </TiraPlegable>

                        {puedeGestionar && seleccionado.Estado === 'Cerrado' && (
                          <TiraPlegable key={`cierre-${seleccionado.id}`} titulo={t.verCierre} icono={CheckCircle2}>
                            <FilaDato etiqueta={t.causaFalla}>{etiquetaCausa(seleccionado.Causa_Falla || CAUSA_NO_INDICADA, idioma)}</FilaDato>
                            <EvidenciaCierre idioma={idioma} controlador={seleccionado.Evidencia_Foto_Final?.Controlador} ruta={seleccionado.Evidencia_Foto_Final?.Ruta} />
                          </TiraPlegable>
                        )}
                      </div>
                    </div>

                    <div className="space-y-4 md:col-span-2">
                      {cancelando ? (
                        <div className="space-y-3">
                          <p className={etiquetaCampo}>{t.cancelarReporte}</p>
                          <p className="text-xs font-medium text-slate-500">{t.cancelarAyuda}</p>
                          <label htmlFor="ticket-justificacion" className={etiquetaCampo}>{t.justificacion}</label>
                          <textarea
                            id="ticket-justificacion"
                            rows={5}
                            maxLength={MAX_JUSTIFICACION}
                            value={justificacion}
                            onChange={(e) => setJustificacion(e.target.value)}
                            disabled={guardando}
                            className={claseSelect}
                          />
                        </div>
                      ) : (
                        <SeguimientoResumen
                          eventos={seguimiento}
                          idioma={idioma}
                          transcurrido={creadoMs && abiertoActivo ? formatearDuracion(Math.max(0, ahora - creadoMs), idioma) : null}
                          alVerCompleto={() => setVerSeguimiento(true)}
                        />
                      )}
                    </div>
                  </div>
                )}
              </CambioSuave>

              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-6 py-3">
                <div className="min-w-0 text-xs font-semibold">
                  {!puedeGestionar && <p className="text-slate-500">{t.soloLectura}</p>}
                  {puedeGestionar && isOffline && <p className="text-amber-700">{t.sinRed}</p>}
                  {puedeGestionar && !isOffline && seleccionado.Estado === 'Abierto' && !cancelando && !verSeguimiento && (
                    <button
                      type="button"
                      onClick={() => setCancelando(true)}
                      disabled={!puedeActuar}
                      className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50"
                    >
                      <Ban className="h-4 w-4" /> {t.cancelarReporte}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {ventana && alAbrirEnBandeja && !cancelando && (
                    <button type="button" onClick={alAbrirEnBandeja} disabled={guardando} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50">{t.irABandeja}</button>
                  )}
                  {cancelando ? (
                    <>
                      <button onClick={() => setCancelando(false)} disabled={guardando} className="rounded-xl bg-slate-100 px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-200 disabled:opacity-50">{t.volver}</button>
                      <button
                        onClick={cancelarReporte}
                        disabled={!puedeActuar || justificacionLimpia.length < MIN_JUSTIFICACION}
                        className="rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                      >
                        {guardando ? t.guardando : t.confirmarCancelar}
                      </button>
                    </>
                  ) : seleccionado.Estado === 'Abierto' && puedeGestionar && !verSeguimiento ? (
                    <button
                      onClick={guardarAsignacion}
                      disabled={!puedeActuar || !asignacionCambiada || (!categoria && !tecnico) || reasignacionIncompleta}
                      className="rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-6 py-2.5 text-sm font-bold text-white shadow-md transition-all active:scale-[0.98] disabled:opacity-50 disabled:grayscale"
                    >
                      {guardando ? t.guardando : t.asignar}
                    </button>
                  ) : (
                    <button onClick={cerrarPanel} className="rounded-xl bg-slate-100 px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-200">{t.cerrarVentana}</button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
