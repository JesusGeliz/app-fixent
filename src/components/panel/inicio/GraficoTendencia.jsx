import { retardoEscalonado } from '../../../hooks/useAnimaciones';
import AlEntrar from '../AlEntrar';
import GloboInfo from '../GloboInfo';
import { CLASES_SERIE } from './seriesTendencia';

// Dos barras por hora: tickets recibidos (cian) y cerrados (azul pizarra); los colores y su validación viven en
// seriesTendencia.js. Cada cifra grande lleva su etiqueta y su cuadro de color (nunca solo color).
// La lectura de cada barra sale en un globo al pasar el cursor, enfocar con el teclado o tocar: «2:00 a. m. a 3:00 a. m. ·
// 1 recibido · 0 cerrados» (no hay línea fija que empuje el diseño). El eje marca una hora cada seis, en formato de 12 horas
// («12 a. m.», «6 a. m.», «12 p. m.»). Hay una tabla equivalente para lectores de pantalla.
// El gráfico ocupa toda la altura que le deja la tarjeta (mínimo 7 rem), sin espacio muerto debajo.

const CADA_HORAS = 6;

const TEXTOS = {
  es: { recibidos: 'Recibidos', cerrados: 'Cerrados', n: (a, b) => `${a} ${a === 1 ? 'recibido' : 'recibidos'} · ${b} ${b === 1 ? 'cerrado' : 'cerrados'}`, grupo: 'Hora' },
  en: { recibidos: 'Received', cerrados: 'Closed', n: (a, b) => `${a} received · ${b} closed`, grupo: 'Hour' },
};

/** grupos: [{ clave, etiqueta (la hora del eje), rango (la hora de la barra, «2:00 a. m. a 3:00 a. m.»), recibidos, cerrados }], una por hora. */
export default function GraficoTendencia({ grupos, idioma, resumenAccesible }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const maximo = Math.max(1, ...grupos.flatMap((g) => [g.recibidos, g.cerrados]));
  const altoBarra = (valor) => (valor > 0 ? `${Math.max(6, (valor / maximo) * 100)}%` : '2px');

  return (
    <AlEntrar como="figure" className="flex min-h-0 min-w-0 flex-1 flex-col" onClick={(e) => e.stopPropagation()}>
      <div className="relative min-h-28 flex-1 border-b border-slate-200">
        <span className="absolute left-0 top-0 text-[11px] font-bold tabular-nums text-slate-400">{maximo}</span>
        <div className="flex h-full items-end gap-1 pl-5" role="img" aria-label={resumenAccesible}>
          {grupos.map((g, indice) => (
            <GloboInfo key={g.clave} lado="arriba" className="h-full min-w-0 flex-1" texto={`${g.rango} · ${t.n(g.recibidos, g.cerrados)}`}>
              {(propiedades) => (
                <button
                  type="button"
                  {...propiedades}
                  aria-label={`${g.rango}: ${t.n(g.recibidos, g.cerrados)}`}
                  className="flex h-full w-full min-w-0 items-end gap-0.5 rounded-t-md px-px transition-colors hover:bg-slate-100"
                >
                  <span className={`fx-barra-v w-full rounded-t-lg ${g.recibidos > 0 ? CLASES_SERIE.recibidos.barra : CLASES_SERIE.recibidos.suave}`} style={{ height: altoBarra(g.recibidos), ...retardoEscalonado(indice, 30, 320) }} />
                  <span className={`fx-barra-v w-full rounded-t-lg ${g.cerrados > 0 ? CLASES_SERIE.cerrados.barra : CLASES_SERIE.cerrados.suave}`} style={{ height: altoBarra(g.cerrados), ...retardoEscalonado(indice, 30, 320, 70) }} />
                </button>
              )}
            </GloboInfo>
          ))}
        </div>
      </div>
      <figcaption className="relative ml-5 mt-1.5 h-4 text-[11px] font-semibold text-slate-500" aria-hidden="true">
        {grupos.map((g, indice) => (indice % CADA_HORAS === 0 ? (
          <span key={g.clave} className={`absolute top-0 whitespace-nowrap ${indice === 0 ? '' : '-translate-x-1/2'}`} style={{ left: `${(indice / grupos.length) * 100}%` }}>{g.etiqueta}</span>
        ) : null))}
      </figcaption>
      <table className="sr-only">
        <caption>{resumenAccesible}</caption>
        <thead><tr><th>{t.grupo}</th><th>{t.recibidos}</th><th>{t.cerrados}</th></tr></thead>
        <tbody>{grupos.map((g) => <tr key={g.clave}><td>{g.rango}</td><td>{g.recibidos}</td><td>{g.cerrados}</td></tr>)}</tbody>
      </table>
    </AlEntrar>
  );
}
