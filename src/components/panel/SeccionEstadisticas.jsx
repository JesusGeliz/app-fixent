import { useEffect, useState } from 'react';
import { BarChart3, Ban, CalendarCheck, CheckCircle2, Clock, Hourglass, Inbox, Info, Route, Timer, UserCheck, Users } from 'lucide-react';
import EncabezadoSeccion from './EncabezadoSeccion';
import ConEsqueleto, { EsqueletoEstadisticas } from './Esqueletos';
import { BarrasHorizontales, EstadoVacio, FranjaKpi, GraficoDiario, TarjetaPanel } from './PiezasAnalitica';
import SelectorPeriodo from '../SelectorPeriodo';
import Desplegable from '../Desplegable';
import PestanasSeccion from '../PestanasSeccion';
import CambioSuave from './CambioSuave';
import DesempenoEquipo from './DesempenoEquipo';
import BloqueReincidencia from './BloqueReincidencia';
import { useAhora } from '../../hooks/useAhora';
import { useSubirAlCambiar } from '../../hooks/useDesplazamiento';
import { useEsqueleto } from '../../hooks/useEsqueleto';
import { MAXIMO_DIAS_ESTADISTICAS, diasDelRango, ventanaRango } from '../../utils/rangoPersonalizado';
import {
  contarPor, delPeriodo, delPeriodoAnterior, formatearMinutos, IMPACTOS, minutosMediosDeResolucion, minutosMediosHastaAsignar, serieDiaria, serieHoraria,
} from '../../utils/metricasTickets';
import { plazoVencido } from '../../utils/puntualidad';
import { TIPOS_ESTADISTICAS, filtrarPorTipo, resumenDeVisitas, visitasDelPeriodo } from '../../utils/estadisticasServicio';
import { hayServiciosEnCampo } from '../../utils/exportacionServicios';

const MS_DIA = 86400000;
// Hoy y Ayer son un solo día (el gráfico pasa a horas); 7, 30 y 90 son los últimos N días hasta hoy.
const PERIODOS = ['hoy', 'ayer', '7', '30', '90'];
// Con menos tickets que esto, el análisis del periodo es solo orientativo y se avisa.
const MINIMO_DATOS = 5;

const TEXTOS = {
  es: {
    titulo: 'Estadísticas',
    descripcion: 'Tickets, tiempos y desempeño de tu operación en el periodo elegido',
    periodo: 'Periodo', dias: (d) => (d === 'hoy' ? 'Hoy' : d === 'ayer' ? 'Ayer' : `Últimos ${d} días`),
    tipo: 'Tipo', tipos: { todos: 'Todos los tipos', sedes: 'En tus sedes', campo: 'En campo' },
    pestanas: { resumen: 'Resumen', equipo: 'Equipo' }, pestanasAria: 'Vistas de estadísticas',
    recibidos: 'Recibidos', recibidosHoy: 'Tickets recibidos hoy',
    cerrados: 'Cerrados', cerradosDetalle: 'Resueltos con evidencia',
    cancelados: 'Cancelados', canceladosDetalle: 'Con justificación',
    asignacion: 'Tiempo hasta asignar', asignacionDetalle: 'Desde el ticket hasta tener técnico',
    resolucion: 'Resolución media', resolucionDetalle: 'Del ticket al cierre',
    vencidos: 'Plazo vencido', vencidosDetalle: 'Pasaron su plazo de atención',
    puntualidad: 'Puntualidad', porcentaje: (n) => `${n} %`,
    puntualidadDetalle: (aTiempo, total) => (total === 0 ? 'Sin visitas con hora en el periodo' : `${aTiempo} de ${total} ${total === 1 ? 'visita' : 'visitas'} a tiempo`),
    viaje: 'Tiempo de viaje', viajeDetalle: 'Desde «En camino» hasta iniciar',
    duracion: 'Duración de la visita', duracionDetalle: 'Del inicio al cierre',
    tendencia: 'Tickets por día', tendenciaHora: 'Tickets por hora',
    total: 'Total', promedio: 'Promedio/día', maximo: 'Máximo/día', promedioHora: 'Promedio/hora', maximoHora: 'Máximo/hora',
    contexto: (actual, previo) => (previo === 0 ? (actual > 0 ? 'Sin datos del periodo anterior' : 'Sin tickets') : `${actual >= previo ? '▲' : '▼'} ${Math.abs(Math.round(((actual - previo) / previo) * 100))} % vs. periodo anterior`),
    accesible: (d, total, ventana) => (d === 'personalizado' ? `Gráfico de barras: ${total} tickets recibidos ${ventana}.` : d === 'hoy' || d === 'ayer' ? `Gráfico de barras: ${total} tickets recibidos por hora ${d === 'hoy' ? 'hoy' : 'ayer'}.` : `Gráfico de barras: ${total} tickets recibidos en los últimos ${d} días.`),
    impacto: 'Por impacto', especialidad: 'Por especialidad', estado: 'Por estado',
    sinEspecialidad: 'Sin especialidad',
    impactos: { Bajo: 'Bajo', Medio: 'Medio', Alto: 'Alto', 'Crítico': 'Crítico' },
    estados: { Abierto: 'Abierto', 'En Progreso': 'En progreso', Cerrado: 'Cerrado', Cancelado: 'Cancelado' },
    // Globos «i» (RD-067): una frase que dice cómo leer la cifra y no repite lo que ya dice su título o su descripción. Donde no
    // hay nada nuevo que decir (Cancelados), no hay icono.
    queEs: (nombre) => `Qué significa: ${nombre}`,
    info: {
      recibidos: 'Tickets creados en el periodo. La flecha compara con el periodo anterior de la misma duración.',
      cerrados: 'De los tickets recibidos en el periodo, los que ya están cerrados, aunque se hayan cerrado después.',
      asignacion: 'Promedio entre que llega el ticket y se le asigna un técnico; solo cuenta los ya asignados.',
      resolucion: 'Promedio entre que llega el ticket y se cierra; solo cuenta los cerrados con hora de cierre.',
      sinServicios: 'No cuenta los servicios con hora programada: se agendan con anticipación y se miden por su puntualidad.',
      puntualidad: 'Visitas con hora dentro del periodo que se iniciaron a tiempo, de las que ya tuvieron que iniciarse. Llegar antes cuenta como a tiempo; pasar la hora más la tolerancia sin iniciar, no.',
      viaje: 'Promedio entre «En camino» e «Iniciar tarea» en las visitas del periodo. Solo cuenta las que tienen la marca «En camino», que es opcional.',
      duracion: 'Promedio entre «Iniciar tarea» y el cierre en las visitas del periodo ya cerradas.',
      vencidos: 'Tickets abiertos ahora que ya pasaron su plazo: el SLA de su especialidad o, en un servicio agendado, la hora programada más la tolerancia. No depende del periodo elegido.',
      tendenciaHora: 'Tickets recibidos en cada hora del día; pasa el cursor o toca una barra para ver su cifra.',
      tendencia: 'Tickets recibidos en cada día del periodo; pasa el cursor o toca una barra para ver su cifra.',
      impacto: 'Qué tan grave es la falla para la operación; lo define la administración.',
      especialidad: 'Las seis especialidades con más tickets recibidos en el periodo.',
      estado: 'En qué estado está ahora cada ticket recibido en el periodo, no el que tenía al llegar.',
    },
    vacio: 'Aún no hay tickets en este periodo. Los datos aparecen aquí en cuanto lleguen.',
    vacioDia: { hoy: 'Aún no hay tickets hoy. Los datos aparecen aquí en cuanto lleguen.', ayer: 'Ayer no hubo tickets.' },
    pocosDatos: 'Aún hay pocos datos en este periodo para mostrar este análisis. Prueba con los últimos 7 días o un periodo más amplio para ver resultados más completos.',
    sinDato: 'Sin datos',
  },
  en: {
    titulo: 'Analytics',
    descripcion: 'Tickets, times and performance of your operation in the chosen period',
    periodo: 'Period', dias: (d) => (d === 'hoy' ? 'Today' : d === 'ayer' ? 'Yesterday' : `Last ${d} days`),
    tipo: 'Type', tipos: { todos: 'All types', sedes: 'At your sites', campo: 'In the field' },
    pestanas: { resumen: 'Summary', equipo: 'Team' }, pestanasAria: 'Analytics views',
    recibidos: 'Received', recibidosHoy: 'Tickets received today',
    cerrados: 'Closed', cerradosDetalle: 'Resolved with evidence',
    cancelados: 'Cancelled', canceladosDetalle: 'With justification',
    asignacion: 'Time to assign', asignacionDetalle: 'From the ticket until a technician is set',
    resolucion: 'Avg. resolution', resolucionDetalle: 'Ticket to closing',
    vencidos: 'Past deadline', vencidosDetalle: 'Past their response time',
    puntualidad: 'Punctuality', porcentaje: (n) => `${n}%`,
    puntualidadDetalle: (aTiempo, total) => (total === 0 ? 'No visits with a set time in the period' : `${aTiempo} of ${total} ${total === 1 ? 'visit' : 'visits'} on time`),
    viaje: 'Travel time', viajeDetalle: 'From “On the way” until start',
    duracion: 'Visit duration', duracionDetalle: 'From start to closing',
    tendencia: 'Tickets per day', tendenciaHora: 'Tickets per hour',
    total: 'Total', promedio: 'Average/day', maximo: 'Peak/day', promedioHora: 'Average/hour', maximoHora: 'Peak/hour',
    contexto: (actual, previo) => (previo === 0 ? (actual > 0 ? 'No data for the previous period' : 'No tickets') : `${actual >= previo ? '▲' : '▼'} ${Math.abs(Math.round(((actual - previo) / previo) * 100))}% vs. previous period`),
    accesible: (d, total, ventana) => (d === 'personalizado' ? `Bar chart: ${total} tickets received ${ventana}.` : d === 'hoy' || d === 'ayer' ? `Bar chart: ${total} tickets received per hour ${d === 'hoy' ? 'today' : 'yesterday'}.` : `Bar chart: ${total} tickets received in the last ${d} days.`),
    impacto: 'By impact', especialidad: 'By specialty', estado: 'By status',
    sinEspecialidad: 'No specialty',
    impactos: { Bajo: 'Low', Medio: 'Medium', Alto: 'High', 'Crítico': 'Critical' },
    estados: { Abierto: 'Open', 'En Progreso': 'In progress', Cerrado: 'Closed', Cancelado: 'Cancelled' },
    queEs: (nombre) => `What this means: ${nombre}`,
    info: {
      recibidos: 'Tickets created in the period. The arrow compares with the previous period of the same length.',
      cerrados: 'Of the tickets received in the period, those that are already closed, even if they were closed later.',
      asignacion: 'Average between a ticket arriving and a technician being assigned; it only counts those already assigned.',
      resolucion: 'Average between a ticket arriving and being closed; it only counts closed tickets with a known closing time.',
      sinServicios: 'It does not count services with a scheduled time: they are booked ahead and measured by their punctuality.',
      puntualidad: 'Visits with a set time in the period that started on time, out of those that already had to start. Arriving early counts as on time; passing the time plus the tolerance without starting does not.',
      viaje: 'Average between “On the way” and “Start task” in the visits of the period. It only counts those with the “On the way” mark, which is optional.',
      duracion: 'Average between “Start task” and closing in the visits of the period that are already closed.',
      vencidos: 'Open tickets right now that are past their deadline: the SLA of their specialty or, for a scheduled service, the scheduled time plus the tolerance. It does not depend on the chosen period.',
      tendenciaHora: 'Tickets received in each hour of the day; hover over or tap a bar to see its figure.',
      tendencia: 'Tickets received on each day of the period; hover over or tap a bar to see its figure.',
      impacto: 'How serious the failure is for the operation; the administration defines it.',
      especialidad: 'The six specialties with the most tickets received in the period.',
      estado: 'The status each ticket received in the period has now, not the one it had on arrival.',
    },
    vacio: 'There are no tickets in this period yet. Data shows up here as soon as they arrive.',
    vacioDia: { hoy: 'No tickets yet today. Data shows up here as soon as they arrive.', ayer: 'There were no tickets yesterday.' },
    pocosDatos: 'There is still little data in this period to show this analysis. Try the last 7 days or a wider period to see more complete results.',
    sinDato: 'No data',
  },
};

const COLOR_IMPACTO = { 'Crítico': 'bg-rose-500', Alto: 'bg-orange-500', Medio: 'bg-amber-400', Bajo: 'bg-slate-400' };

export default function SeccionEstadisticas({ idioma, cargando = false, tickets, especialidades, personal = [], ubicaciones = [], pestanaInicial = 'resumen', idTecnicoInicial = null, resaltarInicial = null, periodoInicial = null, toleranciaMin = 15, irAlTicket, irABandeja }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const ahora = useAhora();
  const fase = useEsqueleto(cargando); // esqueleto de carga (RD-066)
  const [periodo, setPeriodo] = useState(PERIODOS.includes(periodoInicial) ? periodoInicial : '30');
  // Rango elegido en el calendario cuando el periodo es «personalizado» (RD-067): { desde, hasta }, días incluidos.
  const [rango, setRango] = useState(null);
  const [pestana, setPestana] = useState(pestanaInicial);
  // Tipo de ticket (RD-101): solo se ofrece cuando la empresa tiene algún servicio en campo; sin servicios todo es «todos».
  const [tipo, setTipo] = useState('todos');
  const hayServicios = hayServiciosEnCampo(tickets);
  const tipoEfectivo = hayServicios && TIPOS_ESTADISTICAS.includes(tipo) ? tipo : 'todos';
  const delTipo = filtrarPorTipo(tickets, tipoEfectivo);
  // Técnico cuyo desempeño se está viendo (nace de Inicio o de pulsar un nombre en la tabla del equipo).
  const [idTecnico, setIdTecnico] = useState(idTecnicoInicial);
  // Cifra que llegó resaltada desde Inicio (p. ej. «Resolución media»): se apaga sola a los pocos segundos.
  const [resaltar, setResaltar] = useState(resaltarInicial);
  useEffect(() => {
    if (!resaltar) return undefined;
    const temporizador = setTimeout(() => setResaltar(null), 3500);
    return () => clearTimeout(temporizador);
  }, [resaltar]);
  // Hoy y Ayer son un solo día: el periodo termina el día de `ancla` y el gráfico pasa a horas.
  const personalizado = periodo === 'personalizado' && rango !== null;
  const unDia = periodo === 'hoy' || periodo === 'ayer' || (personalizado && diasDelRango(rango) === 1);
  const dias = personalizado ? diasDelRango(rango) : unDia ? 1 : Number(periodo);
  // El periodo termina el día de `ancla`: hoy, ayer o el último día del rango personalizado.
  const ancla = personalizado ? rango.hasta : periodo === 'ayer' ? ahora - MS_DIA : ahora;

  // Toda vista nueva (otra pestaña, el detalle de un técnico) se abre desde arriba, también al llegar desde Inicio (RD-067):
  // antes la pantalla saltaba a la tabla o al gráfico y se perdía el título.
  useSubirAlCambiar(`${pestana}:${idTecnico ?? ''}`);

  const delRango = delPeriodo(delTipo, dias, ancla);
  const serie = unDia ? serieHoraria(delRango, ancla) : serieDiaria(delRango, dias, ancla);
  const porImpacto = contarPor(delRango, (x) => x.Impacto);
  const porEstado = contarPor(delRango, (x) => x.Estado);
  const porEspecialidad = contarPor(delRango, (x) => x.Categoria_Nombre || t.sinEspecialidad);
  const asignacion = minutosMediosHastaAsignar(delRango);
  const resolucion = minutosMediosDeResolucion(delRango);
  const vencidos = delTipo.filter((x) => plazoVencido(x, especialidades, ahora, toleranciaMin)).length;
  // Las visitas se miden por su hora programada, no por cuándo se crearon (RD-101); solo se calculan para la vista «En campo».
  const visitas = tipoEfectivo === 'campo' ? resumenDeVisitas(visitasDelPeriodo(delTipo, dias, ancla), ahora, toleranciaMin) : null;
  const nota = hayServicios && tipoEfectivo === 'todos' ? ` ${t.info.sinServicios}` : '';

  // «Hoy» es un día a medias: compararlo con el día anterior completo sería engañoso, así que no se compara.
  const previo = periodo === 'hoy' ? null : delPeriodoAnterior(delTipo, dias, ancla).length;
  const maximoDia = Math.max(0, ...serie.map((d) => d.total));
  const pocosDatos = delRango.length > 0 && delRango.length < MINIMO_DATOS && periodo !== '90';
  const resumenSerie = (
    <p className="shrink-0 text-xs font-semibold text-slate-500">
      {unDia ? t.promedioHora : t.promedio} <span className="font-bold tabular-nums text-slate-900">{(delRango.length / (unDia ? 24 : dias)).toFixed(1)}</span>
      <span className="mx-2 text-slate-300">|</span>
      {unDia ? t.maximoHora : t.maximo} <span className="font-bold tabular-nums text-slate-900">{maximoDia}</span>
    </p>
  );

  return (
    <div className="flex flex-1 flex-col space-y-4">
      <EncabezadoSeccion
        titulo={t.titulo}
        descripcion={t.descripcion}
        accion={(
          <div className="flex flex-wrap items-end gap-3">
            {hayServicios && (
              <div className="w-44">
                <p className="mb-1 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.tipo}</p>
                <Desplegable
                  variante="filtro"
                  className="w-full"
                  ariaLabel={t.tipo}
                  valor={tipoEfectivo}
                  onChange={setTipo}
                  opciones={TIPOS_ESTADISTICAS.map((v) => ({ valor: v, etiqueta: t.tipos[v] }))}
                  resaltado={tipoEfectivo !== 'todos'}
                />
              </div>
            )}
            <div className="w-52">
              <p className="mb-1 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.periodo}</p>
              <SelectorPeriodo
                idioma={idioma}
                ahora={ahora}
                ariaLabel={t.periodo}
                valor={periodo}
                rango={rango}
                maximoDias={MAXIMO_DIAS_ESTADISTICAS}
                opciones={PERIODOS.map((d) => ({ valor: d, etiqueta: t.dias(d) }))}
                onChange={setPeriodo}
                alElegirRango={(elegido) => { setRango(elegido); setPeriodo('personalizado'); }}
              />
            </div>
          </div>
        )}
      >
        <PestanasSeccion
          ariaLabel={t.pestanasAria}
          activa={pestana}
          onCambiar={setPestana}
          pestanas={[
            { clave: 'resumen', etiqueta: t.pestanas.resumen, icono: BarChart3 },
            { clave: 'equipo', etiqueta: t.pestanas.equipo, icono: Users },
          ]}
        />
      </EncabezadoSeccion>

      <ConEsqueleto fase={fase} idioma={idioma} esqueleto={<EsqueletoEstadisticas variante={pestana} />} className="space-y-4">
      <CambioSuave clave={pestana} className="space-y-4">
      {pestana === 'equipo' ? (
        <DesempenoEquipo idioma={idioma} tickets={delTipo} tipo={tipoEfectivo} personal={personal} especialidades={especialidades} ubicaciones={ubicaciones} periodo={periodo} rango={personalizado ? rango : null} dias={dias} ahora={ahora} ancla={ancla} toleranciaMin={toleranciaMin} idTecnico={idTecnico} alElegirTecnico={setIdTecnico} irAlTicket={irAlTicket} irABandeja={irABandeja} />
      ) : (
        <>

          <FranjaKpi items={visitas ? [
            { icono: Inbox, etiqueta: t.recibidos, valor: delRango.length, detalle: previo === null ? t.recibidosHoy : t.contexto(delRango.length, previo), tono: 'cian', ...(previo === null ? {} : { info: t.info.recibidos, etiquetaInfo: t.queEs(t.recibidos) }) },
            { icono: CheckCircle2, etiqueta: t.cerrados, valor: delRango.filter((x) => x.Estado === 'Cerrado').length, detalle: t.cerradosDetalle, tono: 'ok', info: t.info.cerrados, etiquetaInfo: t.queEs(t.cerrados) },
            { icono: CalendarCheck, etiqueta: t.puntualidad, valor: visitas.puntualidad.porcentaje ?? '—', formato: (n) => t.porcentaje(Math.round(n)), detalle: t.puntualidadDetalle(visitas.puntualidad.puntuales, visitas.puntualidad.total), info: t.info.puntualidad, etiquetaInfo: t.queEs(t.puntualidad) },
            { icono: Route, etiqueta: t.viaje, valor: visitas.viajeMin ?? '—', formato: formatearMinutos, detalle: t.viajeDetalle, info: t.info.viaje, etiquetaInfo: t.queEs(t.viaje) },
            { icono: Hourglass, etiqueta: t.duracion, valor: visitas.duracionMin ?? '—', formato: formatearMinutos, detalle: t.duracionDetalle, info: t.info.duracion, etiquetaInfo: t.queEs(t.duracion) },
            { icono: Clock, etiqueta: t.vencidos, valor: vencidos, detalle: t.vencidosDetalle, tono: vencidos > 0 ? 'critico' : 'neutro', info: t.info.vencidos, etiquetaInfo: t.queEs(t.vencidos) },
          ] : [
            { icono: Inbox, etiqueta: t.recibidos, valor: delRango.length, detalle: previo === null ? t.recibidosHoy : t.contexto(delRango.length, previo), tono: 'cian', ...(previo === null ? {} : { info: t.info.recibidos, etiquetaInfo: t.queEs(t.recibidos) }) },
            { icono: CheckCircle2, etiqueta: t.cerrados, valor: delRango.filter((x) => x.Estado === 'Cerrado').length, detalle: t.cerradosDetalle, tono: 'ok', info: t.info.cerrados, etiquetaInfo: t.queEs(t.cerrados) },
            { icono: Ban, etiqueta: t.cancelados, valor: delRango.filter((x) => x.Estado === 'Cancelado').length, detalle: t.canceladosDetalle },
            { icono: UserCheck, etiqueta: t.asignacion, valor: asignacion ?? '—', formato: formatearMinutos, detalle: t.asignacionDetalle, info: `${t.info.asignacion}${nota}`, etiquetaInfo: t.queEs(t.asignacion) },
            { icono: Timer, etiqueta: t.resolucion, valor: resolucion ?? '—', formato: formatearMinutos, detalle: t.resolucionDetalle, resaltado: resaltar === 'resolucion', info: `${t.info.resolucion}${nota}`, etiquetaInfo: t.queEs(t.resolucion) },
            { icono: Clock, etiqueta: t.vencidos, valor: vencidos, detalle: t.vencidosDetalle, tono: vencidos > 0 ? 'critico' : 'neutro', info: t.info.vencidos, etiquetaInfo: t.queEs(t.vencidos) },
          ]} />

          {delRango.length === 0 ? (
            <EstadoVacio icono={BarChart3} texto={unDia && t.vacioDia[periodo] ? t.vacioDia[periodo] : t.vacio} />
          ) : (
            <div key={`${periodo}-${rango?.desde ?? ''}-${rango?.hasta ?? ''}`} className="fx-cambio grid grid-cols-1 gap-4 lg:grid-cols-3">
              {pocosDatos && (
                <p role="status" className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-100/70 px-4 py-3 text-sm font-medium leading-snug text-slate-600 lg:col-span-3">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />{t.pocosDatos}
                </p>
              )}
              <TarjetaPanel className="lg:col-span-2" titulo={unDia ? t.tendenciaHora : t.tendencia} info={unDia ? t.info.tendenciaHora : t.info.tendencia} etiquetaInfo={t.queEs(unDia ? t.tendenciaHora : t.tendencia)} accion={resumenSerie}>
                <GraficoDiario serie={serie} idioma={idioma} porHora={unDia} resumenAccesible={t.accesible(periodo, delRango.length, personalizado ? ventanaRango(rango, idioma, ahora) : '')} />
              </TarjetaPanel>
              <TarjetaPanel titulo={t.impacto} info={t.info.impacto} etiquetaInfo={t.queEs(t.impacto)}>
                <BarrasHorizontales filas={IMPACTOS.map((i) => ({
                  clave: i, etiqueta: t.impactos[i], color: COLOR_IMPACTO[i], valor: porImpacto.find((p) => p.clave === i)?.total ?? 0,
                }))} />
              </TarjetaPanel>
              <TarjetaPanel className="lg:col-span-2" titulo={t.especialidad} info={t.info.especialidad} etiquetaInfo={t.queEs(t.especialidad)}>
                <BarrasHorizontales columnas={2} filas={porEspecialidad.slice(0, 6).map((p) => ({ clave: p.clave, etiqueta: p.clave, valor: p.total }))} />
              </TarjetaPanel>
              <TarjetaPanel titulo={t.estado} info={t.info.estado} etiquetaInfo={t.queEs(t.estado)}>
                <BarrasHorizontales color="bg-slate-500" filas={porEstado.map((p) => ({ clave: p.clave, etiqueta: t.estados[p.clave] ?? p.clave, valor: p.total }))} />
              </TarjetaPanel>
              {/* Reincidencia (RD-107): solo trabajo en sedes con etiqueta; un servicio en campo no tiene un activo propio. */}
              {tipoEfectivo !== 'campo' && <BloqueReincidencia idioma={idioma} tickets={delRango} ubicaciones={ubicaciones} dias={dias} ahora={ahora} />}
            </div>
          )}
        </>
      )}
      </CambioSuave>
      </ConEsqueleto>
    </div>
  );
}
