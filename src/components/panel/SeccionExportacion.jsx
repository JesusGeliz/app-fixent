import { useState } from 'react';
import { Download, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import EncabezadoSeccion from './EncabezadoSeccion';
import ConEsqueleto, { EsqueletoExportacion } from './Esqueletos';
import { useEsqueleto } from '../../hooks/useEsqueleto';
import { TarjetaPanel } from './PiezasAnalitica';
import { CLASE_BOTON_PRIMARIO } from './estilosBoton';
import BarraFiltros, { FiltroLista } from '../FiltrosLista';
import SelectorPeriodo from '../SelectorPeriodo';
import { sumarDias } from '../../utils/rangoPersonalizado';
import { CeldaLista, FilaLista, TablaLista } from '../ListaTabla';
import { codigoQR, codigoTicket, idCorto, idCortoPersonal, referenciaPublicaTicket } from '../../utils/idCorto';
import { codigoUbicacion, sinEtiqueta, ubicacionDeTicket } from '../../utils/ubicacionTicket';
import { aCsv, descargarCsv, fechaHoraLocal, fechaLocal } from '../../utils/csv';
import { descargarXlsx } from '../../utils/xlsx';
import { aMilis, slaVencido, tiempoDetenidoMs, vencimientoSla } from '../../utils/metricasTickets';
import { esServicioEnCampo } from '../../utils/servicioCampo';
import { datosDeServicio, hayServiciosEnCampo } from '../../utils/exportacionServicios';
import { datosDeCierre } from '../../utils/exportacionCierre';
import { resumenSuspension } from '../../utils/suspension';
import { nombresDeEspecialidad } from '../../utils/especialidadesTecnico';
import { useAhora } from '../../hooks/useAhora';

const ROLES_ADMIN = ['administrador', 'socio'];

const TEXTOS = {
  es: {
    titulo: 'Exportación administrativa',
    descripcion: 'Descarga los datos reales de tu empresa en Excel (.xlsx) o CSV.',
    errorArchivo: 'No se pudo generar el archivo. Inténtalo de nuevo.', generando: 'Generando…',
    soloAdmin: 'La exportación está disponible solo para administradores.',
    datos: 'Datos', queExportar: 'Qué exportar', formato: 'Formato',
    conjuntos: { tickets: 'Tickets', qrs: 'Etiquetas QR', equipo: 'Equipo (técnicos, empleados y administradores)' },
    formatos: { xlsx: 'Excel (.xlsx)', ';': 'CSV para Excel en español (;)', ',': 'CSV estándar (,)' },
    periodo: 'Recibidos', periodos: { todo: 'Todo el historial', hoy: 'Hoy', 7: 'Últimos 7 días', 30: 'Últimos 30 días', 90: 'Últimos 90 días' }, estado: 'Estado',
    estados: { todos: 'Todos los estados', Abierto: 'Abiertos', 'En Progreso': 'En progreso', Cerrado: 'Cerrados', Cancelado: 'Cancelados' },
    resumen: (n) => `${n} ${n === 1 ? 'registro listo para exportar' : 'registros listos para exportar'}`,
    descargar: 'Descargar archivo', vista: 'Vista previa del archivo', limpiar: 'Limpiar filtros',
    vacio: 'No hay registros con estos filtros.',
    seguridad: 'El archivo contiene datos de tu empresa. Guárdalo en un lugar seguro y no lo compartas con personas ajenas a ella.',
    sinRed: 'Sin conexión: se exportan los datos guardados en este dispositivo.',
    si: 'Sí', no: 'No', auto: 'Automática', manual: 'Manual', tecnico: 'Tomada por el técnico', qrPublico: 'QR público',
    c: {
      numero: 'Número', refPublica: 'Referencia pública', recibido: 'Recibido', estado: 'Estado', impacto: 'Impacto', activo: 'Activo',
      sede: 'Sede', piso: 'Piso', zona: 'Zona', qr: 'Código QR', especialidad: 'Especialidad', tecnico: 'Técnico',
      origenAsig: 'Origen de asignación', reportante: 'Reportado por', descripcion: 'Descripción', asignado: 'Asignado',
      iniciado: 'Iniciado', suspension: 'Pausa o bloqueo actual', sst: 'Descargo SST firmado', vence: 'SLA vence', vencido: 'SLA vencido', detenido: 'SLA detenido (min)', origen: 'Origen del ticket', creada: 'Creada',
      codigo: 'Código', nombre: 'Nombre', correo: 'Correo', rol: 'Rol', departamento: 'Departamento',
      tipo: 'Tipo', cliente: 'Cliente', direccion: 'Dirección', programado: 'Programado para', enCamino: 'En camino desde', viaje: 'Tiempo de viaje (min)',
      puntualidad: 'Puntualidad', minutosDif: 'Minutos antes o tarde', plazoVencido: 'Plazo vencido',
      cerrado: 'Cerrado', causaFalla: 'Causa de la falla',
    },
    tipos: { sedes: 'En tus sedes', campo: 'En campo' },
    llegadas: { aTiempo: 'A tiempo', antes: 'Antes', tarde: 'Tarde' },
    estadoUno: { Abierto: 'Abierto', 'En Progreso': 'En progreso', Cerrado: 'Cerrado', Cancelado: 'Cancelado' },
    roles: { tecnico: 'Técnico', empleado: 'Empleado base', socio: 'Administrador principal', administrador: 'Administrador' },
  },
  en: {
    titulo: 'Administrative export',
    descripcion: 'Download your company’s real data as Excel (.xlsx) or CSV.',
    errorArchivo: 'The file could not be generated. Try again.', generando: 'Generating…',
    soloAdmin: 'Export is available to administrators only.',
    datos: 'Data', queExportar: 'What to export', formato: 'Format',
    conjuntos: { tickets: 'Tickets', qrs: 'QR labels', equipo: 'Team (technicians, employees and administrators)' },
    formatos: { xlsx: 'Excel (.xlsx)', ';': 'CSV for Excel, Spanish (;)', ',': 'Standard CSV (,)' },
    periodo: 'Received', periodos: { todo: 'Entire history', hoy: 'Today', 7: 'Last 7 days', 30: 'Last 30 days', 90: 'Last 90 days' }, estado: 'Status',
    estados: { todos: 'All statuses', Abierto: 'Open', 'En Progreso': 'In progress', Cerrado: 'Closed', Cancelado: 'Cancelled' },
    resumen: (n) => `${n} ${n === 1 ? 'record ready to export' : 'records ready to export'}`,
    descargar: 'Download file', vista: 'File preview', limpiar: 'Clear filters',
    vacio: 'No records match these filters.',
    seguridad: 'The file contains your company’s data. Store it safely and do not share it with outsiders.',
    sinRed: 'Offline: data saved on this device is exported.',
    si: 'Yes', no: 'No', auto: 'Automatic', manual: 'Manual', tecnico: 'Taken by the technician', qrPublico: 'Public QR',
    c: {
      numero: 'Number', refPublica: 'Public reference', recibido: 'Received', estado: 'Status', impacto: 'Impact', activo: 'Asset',
      sede: 'Site', piso: 'Floor', zona: 'Zone', qr: 'QR code', especialidad: 'Specialty', tecnico: 'Technician',
      origenAsig: 'Assignment source', reportante: 'Reported by', descripcion: 'Description', asignado: 'Assigned',
      iniciado: 'Started', suspension: 'Current pause or blocker', sst: 'OHS waiver signed', vence: 'SLA due', vencido: 'SLA overdue', detenido: 'SLA stopped (min)', origen: 'Ticket source', creada: 'Created',
      codigo: 'Code', nombre: 'Name', correo: 'Email', rol: 'Role', departamento: 'Department',
      tipo: 'Type', cliente: 'Client', direccion: 'Address', programado: 'Scheduled for', enCamino: 'On the way since', viaje: 'Travel time (min)',
      puntualidad: 'Punctuality', minutosDif: 'Minutes early or late', plazoVencido: 'Past deadline',
      cerrado: 'Closed', causaFalla: 'Cause of the failure',
    },
    tipos: { sedes: 'At your sites', campo: 'In the field' },
    llegadas: { aTiempo: 'On time', antes: 'Early', tarde: 'Late' },
    estadoUno: { Abierto: 'Open', 'En Progreso': 'In progress', Cerrado: 'Closed', Cancelado: 'Cancelled' },
    roles: { tecnico: 'Technician', empleado: 'Employee', socio: 'Principal administrator', administrador: 'Administrator' },
  },
};

const MS_DIA = 86400000;
const inicioDeHoy = (ahora) => { const d = new Date(ahora); d.setHours(0, 0, 0, 0); return d.getTime(); };
// Inicio del periodo elegido (null = sin límite). «Últimos N días» incluye hoy.
const desdePeriodo = (periodo, ahora, rango) => {
  if (periodo === 'todo') return null;
  if (periodo === 'personalizado') return rango ? rango.desde : null;
  return inicioDeHoy(ahora) - (periodo === 'hoy' ? 0 : (Number(periodo) - 1) * MS_DIA);
};
// Fin del periodo (exclusivo, null = sin límite): solo el rango personalizado termina antes de ahora; incluye su último día completo (RD-067).
const hastaPeriodo = (periodo, rango) => (periodo === 'personalizado' && rango ? sumarDias(rango.hasta, 1) : null);

export default function SeccionExportacion({ idioma, cargando = false, rol, isOffline, tickets, ubicaciones, personal, especialidades, nombreEmpresa, toleranciaMin }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const ahora = useAhora();
  const fase = useEsqueleto(cargando); // esqueleto de carga (RD-066)
  const [conjunto, setConjunto] = useState('tickets');
  const [separador, setSeparador] = useState('xlsx');
  const [periodo, setPeriodo] = useState('todo');
  const [rango, setRango] = useState(null); // { desde, hasta } cuando el periodo es «personalizado» (RD-067)
  const [estado, setEstado] = useState('todos');
  const [generando, setGenerando] = useState(false);
  const [errorArchivo, setErrorArchivo] = useState(false);
  const esAdmin = ROLES_ADMIN.includes(rol);

  const ubicacionDe = (ticket) => ubicacionDeTicket(ticket, ubicaciones);
  const sino = (valor) => (valor ? t.si : t.no);

  const conServicios = hayServiciosEnCampo(tickets);
  const delServicio = (x) => datosDeServicio(x, ahora, toleranciaMin);
  const columnasDeServicio = [
    { etiqueta: t.c.tipo, valor: (x) => (esServicioEnCampo(x) ? t.tipos.campo : t.tipos.sedes) },
    { etiqueta: t.c.cliente, valor: (x) => delServicio(x).cliente },
    { etiqueta: t.c.direccion, valor: (x) => delServicio(x).direccion },
    { etiqueta: t.c.programado, valor: (x) => fechaHoraLocal(delServicio(x).programado) },
    { etiqueta: t.c.enCamino, valor: (x) => fechaHoraLocal(delServicio(x).enCamino) },
    { etiqueta: t.c.viaje, valor: (x) => delServicio(x).viajeMin },
    { etiqueta: t.c.puntualidad, valor: (x) => { const llegada = delServicio(x).llegada; return llegada ? t.llegadas[llegada] : ''; } },
    { etiqueta: t.c.minutosDif, valor: (x) => delServicio(x).minutos },
    { etiqueta: t.c.plazoVencido, valor: (x) => { const d = delServicio(x); return d.servicio ? sino(d.plazoVencido) : ''; } },
  ];

  const definiciones = {
    tickets: {
      columnas: [
        { etiqueta: t.c.numero, valor: (x) => codigoTicket(x) },
        { etiqueta: t.c.refPublica, valor: (x) => referenciaPublicaTicket(x) },
        { etiqueta: t.c.recibido, valor: (x) => fechaHoraLocal(aMilis(x.Creado_En)) },
        { etiqueta: t.c.estado, valor: (x) => t.estadoUno[x.Estado] ?? x.Estado },
        { etiqueta: t.c.impacto, valor: (x) => x.Impacto },
        { etiqueta: t.c.activo, valor: (x) => ubicacionDe(x)?.Equipo ?? x.Titulo_Autogenerado },
        { etiqueta: t.c.sede, valor: (x) => ubicacionDe(x)?.Sede },
        { etiqueta: t.c.piso, valor: (x) => ubicacionDe(x)?.Piso },
        { etiqueta: t.c.zona, valor: (x) => ubicacionDe(x)?.Zona },
        { etiqueta: t.c.qr, valor: (x) => (sinEtiqueta(x) ? codigoUbicacion(ubicacionDe(x), idioma) || 'Sin etiqueta' : ubicacionDe(x) ? codigoQR(ubicacionDe(x)) : idCorto('QR', x.ID_QR)) },
        { etiqueta: t.c.especialidad, valor: (x) => x.Categoria_Nombre },
        { etiqueta: t.c.tecnico, valor: (x) => x.Tecnico_Nombre },
        { etiqueta: t.c.origenAsig, valor: (x) => (x.Origen_Asignacion === 'AUTO' ? t.auto : x.Origen_Asignacion === 'MANUAL' ? t.manual : x.Origen_Asignacion === 'TECNICO' ? t.tecnico : '') },
        { etiqueta: t.c.asignado, valor: (x) => fechaHoraLocal(aMilis(x.Asignado_En)) },
        { etiqueta: t.c.iniciado, valor: (x) => fechaHoraLocal(aMilis(x.Iniciado_En)) },
        { etiqueta: t.c.suspension, valor: (x) => resumenSuspension(x, idioma) },
        { etiqueta: t.c.sst, valor: (x) => sino(x.Asuncion_Riesgo_SST === true) },
        { etiqueta: t.c.vence, valor: (x) => fechaHoraLocal(vencimientoSla(x, especialidades, ahora)) },
        // Un servicio en campo no tiene SLA por especialidad: su celda queda vacía, no «No» (que diría que cumple un SLA que no tiene).
        { etiqueta: t.c.vencido, valor: (x) => (esServicioEnCampo(x) ? '' : sino(slaVencido(x, especialidades, ahora))) },
        { etiqueta: t.c.reportante, valor: (x) => x.Reportante_Nombre },
        { etiqueta: t.c.origen, valor: (x) => (x.Origen === 'MANUAL' ? t.manual : t.qrPublico) },
        { etiqueta: t.c.descripcion, valor: (x) => x.Descripcion },
        // Minutos que el reloj del SLA estuvo detenido por bloqueos de terceros (RD-110): explica por qué «SLA vence» es posterior a la creación más la meta.
        { etiqueta: t.c.detenido, valor: (x) => (esServicioEnCampo(x) ? '' : Math.round(tiempoDetenidoMs(x, ahora) / 60000)) },
        // Servicios en campo (RD-100): al final, para no mover las columnas que ya usa quien trabaja el archivo en Excel.
        ...(conServicios ? columnasDeServicio : []),
        // Cierre (Auditoría Final, RD-111): también al final y con las mismas razones. Sin hora ni causa mientras el ticket no esté cerrado.
        { etiqueta: t.c.cerrado, valor: (x) => fechaHoraLocal(datosDeCierre(x, idioma).cerradoMs) },
        { etiqueta: t.c.causaFalla, valor: (x) => datosDeCierre(x, idioma).causa },
      ],
      filas: [...tickets]
        .filter((x) => {
          const limite = desdePeriodo(periodo, ahora, rango);
          const tope = hastaPeriodo(periodo, rango);
          const creado = aMilis(x.Creado_En);
          return (limite === null || creado >= limite) && (tope === null || creado < tope) && (estado === 'todos' || x.Estado === estado);
        })
        .sort((a, b) => aMilis(a.Creado_En) - aMilis(b.Creado_En)),
      archivo: 'tickets',
    },
    qrs: {
      columnas: [
        { etiqueta: t.c.numero, valor: (x) => codigoQR(x) },
        { etiqueta: t.c.activo, valor: (x) => x.Equipo },
        { etiqueta: t.c.sede, valor: (x) => x.Sede },
        { etiqueta: t.c.piso, valor: (x) => x.Piso },
        { etiqueta: t.c.zona, valor: (x) => x.Zona },
        { etiqueta: t.c.especialidad, valor: (x) => x.Especialidad_Nombre },
        { etiqueta: t.c.creada, valor: (x) => fechaHoraLocal(aMilis(x.Creado_En)) },
      ],
      filas: [...ubicaciones].sort((a, b) => (a.Numero ?? 0) - (b.Numero ?? 0) || aMilis(a.Creado_En) - aMilis(b.Creado_En)),
      archivo: 'etiquetas-qr',
    },
    equipo: {
      columnas: [
        { etiqueta: t.c.codigo, valor: (x) => idCortoPersonal(x) },
        { etiqueta: t.c.nombre, valor: (x) => x.nombre },
        { etiqueta: t.c.correo, valor: (x) => x.email },
        { etiqueta: t.c.rol, valor: (x) => t.roles[x.rol || 'tecnico'] ?? x.rol },
        { etiqueta: t.c.especialidad, valor: (x) => nombresDeEspecialidad(x, especialidades) },
        { etiqueta: t.c.departamento, valor: (x) => x.departamento },
        { etiqueta: t.c.estado, valor: (x) => x.estado },
      ],
      filas: [...personal].sort((a, b) => a.nombre.localeCompare(b.nombre)),
      archivo: 'equipo',
    },
  };
  const actual = definiciones[conjunto];

  const descargar = async () => {
    if (!esAdmin || generando || actual.filas.length === 0) return;
    const sello = fechaLocal(ahora).replaceAll('-', '');
    const empresa = (nombreEmpresa || 'fixent').normalize('NFD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase();
    const base = `${empresa}-${actual.archivo}-${sello}`;
    setErrorArchivo(false);
    if (separador !== 'xlsx') {
      descargarCsv(`${base}.csv`, aCsv(actual.columnas, actual.filas, separador));
      return;
    }
    setGenerando(true);
    try {
      await descargarXlsx(`${base}.xlsx`, t.conjuntos[conjunto], actual.columnas, actual.filas);
    } catch (error) {
      console.error('[Fixent][Exportación] No se pudo generar el .xlsx:', error);
      setErrorArchivo(true);
    } finally {
      setGenerando(false);
    }
  };

  const vista = actual.columnas.slice(0, 5);
  const hayFiltros = conjunto === 'tickets' && (periodo !== 'todo' || estado !== 'todos');
  const opciones = (mapa) => Object.entries(mapa).map(([valor, etiqueta]) => ({ valor, etiqueta }));

  return (
    <div className="flex flex-1 flex-col space-y-4">
      <EncabezadoSeccion titulo={t.titulo} descripcion={t.descripcion} />

      {!esAdmin ? (
        <p className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-600">
          <ShieldCheck className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" /> {t.soloAdmin}
        </p>
      ) : (
        <ConEsqueleto fase={fase} idioma={idioma} esqueleto={<EsqueletoExportacion />} className="space-y-4">
          <BarraFiltros
            hayFiltros={hayFiltros}
            onLimpiar={() => { setPeriodo('todo'); setRango(null); setEstado('todos'); }}
            textoLimpiar={t.limpiar}
          >
            <FiltroLista etiqueta={t.datos} valor={conjunto} onChange={setConjunto} opciones={opciones(t.conjuntos)} />
            {conjunto === 'tickets' ? (
              <>
                <div className="min-w-0">
                  <p className="mb-1 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.periodo}</p>
                  <SelectorPeriodo
                    idioma={idioma}
                    ahora={ahora}
                    ariaLabel={t.periodo}
                    valor={periodo}
                    rango={rango}
                    opciones={opciones(t.periodos)}
                    resaltado={periodo !== 'todo'}
                    onChange={setPeriodo}
                    alElegirRango={(elegido) => { setRango(elegido); setPeriodo('personalizado'); }}
                  />
                </div>
                <FiltroLista etiqueta={t.estado} valor={estado} onChange={setEstado} opciones={opciones(t.estados)} />
              </>
            ) : null}
            <FiltroLista etiqueta={t.formato} valor={separador} onChange={setSeparador} opciones={opciones(t.formatos)} />
          </BarraFiltros>

          <TarjetaPanel
            titulo={t.vista}
            ayuda={t.resumen(actual.filas.length)}
            accion={(
              <button type="button" onClick={descargar} disabled={actual.filas.length === 0 || generando} className={CLASE_BOTON_PRIMARIO}>
                <Download className="h-4 w-4" aria-hidden="true" /> {generando ? t.generando : t.descargar}
              </button>
            )}
          >
            {actual.filas.length === 0 ? (
              <div className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
                <FileSpreadsheet className="h-5 w-5 text-slate-400" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-500">{t.vacio}</p>
              </div>
            ) : (
              <TablaLista sinMarco densa columnas={vista.map((c, i) => ({ clave: String(i), etiqueta: c.etiqueta, className: i === 0 ? 'w-32' : i === 2 ? 'hidden w-44 md:table-cell' : i > 2 ? 'hidden lg:table-cell' : '' }))}>
                {actual.filas.slice(0, 5).map((fila) => (
                  <FilaLista key={fila.id}>
                    {vista.map((c, i) => (
                      <CeldaLista key={i} className={i === 2 ? 'hidden md:table-cell' : i > 2 ? 'hidden lg:table-cell' : ''}>
                        <span className="block fx-texto text-sm font-medium text-slate-700">{c.valor(fila) || '—'}</span>
                      </CeldaLista>
                    ))}
                  </FilaLista>
                ))}
              </TablaLista>
            )}
            <p className="mt-3 flex items-start gap-2 text-xs font-medium text-slate-500">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t.seguridad}{isOffline ? ` ${t.sinRed}` : ''}</span>
            </p>
            {errorArchivo && <p role="alert" className="mt-2 text-sm font-semibold text-rose-700">{t.errorArchivo}</p>}
          </TarjetaPanel>
        </ConEsqueleto>
      )}
    </div>
  );
}
