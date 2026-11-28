import { useState } from 'react';
import GloboInfo from './GloboInfo';

const TEXTOS = { es: { mas: (n) => `${n} más`, menos: 'Ver menos' }, en: { mas: (n) => `${n} more`, menos: 'Show less' } };

const CLASE_BASE = 'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs';

/**
 * Chips con contador (RD-062): una fila de cifras pequeñas con su etiqueta, para datos que se comparan de un vistazo
 * (los motivos bajo el saludo, la jornada del equipo). Un solo diseño para todo el panel: sin píldoras anchas, sin
 * colores de relleno y sin puntos de color (RD-067): solo la cifra y su descripción corta, y un globo que explica qué
 * dato da el chip. Si hay más de `maximo`, el resto se agrupa en «N más» y se despliega ahí mismo (sin scroll interno).
 *
 * @param {Array<{ clave: string, cifra: number|string, etiqueta: string, alPulsar?: () => void, info?: string }>} chips
 * `info`: frase corta en un globo (al pasar el cursor, enfocar o tocar) que dice qué cuenta el chip, sin repetirlo.
 */
export default function ChipsResumen({ chips, maximo = 4, idioma = 'es', className = '' }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const [expandido, setExpandido] = useState(false);
  const hayMas = chips.length > maximo;
  const visibles = hayMas && !expandido ? chips.slice(0, maximo) : chips;

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {visibles.map(({ clave, cifra, etiqueta, alPulsar, info }) => {
        const contenido = (
          <>
            <span className="font-bold tabular-nums text-slate-900">{cifra}</span>
            <span className="fx-texto font-medium text-slate-500">{etiqueta}</span>
          </>
        );
        const chip = (propiedades = {}) => (alPulsar
          ? <button type="button" onClick={alPulsar} {...propiedades} className={`${CLASE_BASE} transition-colors hover:bg-slate-50`}>{contenido}</button>
          : <span {...propiedades} className={CLASE_BASE}>{contenido}</span>);
        return info ? <GloboInfo key={clave} texto={info}>{chip}</GloboInfo> : <span key={clave} className="inline-flex">{chip()}</span>;
      })}
      {hayMas && (
        <button type="button" onClick={() => setExpandido((valor) => !valor)} aria-expanded={expandido} className="rounded-lg px-2 py-1 text-xs font-semibold text-cyan-700 transition-colors hover:bg-cyan-50">
          {expandido ? t.menos : t.mas(chips.length - maximo)}
        </button>
      )}
    </div>
  );
}
