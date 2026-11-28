import { BarChart3, CheckCircle2, Inbox, PlayCircle, Timer } from 'lucide-react';
import { FranjaKpi } from '../PiezasAnalitica';
import Desplegable from '../../Desplegable';
import { formatearMinutos, rangoDeDia, resumenDelDia } from '../../../utils/metricasTickets';

const TEXTOS = {
  es: {
    resumen: 'Resumen del día', selector: 'Día que se muestra', hoy: 'Hoy', ayer: 'Ayer', masPeriodos: 'Más periodos en Estadísticas',
    abiertos: 'Abiertos', enProgreso: 'En progreso', cerrados: 'Cerrados', resolucion: 'Resolución media',
    resolucionInfo: 'Promedio del tiempo que pasa entre que se crea un ticket y se cierra, solo de los cerrados en el día elegido.', comoSeCalcula: 'Cómo se calcula',
    detalle: {
      abiertos: { hoy: 'Tickets esperando atención', ayer: 'Esperaban atención ayer' },
      enProgreso: { hoy: 'Con un técnico trabajando', ayer: 'Con técnico trabajando ayer' },
      cerrados: { hoy: 'Terminados desde las 0 horas', ayer: 'Terminados ayer' },
      resolucion: { hoy: 'Del ticket al cierre', ayer: 'Del ticket al cierre, ayer' },
    },
  },
  en: {
    resumen: 'Daily summary', selector: 'Day shown', hoy: 'Today', ayer: 'Yesterday', masPeriodos: 'More periods in Analytics',
    abiertos: 'Open', enProgreso: 'In progress', cerrados: 'Closed', resolucion: 'Avg. resolution',
    resolucionInfo: 'Average time between a ticket being created and closed, only for tickets closed on the chosen day.', comoSeCalcula: 'How it is calculated',
    detalle: {
      abiertos: { hoy: 'Tickets waiting for attention', ayer: 'Were waiting for attention yesterday' },
      enProgreso: { hoy: 'A technician is working on them', ayer: 'A technician worked on them yesterday' },
      cerrados: { hoy: 'Finished since 00:00', ayer: 'Finished yesterday' },
      resolucion: { hoy: 'Ticket to closing', ayer: 'Ticket to closing, yesterday' },
    },
  },
};

/** «domingo 22 de noviembre» del día elegido; solo lleva el año si es de otro año distinto al actual (RD-063). Lo exportado siempre lleva año. */
const fechaDelDia = (dia, ahora, idioma) => {
  const { desde } = rangoDeDia(dia, ahora);
  const otroAnio = new Date(desde).getFullYear() !== new Date(ahora).getFullYear();
  const opciones = { weekday: 'long', day: 'numeric', month: 'long', ...(otroAnio ? { year: 'numeric' } : {}) };
  const texto = new Intl.DateTimeFormat(idioma === 'en' ? 'en-US' : 'es-CO', opciones).format(desde);
  return idioma === 'en' ? texto : texto.replace(',', '');
};

/**
 * Fotografía del día bajo el saludo, con el diseño de las tarjetas de Estadísticas: abiertos, en progreso,
 * cerrados y resolución media. «Hoy ▾ · domingo 22 de noviembre» es el selector del día de TODO Inicio (salvo
 * «Requieren atención ahora», que siempre es el presente): Hoy o Ayer, y un atajo a Estadísticas para otros periodos.
 * Cada tarjeta lleva a la Bandeja ya filtrada con el mismo criterio con el que se contó (o a Estadísticas).
 * La tarjeta de satisfacción (CSAT) aparecerá aquí cuando existan encuestas respondidas (Módulo 4).
 */
export default function TarjetasCifras({ idioma, tickets, ahora, dia, alCambiarDia, alBandeja, alEstadisticas }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const cifras = resumenDelDia(tickets, dia, ahora);
  const sufijoEstado = dia === 'ayer' ? 'Ayer' : '';
  return (
    <section aria-label={t.resumen}>
      <div className="mb-2 flex items-center gap-2 px-1">
        <Desplegable
          variante="titulo"
          anchoLista={290}
          ariaLabel={t.selector}
          valor={dia}
          onChange={alCambiarDia}
          opciones={[
            { valor: 'hoy', etiqueta: t.hoy },
            { valor: 'ayer', etiqueta: t.ayer },
            { valor: 'estadisticas', etiqueta: t.masPeriodos, icono: BarChart3, alElegir: () => alEstadisticas({}) },
          ]}
        />
        <h2 className="text-sm font-semibold text-slate-500"><span aria-hidden="true">· </span>{fechaDelDia(dia, ahora, idioma)}</h2>
      </div>
      <FranjaKpi
        grande
        items={[
          { icono: Inbox, etiqueta: t.abiertos, valor: cifras.abiertos, detalle: t.detalle.abiertos[dia], tono: 'cian', onClick: () => alBandeja({ filtro: 'todos', estado: `abiertos${sufijoEstado}` }) },
          { icono: PlayCircle, etiqueta: t.enProgreso, valor: cifras.enProgreso, detalle: t.detalle.enProgreso[dia], tono: 'cian', onClick: () => alBandeja({ filtro: 'todos', estado: `enprogreso${sufijoEstado}` }) },
          { icono: CheckCircle2, etiqueta: t.cerrados, valor: cifras.cerrados, detalle: t.detalle.cerrados[dia], tono: 'cian', onClick: () => alBandeja({ filtro: 'cerrados', estado: dia === 'ayer' ? 'cerradosAyer' : 'cerradosHoy' }) },
          { icono: Timer, etiqueta: t.resolucion, valor: cifras.minutosResolucion ?? '—', formato: formatearMinutos, detalle: t.detalle.resolucion[dia], tono: 'cian', info: t.resolucionInfo, etiquetaInfo: t.comoSeCalcula, onClick: () => alEstadisticas({ resaltar: 'resolucion', periodo: dia }) },
        ]}
      />
    </section>
  );
}
