import { BarChart3, Wrench } from 'lucide-react';
import ChipsResumen from '../ChipsResumen';
import { EstadoVacio, PeriodoTitulo, TarjetaPanel } from '../PiezasAnalitica';
import { retardoEscalonado } from '../../../hooks/useAnimaciones';
import { CLASE_BOTON_SECUNDARIO } from '../estilosBoton';
import NumeroAnimado from '../NumeroAnimado';
import AlEntrar from '../AlEntrar';
import GloboInfo from '../GloboInfo';
import { cargaPorTecnico } from '../../../utils/metricasTickets';
import { contarJornadas } from '../../../utils/jornadaEquipo';

const TEXTOS = {
  es: {
    titulo: 'Equipo', dias: { hoy: 'hoy', ayer: 'ayer' }, verEquipo: 'Ver equipo', desempeno: 'Ver desempeño', queSignifica: 'Qué contiene este bloque',
    columna: 'Tickets en curso',
    vacioAyer: 'Ningún técnico tuvo tickets en curso.',
    chips: { activo: 'en jornada', pausado: 'en pausa', inactivo: 'fuera de jornada' },
    chipsInfo: {
      activo: 'Técnicos que ya iniciaron su jornada de hoy.',
      pausado: 'Técnicos que iniciaron su jornada y la tienen pausada en este momento.',
      inactivo: 'Técnicos activos que aún no inician su jornada o ya la terminaron.',
      activos: 'Técnicos del equipo con la cuenta activa.',
    },
    soloActivos: (n) => (n === 1 ? 'técnico activo' : 'técnicos activos'),
    verTodo: (n) => `Ver todo (${n})`,
    aclaracion: { hoy: 'Cada técnico activo con los tickets que tiene a su cargo, abiertos o en progreso, y su estado de jornada.', ayer: 'Cada técnico activo con los tickets que tenía a su cargo ayer; si uno se reasignó después, cuenta para el técnico actual.' },
    jornada: { activo: 'En jornada', pausado: 'En pausa', inactivo: 'Fuera de jornada' },
    vacio: 'Aún no hay técnicos activos. Registra o activa uno en Equipo y especialidades.',
  },
  en: {
    titulo: 'Team', dias: { hoy: 'today', ayer: 'yesterday' }, verEquipo: 'View team', desempeno: 'View performance', queSignifica: 'What this block contains',
    columna: 'Tickets in progress',
    vacioAyer: 'No technician had tickets in progress.',
    chips: { activo: 'on shift', pausado: 'paused', inactivo: 'off shift' },
    chipsInfo: {
      activo: 'Technicians who have already started their shift today.',
      pausado: 'Technicians who started their shift and have it paused right now.',
      inactivo: 'Active technicians who have not started their shift yet or already ended it.',
      activos: 'Team technicians with an active account.',
    },
    soloActivos: (n) => (n === 1 ? 'active technician' : 'active technicians'),
    verTodo: (n) => `View all (${n})`,
    aclaracion: { hoy: 'Every active technician with the tickets they have open or in progress, and their shift status.', ayer: 'Every active technician with the tickets they had yesterday; if one was reassigned later, it counts for the current technician.' },
    jornada: { activo: 'On shift', pausado: 'Paused', inactivo: 'Off shift' },
    vacio: 'No active technicians yet. Register or activate one in Team and specialties.',
  },
};

export const MAXIMO_TECNICOS = 5;

/**
 * Hasta cinco técnicos con su carga y su jornada; el desempeño detallado vive en Estadísticas. Obedece al día
 * elegido en Inicio. La jornada (en turno, en pausa) es la de este momento, así que con «Ayer» no se muestra.
 */
export default function BloqueEquipo({ idioma, personal, tickets, jornadas, dia, ahora, alEquipo, alRestantes, alDesempeno, className = '' }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const carga = cargaPorTecnico(tickets, personal, dia, ahora);
  const maximo = Math.max(1, ...carga.map((c) => c.abiertos));
  const disponible = jornadas.size > 0 && dia === 'hoy';
  // Resumen de jornada en chips (RD-063, RD-067): todos iguales, sin puntos de color. Con «Ayer» no hay jornada que mostrar.
  const conteo = disponible ? contarJornadas(personal, jornadas) : null;
  const chips = conteo
    ? [
      { clave: 'activo', cifra: conteo.activo, etiqueta: t.chips.activo, info: t.chipsInfo.activo },
      { clave: 'pausado', cifra: conteo.pausado, etiqueta: t.chips.pausado, info: t.chipsInfo.pausado },
      { clave: 'inactivo', cifra: conteo.inactivo, etiqueta: t.chips.inactivo, info: t.chipsInfo.inactivo },
    ]
    : [{ clave: 'activos', cifra: carga.length, etiqueta: t.soloActivos(carga.length), info: t.chipsInfo.activos }];
  const sinActividad = dia === 'ayer' && carga.every((c) => c.abiertos === 0);

  return (
    <TarjetaPanel
      className={className}
      titulo={<>{t.titulo}<PeriodoTitulo>{t.dias[dia]}</PeriodoTitulo></>}
      info={t.aclaracion[dia]}
      etiquetaInfo={t.queSignifica}
      accion={<button type="button" onClick={alEquipo} className={`${CLASE_BOTON_SECUNDARIO} shrink-0 !px-3 !py-1.5 !text-xs`}>{t.verEquipo}</button>}
    >
      {carga.length === 0 ? (
        <EstadoVacio icono={Wrench} texto={t.vacio} />
      ) : sinActividad ? (
        <EstadoVacio icono={Wrench} texto={t.vacioAyer} />
      ) : (
        <>
          {/* La línea de jornada va a todo el ancho de la tarjeta (junto al botón «Ver equipo» se partía en dos). Debajo, un título
              pequeño alineado a la derecha dice qué cuenta el número de cada fila; el relleno deja la columna bajo el número, no bajo el botón. */}
          <ChipsResumen chips={chips} idioma={idioma} />
          <p className="mb-3 mt-3 pr-[52px] text-right text-xs font-semibold text-slate-500">{t.columna}</p>
          <AlEntrar como="ul" className="space-y-5">
            {carga.slice(0, MAXIMO_TECNICOS).map((tecnico, indice) => {
              const estado = jornadas.get(tecnico.id)?.estado;
              const clave = estado === 'activo' || estado === 'pausado' ? estado : 'inactivo';
              return (
                <li key={tecnico.id} className="flex items-center gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="mb-2 flex items-baseline justify-between gap-4 text-sm">
                      <span className="min-w-0 font-semibold text-slate-700">
                        <span className="fx-texto block">{tecnico.nombre}</span>
                        {/* Sin punto de color: solo se escribe el estado cuando no es el habitual («en jornada»). */}
                        {disponible && clave !== 'activo' && <span className="block text-xs font-medium text-slate-400">{t.jornada[clave]}</span>}
                      </span>
                      <span className="shrink-0 text-sm font-bold tabular-nums text-slate-900"><NumeroAnimado valor={tecnico.abiertos} /></span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100" role="presentation">
                      <div className="fx-barra-h h-full rounded-full bg-cyan-600" style={{ width: `${(tecnico.abiertos / maximo) * 100}%`, minWidth: tecnico.abiertos > 0 ? '6px' : 0, ...retardoEscalonado(indice, 60) }} />
                    </div>
                  </div>
                  {/* Solo el icono: el texto «Ver desempeño» aparece en un globo al pasar el cursor, enfocar o tocar. */}
                  <GloboInfo texto={`${t.desempeno}: ${tecnico.nombre}`} alineacion="derecha" className="shrink-0">
                    {(propiedades) => (
                      <button
                        type="button"
                        onClick={() => alDesempeno(tecnico.id)}
                        aria-label={`${t.desempeno}: ${tecnico.nombre}`}
                        {...propiedades}
                        className={`${CLASE_BOTON_SECUNDARIO} !h-9 !w-9 !p-0`}
                      >
                        <BarChart3 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </GloboInfo>
                </li>
              );
            })}
          </AlEntrar>
          {carga.length > MAXIMO_TECNICOS && (
            <button type="button" onClick={alRestantes} className={`${CLASE_BOTON_SECUNDARIO} mt-5 w-full !py-2 !text-xs`}>{t.verTodo(carga.length)}</button>
          )}
        </>
      )}
    </TarjetaPanel>
  );
}
