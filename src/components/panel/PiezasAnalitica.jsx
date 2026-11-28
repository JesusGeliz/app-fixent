// Piezas visuales compartidas por Inicio, Estadísticas y Exportación. Densidad pensada para que
// el resumen quepa en una sola pantalla (criterio habitual de tableros operativos): franja de
// indicadores en una tarjeta, tarjetas compactas y gráficos legibles sin pasar el cursor.
// Toda cifra y toda barra entra animada (RD-034): ver hooks/useAnimaciones.js.

import NumeroAnimado from './NumeroAnimado';
import AlEntrar from './AlEntrar';
import { retardoEscalonado } from '../../hooks/useAnimaciones';
import { IconoInfo } from './GloboInfo';

import GloboInfo from './GloboInfo';
// Los iconos de las tarjetas comparten un solo azul (neutro, cian y ok); solo «alerta» y «crítico» cambian porque
// llevan significado (algo que atender).
const TONOS = {
  neutro: { icono: 'bg-cyan-50 text-cyan-700', valor: 'text-slate-900' },
  cian: { icono: 'bg-cyan-50 text-cyan-700', valor: 'text-slate-900' },
  alerta: { icono: 'bg-amber-50 text-amber-700', valor: 'text-amber-700' },
  critico: { icono: 'bg-rose-50 text-rose-700', valor: 'text-rose-700' },
  ok: { icono: 'bg-cyan-50 text-cyan-700', valor: 'text-slate-900' },
};

const MAXIMO_EN_UNA_FILA = 4;

/** items: [{ icono, etiqueta, valor, formato?, detalle, tono, onClick, info?, etiquetaInfo? }] en una sola tarjeta con divisores.
 *  `info`: frase del globo «i» (solo para lo que necesita explicar cómo se calcula). Con `onClick` el icono va fuera del botón (no se anidan botones).
 *  Un `valor` numérico cuenta hasta su cifra (con `formato` se pinta con unidades); un texto se muestra tal cual. */
export function FranjaKpi({ items, grande = false }) {
  // Hasta cuatro cifras van en una sola fila. Con más, pasan a filas de tres: en una fila de cinco o seis cada tarjeta
  // queda en ~140 px útiles y ni «Tiempo hasta iniciar» ni su descripción caben en una sola línea (RD-065).
  const columnas = items.length > MAXIMO_EN_UNA_FILA ? 3 : items.length;
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 shadow-sm max-lg:[&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(3n+1)]:[grid-column:span_var(--sobra)] lg:[&>*:last-child:nth-child(3n+2)]:[grid-column:span_var(--sobra)] lg:[grid-template-columns:repeat(var(--n),minmax(0,1fr))]" style={{ '--n': columnas, '--sobra': columnas === 3 ? 3 - ((items.length - 1) % 3) : 1 }}>
      {items.map(({ icono: Icono, etiqueta, valor, formato, detalle, tono = 'neutro', onClick, resaltado = false, info, etiquetaInfo }) => {
        const estilo = TONOS[tono] ?? TONOS.neutro;
        const contenido = (
          <>
            <div className={`flex items-center justify-between ${grande ? 'gap-3' : 'gap-2'}`}>
              <p className={`min-w-0 fx-texto font-bold uppercase tracking-wider text-slate-500 ${grande ? 'text-xs' : 'text-[11px]'} ${info && onClick ? (grande ? 'pr-7' : 'pr-6') : ''}`}>
                {etiqueta}
                {info && !onClick && <span className="ml-1.5 inline-flex align-middle"><IconoInfo texto={info} etiqueta={etiquetaInfo ?? etiqueta} /></span>}
              </p>
              <span className={`flex shrink-0 items-center justify-center ${estilo.icono} ${grande ? 'h-8 w-8 rounded-xl' : 'h-6 w-6 rounded-lg'}`}><Icono className={grande ? 'h-4 w-4' : 'h-3.5 w-3.5'} aria-hidden="true" /></span>
            </div>
            <p className={`font-bold leading-none tracking-tight tabular-nums ${grande ? 'mt-2 text-4xl' : 'mt-1 text-2xl'} ${estilo.valor}`}>{typeof valor === 'number' ? <NumeroAnimado valor={valor} formato={formato} /> : valor}</p>
            {detalle && <p className={`font-medium leading-snug text-slate-500 ${grande ? 'mt-1.5 fx-texto text-[13px]' : 'mt-1.5 fx-texto text-xs'}`}>{detalle}</p>}
          </>
        );
        // flex en columna y arriba: un <button> centra su contenido en vertical y desalineaba las cifras entre tarjetas.
        const clase = `flex w-full flex-1 flex-col justify-start text-left transition-colors duration-500 ${resaltado ? 'bg-cyan-50 ring-2 ring-inset ring-cyan-400' : 'bg-white'} ${grande ? 'px-5 py-4' : 'px-4 py-3'}`;
        if (!onClick) return <div key={etiqueta} className={clase}>{contenido}</div>;
        const boton = <button type="button" onClick={onClick} className={`${clase} transition-colors hover:bg-slate-50 focus-visible:relative focus-visible:[outline-offset:-2px]`}>{contenido}</button>;
        if (!info) return <div key={etiqueta} className="flex">{boton}</div>;
        // El icono «i» se coloca sobre la tarjeta, a la izquierda del icono de la cifra, sin anidar botones.
        return (
          <div key={etiqueta} className="relative flex">
            {boton}
            <span className={`absolute ${grande ? 'right-[60px] top-[18px]' : 'right-12 top-3'}`}><IconoInfo texto={info} etiqueta={etiquetaInfo ?? etiqueta} alineacion="derecha" /></span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Periodo que acompaña a un título («Equipo · Hoy»): más pequeño, más liviano y gris, como la fecha bajo el saludo, para
 * que el título siga siendo lo primero que se lee (RD-067). `className` ajusta el tamaño cuando el título es mayor.
 */
export function PeriodoTitulo({ children, className = 'text-xs' }) {
  return <span className={`ml-1.5 font-medium text-slate-500 ${className}`}><span aria-hidden="true">· </span>{children}</span>;
}

export function TarjetaPanel({ titulo, info, etiquetaInfo, ayuda, accion, children, className = '', onClick, id }) {
  return (
    <section id={id} onClick={onClick} className={`flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="text-sm font-bold tracking-tight text-slate-900">{titulo}</h2>
            {info && <IconoInfo texto={info} etiqueta={etiquetaInfo ?? titulo} />}
          </div>
          {ayuda && <p className="mt-1 text-xs font-medium leading-snug text-slate-500">{ayuda}</p>}
        </div>
        {accion}
      </div>
      {children}
    </section>
  );
}

export function EstadoVacio({ icono: Icono, texto }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center">
      <Icono className="h-5 w-5 text-slate-400" aria-hidden="true" />
      <p className="max-w-xs text-sm font-medium text-slate-500">{texto}</p>
    </div>
  );
}

/** filas: [{ clave, etiqueta, valor, color? }]. La barra más larga ocupa todo el ancho. */
export function BarrasHorizontales({ filas, color = 'bg-cyan-500', columnas = 1 }) {
  const maximo = Math.max(1, ...filas.map((f) => f.valor));
  return (
    <AlEntrar como="ul" className={`grid gap-x-6 gap-y-2.5 ${columnas === 2 ? 'sm:grid-cols-2' : ''}`}>
      {filas.map((fila, indice) => (
        <li key={fila.clave} className="min-w-0">
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 fx-texto font-semibold text-slate-700">{fila.etiqueta}</span>
            <span className="shrink-0 text-sm font-bold tabular-nums text-slate-900">{fila.valor}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100" role="presentation">
            <div className={`fx-barra-h h-full rounded-full ${fila.color ?? color}`} style={{ width: `${(fila.valor / maximo) * 100}%`, minWidth: fila.valor > 0 ? '6px' : 0, ...retardoEscalonado(indice, 60) }} />
          </div>
        </li>
      ))}
    </AlEntrar>
  );
}

/**
 * serie: [{ dia (ms), total }]. Etiquetas de inicio, mitad y fin y valor máximo visible. Con `porHora` cada barra es
 * una hora del día (00:00, 01:00…) en lugar de un día.
 */
export function GraficoDiario({ serie, idioma, resumenAccesible, altura = 'h-24', porHora = false }) {
  const maximo = Math.max(1, ...serie.map((s) => s.total));
  // Horas en formato de 12 horas («2:00 a. m.»); la lectura de cada barra por hora es el rango («2:00 a. m. a 3:00 a. m.»), RD-067.
  const formato = new Intl.DateTimeFormat(idioma === 'es' ? 'es-CO' : 'en-US', porHora ? { hour: 'numeric', minute: '2-digit', hour12: true } : { day: 'numeric', month: 'short' });
  const etiqueta = (s) => formato.format(s.dia);
  const lectura = (s) => (porHora ? `${etiqueta(s)} ${idioma === 'es' ? 'a' : 'to'} ${formato.format(s.dia + 3600000)}` : etiqueta(s));
  const medio = serie[Math.floor(serie.length / 2)];
  return (
    <AlEntrar como="figure" className="min-w-0">
      <div className={`relative ${altura} border-b border-slate-200`}>
        <span className="absolute left-0 top-0 text-[11px] font-bold tabular-nums text-slate-400">{maximo}</span>
        <div className="flex h-full items-end gap-[3px] pl-5" role="img" aria-label={resumenAccesible}>
          {serie.map((s, indice) => (
            <GloboInfo key={s.dia} texto={`${lectura(s)}: ${s.total}`} className="h-full flex-1">
              {() => (
                <div className="group flex h-full w-full items-end">
                  <div
                    className={`fx-barra-v w-full rounded-t-sm transition-colors ${s.total > 0 ? 'bg-cyan-500 group-hover:bg-cyan-600' : 'bg-slate-200'}`}
                    style={{ height: s.total > 0 ? `${Math.max(8, (s.total / maximo) * 100)}%` : '2px', ...retardoEscalonado(indice) }}
                  />
                </div>
              )}
            </GloboInfo>
          ))}
        </div>
      </div>
      <figcaption className="mt-1.5 flex justify-between pl-5 text-[11px] font-semibold text-slate-500">
        <span>{etiqueta(serie[0])}</span>
        {serie.length > 6 && <span>{etiqueta(medio)}</span>}
        <span>{etiqueta(serie[serie.length - 1])}</span>
      </figcaption>
    </AlEntrar>
  );
}
