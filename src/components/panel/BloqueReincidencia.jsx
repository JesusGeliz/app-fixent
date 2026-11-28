import { Repeat, ShieldCheck } from 'lucide-react';
import { BarrasHorizontales, EstadoVacio, TarjetaPanel } from './PiezasAnalitica';
import AlEntrar from './AlEntrar';
import { CeldaLista, FilaLista, TablaLista } from '../ListaTabla';
import { analizarReincidencia, ACTIVOS_EN_BLOQUE, MINIMO_FALLAS_REPETIDAS, VENTANA_REINCIDENCIA_DIAS } from '../../utils/reincidencia';
import { formatearMinutos } from '../../utils/metricasTickets';
import { codigoUbicacion } from '../../utils/ubicacionTicket';

// Reincidencia dentro de Estadísticas (RD-107): activos con fallas repetidas y repetición por especialidad. Las dos tarjetas
// se colocan en la cuadrícula de la pestaña Resumen (2 + 1 columnas), como el resto de sus gráficos.
const TEXTOS = {
  es: {
    titulo: 'Activos con fallas repetidas',
    info: `Activos con etiqueta QR que tuvieron ${MINIMO_FALLAS_REPETIDAS} o más tickets en el periodo, sin contar los cancelados. Los tickets sin etiqueta y los servicios en campo no entran: no tienen un activo fiable. Tiempo entre fallas (MTBF): promedio entre el cierre de un ticket y el siguiente ticket del mismo activo. Tiempo de reparación (MTTR): promedio entre que llega el ticket y se cierra. Solo cuentan los tickets con hora de cierre.`,
    resumen: (repeticiones, fallas, porcentaje) => `${repeticiones} de ${fallas} tickets de activos son una repetición (${porcentaje} %).`,
    colActivo: 'Activo', colTickets: 'Tickets', colEntre: 'Tiempo entre fallas', colReparacion: 'Tiempo de reparación',
    ultima: (fecha) => `Última falla: ${fecha}`,
    abiertos: (n) => `${n} ${n === 1 ? 'abierto' : 'abiertos'}`,
    deIntervalos: (n) => `de ${n} ${n === 1 ? 'intervalo' : 'intervalos'}`,
    deCierres: (n) => `de ${n} ${n === 1 ? 'cierre' : 'cierres'}`,
    entreCorto: 'Entre fallas', reparacionCorto: 'Reparación',
    sinDato: '—',
    etiquetaBorrada: 'Etiqueta eliminada',
    recorte: (mostrados, total) => `Se muestran los ${mostrados} activos con más tickets, de ${total}.`,
    vacio: 'Ningún activo repitió fallas en este periodo.',
    vacioCorto: `Con periodos cortos casi no hay repeticiones. Prueba con los últimos ${VENTANA_REINCIDENCIA_DIAS} días.`,
    especialidad: 'Repetición por especialidad',
    infoEspecialidad: 'De los tickets de activos de cada especialidad, cuántos fueron una repetición: el segundo ticket o posterior del mismo activo en el periodo. El porcentaje es sobre todos los tickets de activos de esa especialidad. Muestra las seis con más repeticiones.',
    sinEspecialidad: 'Sin especialidad',
    sinRepeticiones: 'Ninguna especialidad tuvo repeticiones.',
    queEs: (nombre) => `Qué significa: ${nombre}`,
    porcentaje: (n) => `${n} %`,
  },
  en: {
    titulo: 'Assets with repeated failures',
    info: `Assets with a QR label that had ${MINIMO_FALLAS_REPETIDAS} or more tickets in the period, not counting cancelled ones. Tickets without a label and field services are left out: they have no reliable asset. Time between failures (MTBF): average between a ticket closing and the next ticket for the same asset. Repair time (MTTR): average between a ticket arriving and being closed. It only counts tickets with a closing time.`,
    resumen: (repeticiones, fallas, porcentaje) => `${repeticiones} of ${fallas} asset tickets are a repeat (${porcentaje}%).`,
    colActivo: 'Asset', colTickets: 'Tickets', colEntre: 'Time between failures', colReparacion: 'Repair time',
    ultima: (fecha) => `Last failure: ${fecha}`,
    abiertos: (n) => `${n} open`,
    deIntervalos: (n) => `from ${n} ${n === 1 ? 'gap' : 'gaps'}`,
    deCierres: (n) => `from ${n} ${n === 1 ? 'closing' : 'closings'}`,
    entreCorto: 'Between failures', reparacionCorto: 'Repair',
    sinDato: '—',
    etiquetaBorrada: 'Deleted label',
    recorte: (mostrados, total) => `Showing the ${mostrados} assets with the most tickets, out of ${total}.`,
    vacio: 'No asset repeated a failure in this period.',
    vacioCorto: `Short periods rarely show repeats. Try the last ${VENTANA_REINCIDENCIA_DIAS} days.`,
    especialidad: 'Repeats by specialty',
    infoEspecialidad: 'Of the asset tickets in each specialty, how many were a repeat: the second or later ticket for the same asset in the period. The percentage is over all asset tickets of that specialty. It shows the six with the most repeats.',
    sinEspecialidad: 'No specialty',
    sinRepeticiones: 'No specialty had repeats.',
    queEs: (nombre) => `What this means: ${nombre}`,
    porcentaje: (n) => `${n}%`,
  },
};

const MAXIMO_ESPECIALIDADES = 6;

/**
 * `tickets`: los recibidos en el periodo elegido (ya filtrados por periodo y tipo). `dias`: duración del periodo, para sugerir uno
 * más largo cuando no hay repeticiones. `ahora`: instante actual (el año solo se muestra si la última falla no es de este año).
 */
export default function BloqueReincidencia({ idioma, tickets, ubicaciones = [], dias, ahora }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const { activos, porEspecialidad, resumen } = analizarReincidencia(tickets, { ubicaciones, sinEspecialidad: t.sinEspecialidad });
  const lugar = idioma === 'es' ? 'es-CO' : 'en-US';
  const anioActual = new Date(ahora).getFullYear();
  const fecha = (ms) => new Intl.DateTimeFormat(lugar, { day: 'numeric', month: 'short', ...(new Date(ms).getFullYear() === anioActual ? {} : { year: 'numeric' }) }).format(new Date(ms));
  const duracion = (minutos) => (minutos === null ? t.sinDato : formatearMinutos(minutos));
  const mostrados = activos.slice(0, ACTIVOS_EN_BLOQUE);

  return (
    <>
      <TarjetaPanel className="lg:col-span-2" titulo={t.titulo} info={t.info} etiquetaInfo={t.queEs(t.titulo)}>
        {mostrados.length === 0 ? (
          <EstadoVacio icono={ShieldCheck} texto={dias < VENTANA_REINCIDENCIA_DIAS ? `${t.vacio} ${t.vacioCorto}` : t.vacio} />
        ) : (
          <>
            {resumen.porcentaje !== null && (
              <p className="mb-3 text-xs font-semibold text-slate-500">{t.resumen(resumen.repeticiones, resumen.fallas, resumen.porcentaje)}</p>
            )}
            <AlEntrar>
              <TablaLista sinMarco densa sangria={16} columnas={[
                { clave: 'activo', etiqueta: t.colActivo },
                { clave: 'tickets', etiqueta: t.colTickets, className: 'w-28 whitespace-nowrap' },
                { clave: 'entre', etiqueta: t.colEntre, className: 'hidden w-40 md:table-cell' },
                { clave: 'reparacion', etiqueta: t.colReparacion, className: 'hidden w-40 md:table-cell' },
              ]}>
                {mostrados.map((activo) => {
                  const { ubicacion } = activo;
                  const nombre = ubicacion ? (ubicacion.Equipo || ubicacion.Zona || ubicacion.Sede) : t.etiquetaBorrada;
                  const referencia = ubicacion ? [codigoUbicacion(ubicacion, idioma), ubicacion.Sede, ubicacion.Piso && `${idioma === 'es' ? 'Piso' : 'Floor'} ${ubicacion.Piso}`].filter(Boolean).join(' · ') : '';
                  return (
                    <FilaLista key={activo.idQR}>
                      <CeldaLista>
                        <p className="fx-texto text-sm font-bold text-slate-900">{nombre}</p>
                        {referencia && <p className="fx-texto mt-0.5 text-[11px] font-medium text-slate-500">{referencia}</p>}
                        <p className="fx-texto mt-0.5 text-[11px] font-medium text-slate-400">{t.ultima(fecha(activo.ultimaMs))}</p>
                        <p className="fx-texto mt-1 flex flex-wrap gap-x-3 text-[11px] font-medium text-slate-500 md:hidden">
                          <span className="whitespace-nowrap">{t.entreCorto} <span className="font-bold tabular-nums text-slate-800">{duracion(activo.mtbfMin)}</span></span>
                          <span className="whitespace-nowrap">{t.reparacionCorto} <span className="font-bold tabular-nums text-slate-800">{duracion(activo.mttrMin)}</span></span>
                        </p>
                      </CeldaLista>
                      <CeldaLista>
                        <span className="text-sm font-bold tabular-nums text-slate-900">{activo.total}</span>
                        {activo.abiertas > 0 && <p className="mt-0.5 text-[11px] font-semibold text-amber-700">{t.abiertos(activo.abiertas)}</p>}
                      </CeldaLista>
                      <CeldaLista className="hidden md:table-cell">
                        <span className="text-sm font-bold tabular-nums text-slate-900">{duracion(activo.mtbfMin)}</span>
                        {activo.intervalos > 0 && <p className="mt-0.5 text-[11px] font-medium text-slate-400">{t.deIntervalos(activo.intervalos)}</p>}
                      </CeldaLista>
                      <CeldaLista className="hidden md:table-cell">
                        <span className="text-sm font-bold tabular-nums text-slate-900">{duracion(activo.mttrMin)}</span>
                        {activo.reparaciones > 0 && <p className="mt-0.5 text-[11px] font-medium text-slate-400">{t.deCierres(activo.reparaciones)}</p>}
                      </CeldaLista>
                    </FilaLista>
                  );
                })}
              </TablaLista>
            </AlEntrar>
            {activos.length > mostrados.length && <p className="mt-3 text-xs font-medium text-slate-500">{t.recorte(mostrados.length, activos.length)}</p>}
          </>
        )}
      </TarjetaPanel>

      <TarjetaPanel titulo={t.especialidad} info={t.infoEspecialidad} etiquetaInfo={t.queEs(t.especialidad)}>
        {porEspecialidad.length === 0 ? (
          <EstadoVacio icono={Repeat} texto={t.sinRepeticiones} />
        ) : (
          <BarrasHorizontales
            color="bg-amber-500"
            filas={porEspecialidad.slice(0, MAXIMO_ESPECIALIDADES).map((fila) => ({ clave: fila.clave, etiqueta: `${fila.clave} · ${t.porcentaje(fila.porcentaje)}`, valor: fila.repetidas }))}
          />
        )}
      </TarjetaPanel>
    </>
  );
}
