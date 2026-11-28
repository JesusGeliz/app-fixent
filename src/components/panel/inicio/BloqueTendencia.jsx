import { BarChart3 } from 'lucide-react';
import { EstadoVacio, PeriodoTitulo, TarjetaPanel } from '../PiezasAnalitica';
import { CLASE_BOTON_SECUNDARIO } from '../estilosBoton';
import NumeroAnimado from '../NumeroAnimado';
import GraficoTendencia from './GraficoTendencia';
import { CLASES_SERIE } from './seriesTendencia';
import { lecturaTendencia, tendencia } from '../../../utils/tendenciaInicio';

const TEXTOS = {
  es: {
    titulo: 'Tendencia', dias: { hoy: 'hoy', ayer: 'ayer' }, verCompleta: 'Ver tendencia completa', recibidos: 'Recibidos', cerrados: 'Cerrados',
    info: 'Tickets recibidos y cerrados hora a hora del día elegido; pasa el cursor sobre una barra para ver sus cifras.', queMide: 'Qué contiene este bloque',
    vacio: { hoy: 'Aún no hay tickets.', ayer: 'No hubo tickets.' },
    pocosDatos: 'Aún hay pocos datos en este periodo para mostrar este análisis. Prueba con los últimos 7 días o un periodo más amplio para ver resultados más completos.',
    accesible: (dia, r, c) => `Tendencia de ${dia}: ${r} tickets recibidos y ${c} cerrados.`,
  },
  en: {
    titulo: 'Trend', dias: { hoy: 'today', ayer: 'yesterday' }, verCompleta: 'View full trend', recibidos: 'Received', cerrados: 'Closed',
    info: 'Tickets received and closed hour by hour on the chosen day; hover over a bar to see its figures.', queMide: 'What this block contains',
    vacio: { hoy: 'No tickets yet.', ayer: 'There were no tickets.' },
    pocosDatos: 'There is still little data in this period to show this analysis. Try the last 7 days or a wider period to see more complete results.',
    accesible: (dia, r, c) => `Trend of ${dia}: ${r} tickets received and ${c} closed.`,
  },
};

/** Con menos que esto (recibidos + cerrados) el día no alcanza para dibujar barras con sentido: se avisa en lugar del gráfico. */
export const MINIMO_PARA_GRAFICO = 3;

/**
 * Recibidos y cerrados por hora del día elegido en Inicio (RD-063): las dos cifras grandes con su etiqueta, una línea de
 * alcance («De los 20 tickets recibidos en este periodo, 18 aún no se cierran») y las barras. «Hoy» solo dibuja hasta la hora actual. No tiene
 * selector propio: obedece al de Inicio (Hoy o Ayer). Todo el bloque lleva a Estadísticas, ya en ese periodo.
 */
export default function BloqueTendencia({ idioma, tickets, ahora, dia, alEstadisticas, className = '' }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const datos = tendencia(tickets, dia, ahora);
  const total = datos.recibidos + datos.cerrados;
  // Horas en formato de 12 horas («2:00 a. m.»): el eje solo muestra la hora («12 a. m.») y el globo de cada barra su rango.
  const lugar = idioma === 'en' ? 'en-US' : 'es-CO';
  const formatoEje = new Intl.DateTimeFormat(lugar, { hour: 'numeric', hour12: true });
  const formatoRango = new Intl.DateTimeFormat(lugar, { hour: 'numeric', minute: '2-digit', hour12: true });
  const hasta = idioma === 'en' ? 'to' : 'a';
  // La clave es la hora del día (0–23), no la marca de tiempo: al pasar de Hoy a Ayer las barras conservan su identidad
  // y pasan de un valor al otro sin reiniciarse a cero.
  const grupos = datos.puntos.slice(0, datos.horasVisibles).map((p, indice) => ({
    clave: String(indice),
    etiqueta: formatoEje.format(p.inicio),
    rango: `${formatoRango.format(p.inicio)} ${hasta} ${formatoRango.format(p.inicio + 3600000)}`,
    recibidos: p.recibidos,
    cerrados: p.cerrados,
  }));

  return (
    <TarjetaPanel
      onClick={alEstadisticas}
      className={`${className} cursor-pointer`}
      titulo={<>{t.titulo}<PeriodoTitulo>{t.dias[dia]}</PeriodoTitulo></>}
      info={t.info}
      etiquetaInfo={t.queMide}
      accion={<button type="button" onClick={alEstadisticas} className={`${CLASE_BOTON_SECUNDARIO} shrink-0 !px-3 !py-1.5 !text-xs`}>{t.verCompleta}</button>}
    >
      {total === 0 ? (
        <EstadoVacio icono={BarChart3} texto={t.vacio[dia]} />
      ) : (
        <>
          <p className="mb-4 text-[13px] font-semibold leading-snug text-slate-700">{lecturaTendencia(datos, dia, idioma)}</p>
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-stretch">
            <div className="flex shrink-0 gap-6 sm:flex-col sm:justify-center sm:gap-3 sm:pr-2">
              {['recibidos', 'cerrados'].map((serie) => (
                <div key={serie}>
                  <p className={`text-3xl font-bold leading-none tracking-tight ${CLASES_SERIE[serie].texto}`}><NumeroAnimado valor={datos[serie]} /></p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${CLASES_SERIE[serie].cuadro}`} aria-hidden="true" />{t[serie]}
                  </p>
                </div>
              ))}
            </div>
            {total < MINIMO_PARA_GRAFICO ? (
              <EstadoVacio icono={BarChart3} texto={t.pocosDatos} />
            ) : (
              <GraficoTendencia grupos={grupos} idioma={idioma} resumenAccesible={t.accesible(t.dias[dia], datos.recibidos, datos.cerrados)} />
            )}
          </div>
        </>
      )}
    </TarjetaPanel>
  );
}
