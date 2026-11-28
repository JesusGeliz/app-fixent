import { CheckCircle2 } from 'lucide-react';
import { EstadoVacio, TarjetaPanel } from '../PiezasAnalitica';
import { CLASE_BOTON_SECUNDARIO } from '../estilosBoton';
import TarjetaAsunto from './TarjetaAsunto';

const TEXTOS = {
  es: {
    titulo: 'Requieren atención ahora', info: 'Lo que necesita una decisión tuya: tickets vencidos, sin técnico, bloqueados o pausados, y técnicos o especialidades sin cubrir.', etiquetaInfo: 'Qué contiene este bloque',
    vacio: 'Sin urgencias: nada requiere tu atención ahora.', verTodo: (n) => `Ver todo (${n})`,
    pendientes: (n) => `${n} ${n === 1 ? 'asunto pendiente' : 'asuntos pendientes'}`, alcance: 'Pendientes actuales de tu operación, sin importar la fecha elegida',
  },
  en: {
    titulo: 'Needs attention now', info: 'What needs a decision from you: overdue, unassigned, blocked or paused tickets, and technicians or specialties left uncovered.', etiquetaInfo: 'What this block contains',
    vacio: 'Nothing urgent: nothing needs your attention right now.', verTodo: (n) => `View all (${n})`,
    pendientes: (n) => `${n} ${n === 1 ? 'pending item' : 'pending items'}`, alcance: 'Current pending items of your operation, regardless of the chosen date',
  },
};

export const MAXIMO_ASUNTOS = 3;

/**
 * Los tres asuntos que más llevan esperando; con más, un botón abre la página completa. Es siempre «ahora»: no depende
 * del selector Hoy/Ayer de Inicio, porque un pendiente de hace tres días sigue siendo urgente hoy.
 */
export default function BloqueAtencion({ idioma, asuntos, ubicaciones, alAccion, alVerTodo, className = '' }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  return (
    <TarjetaPanel
      className={className}
      titulo={t.titulo}
      info={t.info}
      etiquetaInfo={t.etiquetaInfo}
      ayuda={t.alcance}
      accion={asuntos.length > 0 ? <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-500">{t.pendientes(asuntos.length)}</span> : null}
    >
      {asuntos.length === 0 ? (
        <EstadoVacio icono={CheckCircle2} texto={t.vacio} />
      ) : (
        <>
          <ul data-lista className="space-y-3">
            {asuntos.slice(0, MAXIMO_ASUNTOS).map((asunto) => (
              <TarjetaAsunto key={asunto.clave} asunto={asunto} idioma={idioma} ubicaciones={ubicaciones} alAccion={alAccion} />
            ))}
          </ul>
          {asuntos.length > MAXIMO_ASUNTOS && (
            <button type="button" onClick={alVerTodo} className={`${CLASE_BOTON_SECUNDARIO} mt-4 w-full !py-2 !text-xs`}>{t.verTodo(asuntos.length)}</button>
          )}
        </>
      )}
    </TarjetaPanel>
  );
}
