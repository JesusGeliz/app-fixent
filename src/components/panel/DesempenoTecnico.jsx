import { useState } from 'react';
import { ArrowLeft, Ban, CalendarCheck, CheckCircle2, Clock, Inbox, PlayCircle, Timer, UserCheck } from 'lucide-react';
import { EstadoVacio, FranjaKpi, PeriodoTitulo, TarjetaPanel } from './PiezasAnalitica';
import { etiquetaRango, ventanaRango } from '../../utils/rangoPersonalizado';
import CambioSuave from './CambioSuave';
import ControlOrden from './ControlOrden';
import { CLASE_BOTON_SECUNDARIO } from './estilosBoton';
import { codigoTicket } from '../../utils/idCorto';
import { ubicacionDeTicket } from '../../utils/ubicacionTicket';
import { desdeCuandoEspera, formatearMinutos } from '../../utils/metricasTickets';


const mayuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

const TEXTOS = {
  es: {
    volver: 'Volver al equipo', periodo: { hoy: 'Hoy', ayer: 'Ayer', 7: 'Últimos 7 días', 30: 'Últimos 30 días', 90: 'Últimos 90 días' }, ventana: { hoy: 'hoy', ayer: 'ayer', 7: 'en los últimos 7 días', 30: 'en los últimos 30 días', 90: 'en los últimos 90 días' }, sinEspecialidad: 'Sin especialidad',
    asignados: 'Asignados', asignadosDetalle: 'Tickets del periodo', abiertos: 'Abiertos ahora', enCurso: (n) => `${n} en curso`, sinCurso: 'Ninguno en curso',
    bloqueados: 'Bloqueados', bloqueadosDetalle: 'Esperan una decisión', cerrados: 'Cerrados', cerradosDetalle: 'En el periodo',
    iniciar: 'Tiempo hasta iniciar', iniciarDetalle: 'Desde que se asigna hasta que el técnico empieza', resolucion: 'Resolución media', resolucionDetalle: 'Del ticket al cierre',
    titulo: 'Desempeño de', resumen: 'Resumen del periodo', abiertosTitulo: 'Tickets abiertos a su cargo', sinAbiertos: 'No tiene tickets abiertos ahora.', espera: 'Espera',
    inactivo: 'Inactivo',
    // Puntualidad de las visitas (RD-101): solo cuando la empresa tiene servicios en campo.
    visitasTitulo: 'Puntualidad de las visitas', porcentaje: (n) => `${n} %`,
    puntualidad: 'Puntualidad', puntualidadDetalle: (aTiempo, total) => (total === 0 ? 'Sin visitas con hora en el periodo' : `${aTiempo} de ${total} ${total === 1 ? 'visita' : 'visitas'} a tiempo`),
    aTiempo: 'A tiempo', aTiempoDetalle: 'En su hora o antes', tarde: 'Tarde', tardeDetalle: 'Después de la tolerancia', sinIniciar: 'Sin iniciar', sinIniciarDetalle: 'Ya pasó su hora',
    // A lo sumo tres frases cortas (RD-065).
    frase: ({ ventana, asignados, pct, abiertos, bloqueados, cerrados }) => {
      if (asignados === 0 && abiertos === 0) return [`${mayuscula(ventana)} no tuvo tickets asignados.`];
      const abiertosFrase = abiertos > 0 ? `${abiertos} ${abiertos === 1 ? 'sigue abierto' : 'siguen abiertos'} ahora${bloqueados > 0 ? `, ${bloqueados} ${bloqueados === 1 ? 'bloqueado' : 'bloqueados'}` : ''}.` : 'Ninguno sigue abierto.';
      return [
        `${mayuscula(ventana)} tuvo ${asignados} ${asignados === 1 ? 'ticket asignado' : 'tickets asignados'}${asignados > 0 ? ` (${pct} % del equipo)` : ''}.`,
        abiertosFrase,
        cerrados > 0 ? `${cerrados} ${cerrados === 1 ? 'cerrado' : 'cerrados'}.` : 'Sin cierres registrados.',
      ];
    },
  },
  en: {
    volver: 'Back to the team', periodo: { hoy: 'Today', ayer: 'Yesterday', 7: 'Last 7 days', 30: 'Last 30 days', 90: 'Last 90 days' }, ventana: { hoy: 'today', ayer: 'yesterday', 7: 'in the last 7 days', 30: 'in the last 30 days', 90: 'in the last 90 days' }, sinEspecialidad: 'No specialty',
    asignados: 'Assigned', asignadosDetalle: 'Tickets in the period', abiertos: 'Open now', enCurso: (n) => `${n} in progress`, sinCurso: 'None in progress',
    bloqueados: 'Blocked', bloqueadosDetalle: 'Waiting for a decision', cerrados: 'Closed', cerradosDetalle: 'In the period',
    iniciar: 'Time to start', iniciarDetalle: 'From assignment until the technician starts', resolucion: 'Avg. resolution', resolucionDetalle: 'Ticket to closing',
    titulo: 'Performance of', resumen: 'Summary of the period', abiertosTitulo: 'Open tickets in their charge', sinAbiertos: 'No open tickets right now.', espera: 'Waiting',
    inactivo: 'Inactive',
    visitasTitulo: 'Punctuality of the visits', porcentaje: (n) => `${n}%`,
    puntualidad: 'Punctuality', puntualidadDetalle: (aTiempo, total) => (total === 0 ? 'No visits with a set time in the period' : `${aTiempo} of ${total} ${total === 1 ? 'visit' : 'visits'} on time`),
    aTiempo: 'On time', aTiempoDetalle: 'At their time or early', tarde: 'Late', tardeDetalle: 'After the tolerance', sinIniciar: 'Not started', sinIniciarDetalle: 'Their time has passed',
    frase: ({ ventana, asignados, pct, abiertos, bloqueados, cerrados }) => {
      if (asignados === 0 && abiertos === 0) return [`No tickets were assigned ${ventana}.`];
      return [
        `${mayuscula(ventana)}: ${asignados} ${asignados === 1 ? 'ticket' : 'tickets'} assigned${asignados > 0 ? ` (${pct}% of the team)` : ''}.`,
        abiertos > 0 ? `${abiertos} still open${bloqueados > 0 ? `, ${bloqueados} blocked` : ''}.` : 'None still open.',
        cerrados > 0 ? `${cerrados} closed.` : 'No closings recorded.',
      ];
    },
  },
};

/**
 * Desempeño de UN técnico dentro de Estadísticas: cifras del periodo, una lectura en una frase y sus tickets
 * abiertos. Todo sale de los tickets reales; lo que aún no se puede medir se muestra como «—».
 */
export default function DesempenoTecnico({ idioma, fila, conServicios = false, periodo, rango = null, ahora, tickets, ubicaciones, volver, irAlTicket }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  // Con el periodo «Personalizado» el título y la frase nombran las fechas elegidas (RD-067).
  const etiquetaPeriodo = periodo === 'personalizado' && rango ? etiquetaRango(rango, idioma, ahora) : t.periodo[periodo];
  const ventana = periodo === 'personalizado' && rango ? ventanaRango(rango, idioma, ahora) : t.ventana[periodo];
  // Es una cola de trabajo (RD-067): por defecto el más antiguo primero, que es el que más lleva esperando. El control para
  // invertirlo está siempre a la vista (con dos o más tickets).
  const [orden, setOrden] = useState('antiguo');
  const abiertos = tickets
    .filter((x) => x.ID_Tecnico === fila.id && (x.Estado === 'Abierto' || x.Estado === 'En Progreso'))
    .sort((a, b) => (orden === 'antiguo' ? desdeCuandoEspera(a) - desdeCuandoEspera(b) : desdeCuandoEspera(b) - desdeCuandoEspera(a)));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900">
            <span className="fx-texto">{t.titulo} {fila.nombre}<PeriodoTitulo className="text-sm">{etiquetaPeriodo}</PeriodoTitulo></span>
            {!fila.activo && <span className="shrink-0 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500">{t.inactivo}</span>}
          </p>
          <p className="text-xs font-semibold text-slate-500">{fila.especialidad || t.sinEspecialidad}</p>
        </div>
        <button type="button" onClick={volver} className={`${CLASE_BOTON_SECUNDARIO} !px-3 !py-1.5 !text-xs`}><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />{t.volver}</button>
      </div>

      <FranjaKpi items={[
        { icono: UserCheck, etiqueta: t.asignados, valor: fila.asignados, detalle: t.asignadosDetalle, tono: 'cian' },
        { icono: Inbox, etiqueta: t.abiertos, valor: fila.abiertos, detalle: fila.enCurso > 0 ? t.enCurso(fila.enCurso) : t.sinCurso },
        { icono: Ban, etiqueta: t.bloqueados, valor: fila.bloqueados, detalle: t.bloqueadosDetalle, tono: fila.bloqueados > 0 ? 'critico' : 'neutro' },
        { icono: CheckCircle2, etiqueta: t.cerrados, valor: fila.cerrados, detalle: t.cerradosDetalle, tono: 'ok' },
        { icono: PlayCircle, etiqueta: t.iniciar, valor: fila.minutosHastaIniciar ?? '—', formato: formatearMinutos, detalle: t.iniciarDetalle },
        { icono: Timer, etiqueta: t.resolucion, valor: fila.minutosResolucion ?? '—', formato: formatearMinutos, detalle: t.resolucionDetalle },
      ]} />

      {conServicios && (
        <div className="space-y-2">
          <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.visitasTitulo}</p>
          <FranjaKpi items={[
            { icono: CalendarCheck, etiqueta: t.puntualidad, valor: fila.puntualidad.porcentaje ?? '—', formato: (n) => t.porcentaje(Math.round(n)), detalle: t.puntualidadDetalle(fila.puntualidad.puntuales, fila.puntualidad.total), tono: 'cian' },
            { icono: CheckCircle2, etiqueta: t.aTiempo, valor: fila.puntualidad.puntuales, detalle: t.aTiempoDetalle },
            { icono: Clock, etiqueta: t.tarde, valor: fila.puntualidad.tarde, detalle: t.tardeDetalle },
            { icono: Ban, etiqueta: t.sinIniciar, valor: fila.puntualidad.sinLlegar, detalle: t.sinIniciarDetalle, tono: fila.puntualidad.sinLlegar > 0 ? 'critico' : 'neutro' },
          ]} />
        </div>
      )}

      <TarjetaPanel titulo={t.resumen}>
        <p className="text-sm font-medium leading-snug text-slate-700">{t.frase({ ventana, asignados: fila.asignados, pct: Math.round(fila.participacion * 100), abiertos: fila.abiertos, bloqueados: fila.bloqueados, cerrados: fila.cerrados }).join(' ')}</p>
      </TarjetaPanel>

      <TarjetaPanel titulo={t.abiertosTitulo} accion={abiertos.length > 1 ? <ControlOrden orden={orden} alCambiar={setOrden} idioma={idioma} /> : null}>
        {abiertos.length === 0 ? (
          <EstadoVacio icono={CheckCircle2} texto={t.sinAbiertos} />
        ) : (
          <CambioSuave clave={orden}>
            <ul data-lista className="space-y-2">
              {abiertos.map((ticket) => {
                const ubicacion = ubicacionDeTicket(ticket, ubicaciones);
                return (
                  <li key={ticket.id}>
                    <button type="button" data-fila onClick={() => irAlTicket(ticket.id)} className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
                      <span className="min-w-0 flex-1">
                        <span className="block fx-texto text-sm font-bold text-slate-900">{ubicacion?.Equipo ?? ticket.Titulo_Autogenerado}</span>
                        <span className="block fx-texto text-xs font-medium text-slate-500">{codigoTicket(ticket)}{ticket.Suspension_Tipo ? ` · ${ticket.Suspension_Tipo === 'BLOQUEO' ? (idioma === 'es' ? 'Bloqueado' : 'Blocked') : (idioma === 'es' ? 'En pausa' : 'Paused')}` : ''}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">{t.espera}</span>
                        <span className="flex items-center gap-1 whitespace-nowrap text-sm font-bold tabular-nums text-slate-800"><Clock className="h-3 w-3 text-slate-400" aria-hidden="true" />{desdeCuandoEspera(ticket) > ahora ? '—' : formatearMinutos((ahora - desdeCuandoEspera(ticket)) / 60000)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </CambioSuave>
        )}
      </TarjetaPanel>
    </div>
  );
}
