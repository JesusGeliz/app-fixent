import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Inbox, PlusCircle } from 'lucide-react';
import EncabezadoSeccion from './EncabezadoSeccion';
import BotonIcono from './BotonIcono';
import CambioSuave from './CambioSuave';
import ConEsqueleto, { Bloque, EsqueletoLista } from './Esqueletos';
import { EstadoVacio } from './PiezasAnalitica';
import { CLASE_BOTON_PRIMARIO, CLASE_BOTON_SECUNDARIO } from './estilosBoton';
import { VistaDia, VistaSemana } from './agenda/VistasAgenda';
import { FiltroLista } from '../FiltrosLista';
import { useAhora } from '../../hooks/useAhora';
import { useEsqueleto } from '../../hooks/useEsqueleto';
import { armarAgenda, desplazarAncla, inicioDeDiaLocal, inicioDeSemanaLocal } from '../../utils/agendaServicios';

// Agenda de servicios en campo (RD-099): qué visitas tiene cada técnico, por día o por semana. Solo la ve la administración y
// solo mientras «Servicios en campo» está activo en Configuración. Lee los mismos tickets que ya recibe el Panel: no abre
// ningún listener nuevo, así que no suma lecturas a la cuota de Firestore.

const TEXTOS = {
  es: {
    titulo: 'Agenda', descripcion: 'Servicios en campo programados por técnico.',
    vistas: 'Vista de la agenda', dia: 'Día', semana: 'Semana',
    anterior: { dia: 'Día anterior', semana: 'Semana anterior' }, siguiente: { dia: 'Día siguiente', semana: 'Semana siguiente' }, hoy: 'Hoy',
    especialidad: 'Especialidad', todas: 'Todas las especialidades',
    ayudaFiltro: 'Se muestran los técnicos de esta especialidad con todos sus servicios, también los de otra especialidad, para saber si están libres.',
    resumen: (n, vencidos) => `${n} ${n === 1 ? 'servicio' : 'servicios'}${vencidos > 0 ? ` · ${vencidos} con la hora vencida` : ''}`,
    vacio: 'No hay servicios programados en este periodo. Crea uno desde Nuevo ticket.', nuevo: 'Nuevo ticket',
    sinHora: (n) => `${n} ${n === 1 ? 'servicio abierto no tiene hora programada y no aparece' : 'servicios abiertos no tienen hora programada y no aparecen'} aquí. ${n === 1 ? 'Lo' : 'Los'} encuentras en Bandejas de tickets.`,
    verBandejas: 'Ir a Bandejas',
  },
  en: {
    titulo: 'Agenda', descripcion: 'Field services scheduled by technician.',
    vistas: 'Agenda view', dia: 'Day', semana: 'Week',
    anterior: { dia: 'Previous day', semana: 'Previous week' }, siguiente: { dia: 'Next day', semana: 'Next week' }, hoy: 'Today',
    especialidad: 'Specialty', todas: 'All specialties',
    ayudaFiltro: 'Shows the technicians of this specialty with all of their services, including those of another specialty, so you can tell whether they are free.',
    resumen: (n, vencidos) => `${n} ${n === 1 ? 'service' : 'services'}${vencidos > 0 ? ` · ${vencidos} past their time` : ''}`,
    vacio: 'There are no scheduled services in this period. Create one from New ticket.', nuevo: 'New ticket',
    sinHora: (n) => `${n} open ${n === 1 ? 'service has' : 'services have'} no scheduled time and ${n === 1 ? 'does' : 'do'} not appear here. Find ${n === 1 ? 'it' : 'them'} in Ticket inboxes.`,
    verBandejas: 'Go to Inboxes',
  },
};

const MODOS = ['dia', 'semana'];
const localDe = (idioma) => (idioma === 'es' ? 'es-CO' : 'en-US');

const conInicialMayuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** Texto del periodo que se mira: «Martes, 24 de noviembre de 2026» o «23 a 29 de nov de 2026». Solo la primera letra va en mayúscula. */
const etiquetaDePeriodo = (rango, idioma) => {
  if (rango.modo === 'dia') {
    return conInicialMayuscula(new Intl.DateTimeFormat(localDe(idioma), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(rango.desde)));
  }
  const ultimo = rango.dias[rango.dias.length - 1].desde;
  return new Intl.DateTimeFormat(localDe(idioma), { day: 'numeric', month: 'short', year: 'numeric' }).formatRange(new Date(rango.desde), new Date(ultimo));
};

export default function SeccionAgenda({
  idioma, cargando = false, tickets, personal, especialidades, toleranciaMin, irASeccion, irABandeja, alAbrirTicket,
}) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const ahora = useAhora();
  const fase = useEsqueleto(cargando);
  const [modo, setModo] = useState('dia');
  const [ancla, setAncla] = useState(() => inicioDeDiaLocal(Date.now()));
  const [idEspecialidad, setIdEspecialidad] = useState('');

  const activas = especialidades.filter((esp) => (esp.estado || 'Activa') === 'Activa').sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
  // Una especialidad que ya no existe deja de filtrar en lugar de dejar la agenda vacía sin explicación.
  const especialidad = activas.find((esp) => esp.id === idEspecialidad) ?? null;
  const agenda = armarAgenda({ tickets, personal, modo, ancla, especialidad: especialidad ? { id: especialidad.id, nombre: especialidad.nombre } : null, ahora, toleranciaMin });
  const hoy = inicioDeDiaLocal(ahora);
  const estaEnHoy = modo === 'semana' ? agenda.rango.desde === inicioDeSemanaLocal(hoy) : agenda.rango.desde === hoy;

  return (
    <div className="flex flex-1 flex-col space-y-4">
      <EncabezadoSeccion
        titulo={t.titulo}
        descripcion={t.descripcion}
        accion={agenda.total > 0 ? <button type="button" onClick={() => irASeccion('nuevo')} className={`${CLASE_BOTON_SECUNDARIO} !px-3 !py-1.5 !text-xs`}><PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />{t.nuevo}</button> : null}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pb-3">
          <div role="group" aria-label={t.vistas} className="flex flex-wrap gap-2">
            {MODOS.map((valor) => (
              <button
                key={valor}
                type="button"
                aria-pressed={modo === valor}
                onClick={() => setModo(valor)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${modo === valor ? 'border-cyan-500 bg-cyan-50 text-cyan-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'}`}
              >
                {t[valor]}
              </button>
            ))}
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <BotonIcono etiqueta={t.anterior[modo]} onClick={() => setAncla(desplazarAncla(modo, ancla, -1))} className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:bg-slate-50">
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </BotonIcono>
            <p className="min-w-0 fx-texto text-sm font-bold text-slate-900" aria-live="polite">{etiquetaDePeriodo(agenda.rango, idioma)}</p>
            <BotonIcono etiqueta={t.siguiente[modo]} onClick={() => setAncla(desplazarAncla(modo, ancla, 1))} className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:bg-slate-50">
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </BotonIcono>
            <button type="button" disabled={estaEnHoy} onClick={() => setAncla(hoy)} className={`${CLASE_BOTON_SECUNDARIO} !px-3 !py-1.5 !text-xs disabled:cursor-not-allowed disabled:opacity-50`}>{t.hoy}</button>
          </div>
        </div>
      </EncabezadoSeccion>

      <ConEsqueleto fase={fase} idioma={idioma} esqueleto={<><Bloque className="mb-4 h-10 w-64 max-w-full rounded-full" /><EsqueletoLista filas={3} alto="tarjeta" /></>} className="flex flex-1 flex-col">
        <div className="flex flex-1 flex-col space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
            <div className="w-full max-w-xs">
              <FiltroLista
                etiqueta={t.especialidad}
                valor={especialidad?.id ?? ''}
                onChange={setIdEspecialidad}
                opciones={[{ valor: '', etiqueta: t.todas }, ...activas.map((esp) => ({ valor: esp.id, etiqueta: esp.nombre }))]}
              />
            </div>
            {agenda.total > 0 && <p className="pb-2.5 text-xs font-semibold text-slate-500" aria-live="polite">{t.resumen(agenda.total, agenda.vencidas)}</p>}
          </div>
          {especialidad && <p className="max-w-3xl text-xs font-medium text-slate-500">{t.ayudaFiltro}</p>}

          {agenda.sinHora > 0 && (
            <div role="status" className="flex max-w-5xl flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
              <p className="min-w-0">{t.sinHora(agenda.sinHora)}</p>
              <button type="button" onClick={() => irABandeja({ filtro: 'todos', estado: 'activos' })} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-bold text-amber-900 transition-colors hover:bg-amber-100">
                <Inbox className="h-3.5 w-3.5" aria-hidden="true" />{t.verBandejas}
              </button>
            </div>
          )}

          <CambioSuave clave={`${modo}:${ancla}:${especialidad?.id ?? ''}`} className="flex flex-1 flex-col space-y-4">
            {agenda.total === 0 ? (
              <div className="flex max-w-5xl flex-1 flex-col gap-3">
                <EstadoVacio icono={CalendarDays} texto={t.vacio} />
                <button type="button" onClick={() => irASeccion('nuevo')} className={`${CLASE_BOTON_PRIMARIO} self-center`}><PlusCircle className="h-4 w-4" aria-hidden="true" />{t.nuevo}</button>
              </div>
            ) : modo === 'semana' ? (
              <VistaSemana filas={agenda.filas} rango={agenda.rango} hoy={hoy} idioma={idioma} especialidades={especialidades} alAbrir={alAbrirTicket} />
            ) : (
              <VistaDia filas={agenda.filas} idioma={idioma} especialidades={especialidades} alAbrir={alAbrirTicket} />
            )}
          </CambioSuave>
        </div>
      </ConEsqueleto>
    </div>
  );
}
