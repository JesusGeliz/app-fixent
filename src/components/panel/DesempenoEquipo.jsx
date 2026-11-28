import { CalendarCheck, Clock, Inbox, PlayCircle, UserCheck, Users } from 'lucide-react';
import { EstadoVacio, FranjaKpi, TarjetaPanel } from './PiezasAnalitica';
import { CeldaLista, FilaLista, TablaLista } from '../ListaTabla';
import AlEntrar from './AlEntrar';
import GloboInfo from './GloboInfo';
import DesempenoTecnico from './DesempenoTecnico';
import ResumenAlertas from './ResumenAlertas';
import { desempenoEquipo } from '../../utils/desempenoEquipo';
import { formatearMinutos } from '../../utils/metricasTickets';

const TEXTOS = {
  es: {
    activos: 'Activos', activosDetalle: 'Técnicos en servicio',
    asignados: 'Asignados', asignadosDetalle: 'Tickets del periodo con técnico',
    abiertos: 'Abiertos ahora', abiertosDetalle: 'A cargo del equipo',
    iniciar: 'Tiempo hasta iniciar', iniciarDetalle: 'Desde que se asigna hasta que el técnico empieza',
    vencidos: 'Plazo vencido', vencidosDetalle: 'Pasaron su plazo de atención',
    puntualidad: 'Puntualidad', puntualidadDetalle: 'Visitas con hora en el periodo', porcentaje: (n) => `${n} %`,
    puntualesDe: (aTiempo, total) => `${aTiempo} de ${total} a tiempo`,
    tabla: 'Desempeño por técnico', tablaAyuda: 'Tickets del periodo según el técnico asignado, de más a menos carga.',
    colTecnico: 'Técnico', colAsignados: 'Asignados', colAbiertos: 'Abiertos', colCerrados: 'Cerrados', colIniciar: 'Tiempo hasta iniciar', colPuntualidad: 'Puntualidad', colAlertas: 'Alertas',
    inactivo: 'Inactivo', delEquipo: (pct) => `${pct} % del equipo`, enCurso: (n) => `${n} en curso`,
    equipoMedio: (texto) => `Promedio del equipo: ${texto}`, sinAlertas: 'Sin alertas',
    alertas: (n) => `${n} ${n === 1 ? 'alerta' : 'alertas'}`,
    alertaSla: (n) => `${n} con plazo vencido`, alertaBloqueo: (n) => `${n} ${n === 1 ? 'bloqueado' : 'bloqueados'}`,
    resumen: 'Resumen del periodo', resumenInfo: 'Contexto para interpretar los números; no es un ranking.', etiquetaResumenInfo: 'Qué es el resumen del periodo',
    // Globos «i» (RD-067): una frase por cifra que dice cómo leerla; Asignados no lleva icono porque su descripción ya lo dice todo.
    queEs: (nombre) => `Qué significa: ${nombre}`,
    info: {
      activos: 'Técnicos con la cuenta activa; no indica quién está en jornada ahora.',
      abiertos: 'Tickets abiertos o en progreso con técnico asignado en este momento, sin importar el periodo elegido.',
      iniciar: 'Promedio entre la asignación y el inicio del trabajo; solo cuenta los tickets que ya se iniciaron.',
      sinServicios: 'No cuenta los servicios con hora programada: se asignan con anticipación y se miden por su puntualidad.',
      puntualidad: 'Visitas con hora dentro del periodo que se iniciaron a tiempo, de las que ya tuvieron que iniciarse. Incluye las visitas sin técnico, que cuentan como no puntuales cuando pasa su hora.',
      vencidos: 'Tickets abiertos a cargo de un técnico que ya pasaron su plazo (el SLA de su especialidad o, en un servicio agendado, la hora más la tolerancia). No depende del periodo elegido.',
      // Las columnas del periodo cambian según lo que se muestra: «Tiempo hasta iniciar» solo en tickets de las sedes y «Puntualidad» solo con servicios.
      tabla: (conIniciar, conPuntualidad) => `${['Asignados', 'Cerrados', conIniciar && 'Tiempo hasta iniciar', conPuntualidad && 'Puntualidad'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' y $1')} son del periodo elegido; Abiertos y Alertas, del momento actual.`,
    },
    vacio: 'Aún no hay técnicos. Registra uno en Equipo y especialidades para ver su desempeño aquí.',
  },
  en: {
    activos: 'Active', activosDetalle: 'Technicians in service',
    asignados: 'Assigned', asignadosDetalle: 'Tickets in the period with a technician',
    abiertos: 'Open now', abiertosDetalle: 'Handled by the team',
    iniciar: 'Time to start', iniciarDetalle: 'From assignment until the technician starts',
    vencidos: 'Past deadline', vencidosDetalle: 'Past their response time',
    puntualidad: 'Punctuality', puntualidadDetalle: 'Visits with a set time in the period', porcentaje: (n) => `${n}%`,
    puntualesDe: (aTiempo, total) => `${aTiempo} of ${total} on time`,
    tabla: 'Performance by technician', tablaAyuda: 'Tickets in the period by assigned technician, from highest to lowest load.',
    colTecnico: 'Technician', colAsignados: 'Assigned', colAbiertos: 'Open', colCerrados: 'Closed', colIniciar: 'Time to start', colPuntualidad: 'Punctuality', colAlertas: 'Alerts',
    inactivo: 'Inactive', delEquipo: (pct) => `${pct}% of the team`, enCurso: (n) => `${n} in progress`,
    equipoMedio: (texto) => `Team average: ${texto}`, sinAlertas: 'No alerts',
    alertas: (n) => `${n} ${n === 1 ? 'alert' : 'alerts'}`,
    alertaSla: (n) => `${n} past deadline`, alertaBloqueo: (n) => `${n} blocked`,
    resumen: 'Summary of the period', resumenInfo: 'Context to interpret the numbers; it is not a ranking.', etiquetaResumenInfo: 'What the period summary is',
    queEs: (nombre) => `What this means: ${nombre}`,
    info: {
      activos: 'Technicians with an active account; it does not tell who is on shift right now.',
      abiertos: 'Open or in-progress tickets with an assigned technician right now, whatever the chosen period.',
      iniciar: 'Average between assignment and the start of the work; it only counts tickets that were already started.',
      sinServicios: 'It does not count services with a scheduled time: they are assigned ahead and measured by their punctuality.',
      puntualidad: 'Visits with a set time in the period that started on time, out of those that already had to start. It includes visits without a technician, which count as not on time once their time passes.',
      vencidos: 'Open tickets handled by a technician that are past their deadline; it does not depend on the chosen period.',
      tabla: (conIniciar, conPuntualidad) => `${['Assigned', 'Closed', conIniciar && 'Time to start', conPuntualidad && 'Punctuality'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1')} are for the chosen period; Open and Alerts are for the current moment.`,
    },
    vacio: 'There are no technicians yet. Register one in Team and specialties to see their performance here.',
  },
};

export default function DesempenoEquipo({ idioma, tickets, tipo = 'todos', personal, especialidades, ubicaciones = [], periodo, rango = null, dias, ahora, ancla, toleranciaMin = 15, idTecnico = null, alElegirTecnico, irAlTicket, irABandeja }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const { filas, equipo, lectura } = desempenoEquipo({ tickets, personal, especialidades, dias, ahora, ancla, toleranciaMin });
  const equipoMedio = equipo.minutosHastaIniciar === null ? null : formatearMinutos(equipo.minutosHastaIniciar);
  // En la vista «En campo» no hay «Tiempo hasta iniciar» (un servicio con hora se mide por su puntualidad) y con servicios en la
  // lista aparece la puntualidad (RD-101).
  const conIniciar = tipo !== 'campo';
  const conPuntualidad = equipo.conServicios;
  const nota = conPuntualidad && conIniciar ? ` ${t.info.sinServicios}` : '';

  // Detalle de un técnico (desde Inicio o al pulsar su nombre en la tabla); «Volver» regresa a la lista del equipo.
  const elegido = idTecnico ? filas.find((f) => f.id === idTecnico) : null;
  if (elegido) {
    return <DesempenoTecnico idioma={idioma} fila={elegido} conServicios={conPuntualidad} periodo={periodo} rango={rango} ahora={ahora} tickets={tickets} ubicaciones={ubicaciones} volver={() => alElegirTecnico(null)} irAlTicket={irAlTicket} />;
  }

  return (
    <div className="space-y-4">
      <FranjaKpi items={[
        { icono: UserCheck, etiqueta: t.activos, valor: equipo.activos, detalle: t.activosDetalle, tono: 'cian', info: t.info.activos, etiquetaInfo: t.queEs(t.activos) },
        { icono: Users, etiqueta: t.asignados, valor: equipo.asignados, detalle: t.asignadosDetalle },
        { icono: Inbox, etiqueta: t.abiertos, valor: equipo.abiertos, detalle: t.abiertosDetalle, info: t.info.abiertos, etiquetaInfo: t.queEs(t.abiertos) },
        ...(conIniciar ? [{ icono: PlayCircle, etiqueta: t.iniciar, valor: equipo.minutosHastaIniciar ?? '—', formato: formatearMinutos, detalle: t.iniciarDetalle, info: `${t.info.iniciar}${nota}`, etiquetaInfo: t.queEs(t.iniciar) }] : []),
        ...(conPuntualidad ? [{ icono: CalendarCheck, etiqueta: t.puntualidad, valor: equipo.puntualidad.porcentaje ?? '—', formato: (n) => t.porcentaje(Math.round(n)), detalle: equipo.puntualidad.total === 0 ? t.puntualidadDetalle : t.puntualesDe(equipo.puntualidad.puntuales, equipo.puntualidad.total), info: t.info.puntualidad, etiquetaInfo: t.queEs(t.puntualidad) }] : []),
        { icono: Clock, etiqueta: t.vencidos, valor: equipo.slaVencidos, detalle: t.vencidosDetalle, tono: equipo.slaVencidos > 0 ? 'critico' : 'neutro', info: t.info.vencidos, etiquetaInfo: t.queEs(t.vencidos) },
      ]} />

      {filas.length === 0 ? (
        <EstadoVacio icono={Users} texto={t.vacio} />
      ) : (
        <>
          <TarjetaPanel titulo={t.resumen} info={t.resumenInfo} etiquetaInfo={t.etiquetaResumenInfo}>
            <ResumenAlertas idioma={idioma} lectura={lectura} alElegirTecnico={alElegirTecnico} irABandeja={irABandeja} />
          </TarjetaPanel>

          <TarjetaPanel titulo={t.tabla} ayuda={t.tablaAyuda} info={t.info.tabla(conIniciar, conPuntualidad)} etiquetaInfo={t.queEs(t.tabla)}>
            <AlEntrar>
            <TablaLista sinMarco densa encabezadoFijo sangria={16} columnas={[
              { clave: 'tecnico', etiqueta: t.colTecnico },
              { clave: 'asignados', etiqueta: t.colAsignados, className: 'w-36 whitespace-nowrap' },
              { clave: 'abiertos', etiqueta: t.colAbiertos, className: 'hidden w-32 whitespace-nowrap sm:table-cell' },
              { clave: 'cerrados', etiqueta: t.colCerrados, className: 'hidden w-28 whitespace-nowrap md:table-cell' },
              ...(conIniciar ? [{ clave: 'iniciar', etiqueta: t.colIniciar, className: 'hidden w-60 whitespace-nowrap xl:table-cell' }] : []),
              ...(conPuntualidad ? [{ clave: 'puntualidad', etiqueta: t.colPuntualidad, className: 'hidden w-44 whitespace-nowrap xl:table-cell' }] : []),
              { clave: 'alertas', etiqueta: t.colAlertas, className: 'hidden w-28 whitespace-nowrap xl:table-cell' },
            ]}>
              {filas.map((fila) => {
                // Una sola cifra con un punto de color; el detalle por tipo vive en un globo (RD-065).
                const totalAlertas = fila.slaVencidos + fila.bloqueados;
                const detalleAlertas = [fila.slaVencidos > 0 && t.alertaSla(fila.slaVencidos), fila.bloqueados > 0 && t.alertaBloqueo(fila.bloqueados)].filter(Boolean).join(' · ');
                const alertas = (conTexto) => (totalAlertas === 0 ? null : (
                  <GloboInfo texto={detalleAlertas} alineacion="izquierda" aislar>
                    {(propiedades) => (
                      <button type="button" {...propiedades} aria-label={t.alertas(totalAlertas)} className="inline-flex items-center gap-1.5 rounded-full px-1.5 py-0.5 text-sm font-bold tabular-nums text-slate-900 transition-colors hover:bg-slate-100">
                        <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" aria-hidden="true" />{conTexto ? t.alertas(totalAlertas) : totalAlertas}
                      </button>
                    )}
                  </GloboInfo>
                ));
                return (
                  <FilaLista key={fila.id} onClick={() => alElegirTecnico(fila.id)}>
                    <CeldaLista>
                      <span className="flex items-center gap-2">
                        <span className="block min-w-0 fx-texto text-sm font-bold text-slate-900 transition-colors group-hover:text-cyan-700">{fila.nombre}</span>
                        {!fila.activo && <span className="shrink-0 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500">{t.inactivo}</span>}
                      </span>
                      <span className="block fx-texto text-xs font-medium text-slate-500">{fila.codigo}{fila.especialidad ? ` · ${fila.especialidad}` : ''}</span>
                      {totalAlertas > 0 && <div className="mt-1 xl:hidden">{alertas(true)}</div>}
                    </CeldaLista>
                    <CeldaLista>
                      <span className="block text-sm font-bold tabular-nums text-slate-900">{fila.asignados}</span>
                      <span className="block whitespace-nowrap text-xs font-medium text-slate-500">{t.delEquipo(Math.round(fila.participacion * 100))}</span>
                      <span className="mt-1 block h-1 w-16 overflow-hidden rounded-full bg-slate-100" role="presentation">
                        <span className="fx-barra-h block h-full rounded-full bg-cyan-500" style={{ width: `${fila.participacion * 100}%` }} />
                      </span>
                    </CeldaLista>
                    <CeldaLista className="hidden sm:table-cell">
                      <span className="block text-sm font-bold tabular-nums text-slate-900">{fila.abiertos}</span>
                      {fila.enCurso > 0 && <span className="block whitespace-nowrap text-xs font-medium text-slate-500">{t.enCurso(fila.enCurso)}</span>}
                    </CeldaLista>
                    <CeldaLista className="hidden md:table-cell"><span className="text-sm font-bold tabular-nums text-slate-900">{fila.cerrados}</span></CeldaLista>
                    {conIniciar && (
                      <CeldaLista className="hidden xl:table-cell">
                        <span className="block whitespace-nowrap text-sm font-bold text-slate-900">{fila.minutosHastaIniciar === null ? '—' : formatearMinutos(fila.minutosHastaIniciar)}</span>
                        {fila.minutosHastaIniciar !== null && equipoMedio && <span className="block whitespace-nowrap text-xs font-medium text-slate-500">{t.equipoMedio(equipoMedio)}</span>}
                      </CeldaLista>
                    )}
                    {conPuntualidad && (
                      <CeldaLista className="hidden xl:table-cell">
                        {fila.puntualidad.total === 0 ? <span className="text-sm font-bold text-slate-400">—</span> : (
                          <>
                            <span className="block text-sm font-bold tabular-nums text-slate-900">{t.porcentaje(fila.puntualidad.porcentaje)}</span>
                            <span className="block whitespace-nowrap text-xs font-medium text-slate-500">{t.puntualesDe(fila.puntualidad.puntuales, fila.puntualidad.total)}</span>
                          </>
                        )}
                      </CeldaLista>
                    )}
                    <CeldaLista className="hidden xl:table-cell">{alertas(false) ?? <span className="text-xs font-medium text-slate-400">{t.sinAlertas}</span>}</CeldaLista>
                  </FilaLista>
                );
              })}
            </TablaLista>
            </AlEntrar>
          </TarjetaPanel>
        </>
      )}
    </div>
  );
}
