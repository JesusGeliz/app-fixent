import { useId, useState } from 'react';
import { AlertTriangle, Ban, CheckCircle2, ChevronDown, ChevronRight, Info, Inbox, UserMinus, Users } from 'lucide-react';
import NumeroAnimado from './NumeroAnimado';
import { CLASE_TEXTO_TOCABLE_SOLO } from './estilosBoton';

/**
 * «Resumen del periodo» de Estadísticas → Equipo como lista de alertas (RD-067): una fila por alerta, de ancho completo, con su
 * tipo (icono sobrio y nombre), su cifra grande, una línea corta y los técnicos implicados.
 *   · Con uno o dos técnicos se escriben sus nombres, cada uno con su cifra y tocable (abre su desempeño).
 *   · Con más, un solo control «Ver técnicos (N)» despliega debajo de la fila la lista completa, cada nombre con su cifra.
 *   · La fila entera es tocable cuando hay a dónde llevar: la Bandeja ya filtrada (SLA vencido, bloqueados, sin técnico) o el
 *     desempeño del técnico (carga concentrada). El despliegue se anima salvo con «Animaciones» apagado o «reducir movimiento»
 *     (regla global de index.css).
 * Los avisos de «pocos datos» y «todo equilibrado» no son alertas: se escriben como una línea tranquila, sin fila.
 */

const TEXTOS = {
  es: {
    tipo: { vencidos: 'Plazo vencido', bloqueados: 'Bloqueados', sinTecnico: 'Sin técnico', concentracion: 'Carga concentrada', sinCarga: 'Sin carga' },
    linea: {
      vencidos: (n) => (n === 1 ? 'ticket abierto pasó su plazo de atención' : 'tickets abiertos pasaron su plazo de atención'),
      bloqueados: (n) => (n === 1 ? 'ticket detenido espera una decisión' : 'tickets detenidos esperan una decisión'),
      sinTecnico: (n) => (n === 1 ? 'ticket abierto espera un técnico' : 'tickets abiertos esperan un técnico'),
      concentracion: () => 'de los tickets asignados está con un solo técnico',
      sinCarga: (n) => (n === 1 ? 'técnico sin tickets asignados en el periodo' : 'técnicos sin tickets asignados en el periodo'),
    },
    verBandeja: 'Ver en la Bandeja', verDesempeno: (nombre) => `Ver el desempeño de ${nombre}`, verTecnicos: (n) => `Ver técnicos (${n})`, ocultarTecnicos: 'Ocultar técnicos',
    tecnicosDe: (tipo) => `Técnicos: ${tipo}`, abrirDesempeno: (nombre) => `Ver el desempeño de ${nombre}`,
    pocosDatos: 'Aún hay pocos datos en este periodo; prueba con 7 días o más.',
    equilibrado: 'La carga está repartida de forma equilibrada y sin alertas.',
  },
  en: {
    tipo: { vencidos: 'Past deadline', bloqueados: 'Blocked', sinTecnico: 'No technician', concentracion: 'Concentrated load', sinCarga: 'No load' },
    linea: {
      vencidos: (n) => (n === 1 ? 'open ticket is past its response time' : 'open tickets are past their response time'),
      bloqueados: (n) => (n === 1 ? 'stopped ticket is waiting for a decision' : 'stopped tickets are waiting for a decision'),
      sinTecnico: (n) => (n === 1 ? 'open ticket is waiting for a technician' : 'open tickets are waiting for a technician'),
      concentracion: () => 'of the assigned tickets are with a single technician',
      sinCarga: (n) => (n === 1 ? 'technician with no tickets assigned in the period' : 'technicians with no tickets assigned in the period'),
    },
    verBandeja: 'View in the Inbox', verDesempeno: (nombre) => `View the performance of ${nombre}`, verTecnicos: (n) => `View technicians (${n})`, ocultarTecnicos: 'Hide technicians',
    tecnicosDe: (tipo) => `Technicians: ${tipo}`, abrirDesempeno: (nombre) => `View the performance of ${nombre}`,
    pocosDatos: 'There is still little data in this period; try 7 days or more.',
    equilibrado: 'The load is evenly spread and there are no alerts.',
  },
};

const ICONO = { vencidos: AlertTriangle, bloqueados: Ban, sinTecnico: Inbox, concentracion: Users, sinCarga: UserMinus };
// Solo las alertas que piden una acción llevan color; el reparto de la carga va en tonos neutros y ámbar suave.
const TONO = { vencidos: 'bg-rose-50 text-rose-700', bloqueados: 'bg-rose-50 text-rose-700', sinTecnico: 'bg-amber-50 text-amber-700', concentracion: 'bg-amber-50 text-amber-700', sinCarga: 'bg-slate-100 text-slate-600' };
// Estado de la Bandeja al que lleva cada alerta; la carga concentrada lleva al técnico, no a la Bandeja.
const ESTADO_BANDEJA = { vencidos: 'slaVencido', bloqueados: 'bloqueados', sinTecnico: 'sinTecnico' };

function Nombre({ tecnico, alElegirTecnico, t, conCifra }) {
  return (
    <button
      type="button"
      onClick={() => alElegirTecnico(tecnico.id)}
      aria-label={t.abrirDesempeno(tecnico.nombre)}
      className={`min-w-0 fx-texto rounded text-left text-sm font-semibold text-slate-700 ${CLASE_TEXTO_TOCABLE_SOLO}`}
    >
      {tecnico.nombre}{conCifra && tecnico.cantidad !== undefined ? <span className="font-bold tabular-nums text-slate-900"> ({tecnico.cantidad})</span> : null}
    </button>
  );
}

function FilaAlerta({ alerta, t, alElegirTecnico, irABandeja }) {
  const [abierto, setAbierto] = useState(false);
  const idLista = useId();
  const Icono = ICONO[alerta.clave];
  const tecnicos = alerta.tecnicos ?? [];
  const conCifra = tecnicos.some((x) => x.cantidad !== undefined) && alerta.clave !== 'concentracion';
  const pocos = tecnicos.length <= 2;
  const tipo = t.tipo[alerta.clave];
  const linea = t.linea[alerta.clave](alerta.cantidad);
  const cifra = alerta.clave === 'concentracion' ? alerta.porcentaje : alerta.cantidad;

  // Adónde lleva la fila entera: a la Bandeja filtrada o, en la carga concentrada, al desempeño del técnico implicado.
  const alPulsar = ESTADO_BANDEJA[alerta.clave]
    ? () => irABandeja({ filtro: 'todos', estado: ESTADO_BANDEJA[alerta.clave] })
    : alerta.clave === 'concentracion' && tecnicos[0] ? () => alElegirTecnico(tecnicos[0].id) : null;
  const etiquetaPulsar = alerta.clave === 'concentracion' ? t.verDesempeno(tecnicos[0]?.nombre ?? '') : t.verBandeja;

  const contenido = (
    <>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${TONO[alerta.clave]}`}><Icono className="h-4 w-4" aria-hidden="true" /></span>
      <span className="shrink-0 text-2xl font-bold leading-none tracking-tight text-slate-900">
        <NumeroAnimado valor={cifra} />{alerta.clave === 'concentracion' ? <span className="text-base"> %</span> : null}
      </span>
      <span className="min-w-0">
        <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">{tipo}</span>
        <span className={`block fx-texto text-sm font-medium leading-snug text-slate-700 ${alPulsar ? 'transition-colors group-hover/principal:text-cyan-700 group-focus-visible/principal:text-cyan-700' : ''}`}>{linea}</span>
      </span>
    </>
  );

  return (
    <li className={`rounded-xl border border-slate-200 bg-white transition-colors ${alPulsar ? 'hover:bg-slate-50/80' : ''}`}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
        {alPulsar ? (
          <button type="button" data-fila onClick={alPulsar} aria-label={`${cifra}${alerta.clave === 'concentracion' ? ' %' : ''} ${tipo}: ${linea}. ${etiquetaPulsar}`} className="group/principal flex min-w-0 flex-1 basis-72 items-center gap-4 rounded-lg text-left">
            {contenido}
            <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover/principal:text-cyan-700" aria-hidden="true" />
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 basis-72 items-center gap-4">{contenido}</div>
        )}

        {tecnicos.length > 0 && (pocos ? (
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            {tecnicos.map((tecnico) => (alerta.clave === 'concentracion'
              ? <span key={tecnico.id} className="fx-texto text-sm font-semibold text-slate-700">{tecnico.nombre}</span>
              : <Nombre key={tecnico.id} tecnico={tecnico} alElegirTecnico={alElegirTecnico} t={t} conCifra={conCifra} />))}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAbierto((valor) => !valor)}
            aria-expanded={abierto}
            aria-controls={idLista}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold text-slate-600 ${CLASE_TEXTO_TOCABLE_SOLO}`}
          >
            {abierto ? t.ocultarTecnicos : t.verTecnicos(tecnicos.length)}
            <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-300 ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        ))}
      </div>

      {/* Lista completa de técnicos, debajo de la fila. `inert` la saca del orden de tabulación y de los lectores mientras está plegada. */}
      {tecnicos.length > 2 && (
        <div id={idLista} inert={!abierto} className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${abierto ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
          <div className="overflow-hidden">
            <ul aria-label={t.tecnicosDe(tipo)} className="grid grid-cols-1 gap-x-8 gap-y-1 border-t border-slate-100 px-4 py-3 sm:grid-cols-2 lg:grid-cols-3">
              {tecnicos.map((tecnico) => (
                <li key={tecnico.id} className="flex items-baseline justify-between gap-3">
                  <Nombre tecnico={{ id: tecnico.id, nombre: tecnico.nombre }} alElegirTecnico={alElegirTecnico} t={t} conCifra={false} />
                  {tecnico.cantidad !== undefined && conCifra && <span className="shrink-0 text-sm font-bold tabular-nums text-slate-900">{tecnico.cantidad}</span>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </li>
  );
}

/** `lectura`: la lista de `desempenoEquipo` (utils/desempenoEquipo.js), ya ordenada por prioridad. */
export default function ResumenAlertas({ idioma, lectura, alElegirTecnico, irABandeja }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const avisos = lectura.filter((nota) => nota.clave === 'pocosDatos' || nota.clave === 'equilibrado');
  const alertas = lectura.filter((nota) => nota.clave !== 'pocosDatos' && nota.clave !== 'equilibrado');
  return (
    <div className="space-y-2.5">
      {avisos.map((aviso) => {
        const Icono = aviso.clave === 'equilibrado' ? CheckCircle2 : Info;
        return (
          <p key={aviso.clave} role="status" className="flex items-start gap-2.5 text-sm font-medium leading-snug text-slate-600">
            <Icono className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />{t[aviso.clave]}
          </p>
        );
      })}
      {alertas.length > 0 && (
        <ul className="space-y-2">
          {alertas.map((alerta) => <FilaAlerta key={alerta.clave} alerta={alerta} t={t} alElegirTecnico={alElegirTecnico} irABandeja={irABandeja} />)}
        </ul>
      )}
    </div>
  );
}
