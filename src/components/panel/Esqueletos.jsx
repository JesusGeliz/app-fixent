import { useState } from 'react';

// Esqueletos de carga de Fixent (RD-066). Cada pantalla tiene el suyo, con la misma forma que su contenido real
// (cifras, tarjetas, filas) para que, al llegar los datos, nada se mueva de sitio. Cuándo aparecen y cuánto duran lo
// decide `useEsqueleto` (200 ms de espera, 0,5 s como mínimo); aquí solo se dibujan. El pulso se apaga con el
// interruptor «Animaciones» o con «reducir movimiento» (clase fx-esqueleto en index.css).

const TEXTO_CARGANDO = { es: 'Cargando…', en: 'Loading…' };

/** Una forma gris. Decorativa: los lectores de pantalla oyen el aviso «Cargando…» del contenedor, no cada forma. */
export function Bloque({ className = '' }) {
  return <div aria-hidden="true" className={`fx-esqueleto rounded-md bg-slate-200 ${className}`} />;
}

/**
 * Muestra el contenido, el esqueleto o nada según la `fase` que da `useEsqueleto`:
 *   'listo' → `children` (con un desvanecimiento corto si antes hubo carga);
 *   'esqueleto' → `esqueleto`, anunciado como «Cargando…»;
 *   'espera' → un espacio vacío (las cargas de menos de 200 ms no muestran ni esqueleto ni un vacío engañoso).
 */
export default function ConEsqueleto({ fase, esqueleto, idioma = 'es', etiqueta, className = '', children }) {
  // Si hubo carga, el contenido entra con el mismo desvanecimiento de todo cambio de contenido (fx-cambio, RD-062).
  const [huboCarga, setHuboCarga] = useState(fase !== 'listo');
  if (fase !== 'listo' && !huboCarga) setHuboCarga(true);

  if (fase === 'espera') return <div key="espera" aria-hidden="true" className={`min-h-[40vh] ${className}`} />;
  if (fase === 'esqueleto') {
    return (
      <div key="esqueleto" role="status" aria-busy="true" className={`fx-cambio ${className}`}>
        <span className="sr-only">{etiqueta ?? TEXTO_CARGANDO[idioma] ?? TEXTO_CARGANDO.es}</span>
        <div aria-hidden="true">{esqueleto}</div>
      </div>
    );
  }
  return <div key="contenido" className={`${huboCarga ? 'fx-cambio' : ''} ${className}`}>{children}</div>;
}

const TARJETA = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm';
const COLUMNAS_FRANJA = { 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4' };

// Anchos que se alternan entre filas para que la lista no parezca una rejilla perfecta.
const ANCHOS_TITULO = ['w-2/5', 'w-1/3', 'w-1/2', 'w-2/5', 'w-3/5'];
const ANCHOS_DETALLE = ['w-3/5', 'w-1/2', 'w-2/3', 'w-1/2', 'w-3/4'];
const ALTURAS_BARRAS = ['h-[35%]', 'h-[55%]', 'h-[45%]', 'h-[75%]', 'h-[60%]', 'h-[90%]', 'h-[50%]', 'h-[70%]', 'h-[40%]', 'h-[65%]'];

const repetir = (cantidad) => Array.from({ length: cantidad }, (_, indice) => indice);

/** Franja de cifras: las mismas tarjetas pegadas de las cifras de Inicio y de Estadísticas. */
function FranjaEsqueleto({ cantidad = 4, columnas = 4 }) {
  return (
    <div className={`grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 shadow-sm ${COLUMNAS_FRANJA[columnas] ?? COLUMNAS_FRANJA[4]}`}>
      {repetir(cantidad).map((i) => (
        <div key={i} className="bg-white px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <Bloque className="h-3 w-20" />
            <Bloque className="h-6 w-6 rounded-lg" />
          </div>
          <Bloque className="mt-2 h-7 w-14" />
          <Bloque className="mt-2.5 h-3 w-3/4" />
        </div>
      ))}
    </div>
  );
}

/** Tarjeta con título y contenido propio (los bloques de Inicio y las tarjetas de Estadísticas). */
function TarjetaEsqueleto({ className = '', anchoTitulo = 'w-40', children }) {
  return (
    <div className={`${TARJETA} ${className}`}>
      <Bloque className={`mb-4 h-4 ${anchoTitulo}`} />
      {children}
    </div>
  );
}

function FilaAsunto({ indice }) {
  return (
    <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-4">
      <Bloque className="h-11 w-11 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1 space-y-2">
        <Bloque className={`h-3.5 ${ANCHOS_TITULO[indice % ANCHOS_TITULO.length]}`} />
        <Bloque className={`h-3 ${ANCHOS_DETALLE[indice % ANCHOS_DETALLE.length]}`} />
      </div>
      <div className="hidden shrink-0 space-y-2 sm:block">
        <Bloque className="ml-auto h-2.5 w-12" />
        <Bloque className="ml-auto h-4 w-16" />
      </div>
    </div>
  );
}

function FilaNovedad({ indice }) {
  return (
    <div className="flex items-start gap-3">
      <Bloque className="h-8 w-8 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1 space-y-2">
        <Bloque className={`h-3.5 ${ANCHOS_TITULO[indice % ANCHOS_TITULO.length]}`} />
        <Bloque className={`h-3 ${ANCHOS_DETALLE[indice % ANCHOS_DETALLE.length]}`} />
      </div>
      <Bloque className="h-3 w-10 shrink-0" />
    </div>
  );
}

function FilaPersona({ indice }) {
  return (
    <div className="flex items-center gap-3">
      <Bloque className="h-8 w-8 shrink-0 rounded-full" />
      <Bloque className={`h-3.5 ${ANCHOS_TITULO[indice % ANCHOS_TITULO.length]}`} />
      <Bloque className="ml-auto h-3.5 w-16 shrink-0" />
    </div>
  );
}

/** Barras de un gráfico: crecen desde la línea de base, igual que las reales. */
function GraficoEsqueleto({ barras = 10, alto = 'h-40' }) {
  return (
    <div className={`flex items-end gap-2 ${alto}`}>
      {ALTURAS_BARRAS.slice(0, barras).map((altura, i) => (
        <Bloque key={i} className={`flex-1 rounded-b-none ${altura}`} />
      ))}
    </div>
  );
}

/** Barras horizontales con su etiqueta (impacto, especialidad, estado). */
function BarrasHorizontalesEsqueleto({ filas = 4 }) {
  return (
    <div className="space-y-3">
      {repetir(filas).map((i) => (
        <div key={i} className="flex items-center gap-3">
          <Bloque className="h-3 w-20 shrink-0" />
          <Bloque className={`h-3 ${ANCHOS_TITULO[i % ANCHOS_TITULO.length]}`} />
        </div>
      ))}
    </div>
  );
}

/** Inicio: cifras del día, «Requieren atención ahora», Novedades, Equipo y Tendencia (la misma cuadrícula que SeccionInicio). */
export function EsqueletoInicio() {
  return (
    <div className="space-y-5">
      <div>
        <Bloque className="mb-2 ml-1 h-5 w-56" />
        <FranjaEsqueleto cantidad={4} columnas={4} />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <TarjetaEsqueleto className="xl:col-span-2" anchoTitulo="w-48">
          <div className="space-y-3">{repetir(3).map((i) => <FilaAsunto key={i} indice={i} />)}</div>
        </TarjetaEsqueleto>
        <TarjetaEsqueleto anchoTitulo="w-32">
          <div className="space-y-4">{repetir(4).map((i) => <FilaNovedad key={i} indice={i} />)}</div>
        </TarjetaEsqueleto>
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <TarjetaEsqueleto anchoTitulo="w-28">
          <div className="space-y-4">{repetir(4).map((i) => <FilaPersona key={i} indice={i} />)}</div>
        </TarjetaEsqueleto>
        <TarjetaEsqueleto anchoTitulo="w-36">
          <GraficoEsqueleto />
        </TarjetaEsqueleto>
      </div>
    </div>
  );
}

/** Tabla de Fixent (tickets, tareas, técnicos, etiquetas): encabezado y filas con la forma de TablaLista. `conFiltros` añade la barra de búsqueda y filtros. */
export function EsqueletoTabla({ filas = 6, conFiltros = false, sinMarco = false }) {
  const cuerpo = (
    <>
      <div className="flex items-center gap-4 border-b border-slate-100 bg-slate-50/50 px-5 py-3.5">
        <Bloque className="hidden h-3 w-16 sm:block" />
        <Bloque className="h-3 w-24 flex-1 max-w-[8rem]" />
        <Bloque className="ml-auto h-3 w-16 md:hidden" />
      </div>
      <div className="divide-y divide-slate-100">
        {repetir(filas).map((i) => (
          <div key={i} className="flex items-center gap-4 px-5 py-3.5">
            <Bloque className="hidden h-5 w-16 shrink-0 sm:block" />
            <div className="min-w-0 flex-1 space-y-2">
              <Bloque className={`h-3.5 ${ANCHOS_TITULO[i % ANCHOS_TITULO.length]}`} />
              <Bloque className={`h-3 ${ANCHOS_DETALLE[i % ANCHOS_DETALLE.length]}`} />
            </div>
            <Bloque className="hidden h-4 w-16 shrink-0 md:block" />
            <Bloque className="h-6 w-24 shrink-0 rounded-full" />
            <Bloque className="hidden h-4 w-28 shrink-0 lg:block" />
            <Bloque className="hidden h-4 w-24 shrink-0 xl:block" />
          </div>
        ))}
      </div>
    </>
  );
  return (
    <div className="space-y-4">
      {conFiltros && (
        <div className="flex flex-wrap items-center gap-3">
          <Bloque className="h-10 w-full max-w-sm rounded-xl" />
          <Bloque className="h-10 w-32 rounded-xl" />
          <Bloque className="h-10 w-32 rounded-xl" />
          <Bloque className="hidden h-10 w-32 rounded-xl md:block" />
        </div>
      )}
      {sinMarco ? cuerpo : <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">{cuerpo}</div>}
    </div>
  );
}

/** Lista de eventos o de asuntos: filas sueltas con icono, dos líneas y la hora o el tiempo a la derecha. `alto`: 'compacta' (Actividad) o 'tarjeta' (Requieren atención). */
export function EsqueletoLista({ filas = 6, alto = 'compacta' }) {
  if (alto === 'tarjeta') return <div className="max-w-5xl space-y-3">{repetir(filas).map((i) => <FilaAsunto key={i} indice={i} />)}</div>;
  return (
    <div className="max-w-5xl space-y-1">
      <Bloque className="mb-1 mt-1 h-3 w-40" />
      {repetir(filas).map((i) => (
        <div key={i} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
          <Bloque className="mt-0.5 h-8 w-8 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-2">
            <Bloque className={`h-3.5 ${ANCHOS_TITULO[i % ANCHOS_TITULO.length]}`} />
            <Bloque className={`h-3 ${ANCHOS_DETALLE[i % ANCHOS_DETALLE.length]}`} />
          </div>
          <Bloque className="h-3 w-10 shrink-0" />
        </div>
      ))}
    </div>
  );
}

/** Estadísticas: «resumen» (seis cifras y seis tarjetas de gráficos y tablas) o «equipo» (cifras y tabla de técnicos). */
export function EsqueletoEstadisticas({ variante = 'resumen' }) {
  if (variante === 'equipo') {
    return (
      <div className="space-y-4">
        <FranjaEsqueleto cantidad={4} columnas={4} />
        <EsqueletoTabla filas={5} />
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <FranjaEsqueleto cantidad={6} columnas={3} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <TarjetaEsqueleto className="lg:col-span-2" anchoTitulo="w-44"><GraficoEsqueleto barras={10} alto="h-44" /></TarjetaEsqueleto>
        <TarjetaEsqueleto anchoTitulo="w-24"><BarrasHorizontalesEsqueleto filas={3} /></TarjetaEsqueleto>
        <TarjetaEsqueleto className="lg:col-span-2" anchoTitulo="w-32"><BarrasHorizontalesEsqueleto filas={5} /></TarjetaEsqueleto>
        <TarjetaEsqueleto anchoTitulo="w-20"><BarrasHorizontalesEsqueleto filas={4} /></TarjetaEsqueleto>
        <TarjetaEsqueleto className="lg:col-span-2" anchoTitulo="w-48"><BarrasHorizontalesEsqueleto filas={3} /></TarjetaEsqueleto>
        <TarjetaEsqueleto anchoTitulo="w-40"><BarrasHorizontalesEsqueleto filas={3} /></TarjetaEsqueleto>
      </div>
    </div>
  );
}

/** Exportación: barra de filtros y la tarjeta con la vista previa de las filas. */
export function EsqueletoExportacion() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Bloque className="h-10 w-40 rounded-xl" />
        <Bloque className="h-10 w-40 rounded-xl" />
        <Bloque className="h-10 w-40 rounded-xl" />
      </div>
      <TarjetaEsqueleto anchoTitulo="w-36">
        <EsqueletoTabla filas={4} sinMarco />
      </TarjetaEsqueleto>
    </div>
  );
}

/** Pantalla aún sin identificar (mientras llega el rol de la sesión): título y contenido genéricos. */
export function EsqueletoGenerico() {
  return (
    <div className="space-y-6 pt-6 lg:pt-10">
      <div className="space-y-3">
        <Bloque className="h-9 w-72" />
        <Bloque className="h-4 w-96 max-w-full" />
      </div>
      <FranjaEsqueleto cantidad={4} columnas={4} />
      <EsqueletoTabla filas={5} />
    </div>
  );
}
