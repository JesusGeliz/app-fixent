import { useState } from 'react';
import BarraFiltros, { BuscadorLista, FiltroLista } from './FiltrosLista';
import { CeldaId, CeldaLista, FilaLista, TablaLista } from './ListaTabla';
import { codigoQR, textoBuscableQR } from '../utils/idCorto';
import { ChevronLeft, ChevronRight, PenLine, RotateCcw, SearchX, Trash2 } from 'lucide-react';

import GloboInfo from './panel/GloboInfo';
import BotonIcono from './panel/BotonIcono';
import ConEsqueleto, { EsqueletoTabla } from './panel/Esqueletos';
import { useEsqueleto } from '../hooks/useEsqueleto';
import { CLASE_TEXTO_TOCABLE } from './panel/estilosBoton';
const POR_PAGINA = 8;
const SIN_ESPECIALIDAD = '__ninguna__';

const TEXTOS = {
  es: {
    titulo: 'Etiquetas registradas',
    ayuda: 'Busca o filtra una etiqueta y selecciónala para volver a imprimirla sin duplicar el registro.',
    nueva: 'Recién registrada',
    buscar: 'Buscar activo, zona, sede o ID',
    buscarDetalle: 'Buscar por activo, zona, piso, sede o identificador',
    todasLasSedes: 'Todas las sedes',
    sede: 'Sede',
    columnaEquipo: 'Activo / ubicación',
    columnaAcciones: 'Acciones',
    todosLosPisos: 'Todos los pisos',
    piso: 'Piso',
    todasEspecialidades: 'Todas las especialidades',
    sinEspecialidad: 'Sin especialidad',
    especialidad: 'Especialidad',
    limpiarFiltros: 'Limpiar filtros',
    limpiar: 'Limpiar búsqueda',
    reimprimir: 'Reimprimir',
    editar: 'Editar etiqueta',
    verDetalle: 'Ver detalle de la etiqueta',
    eliminar: 'Eliminar etiqueta',
    cargando: 'Cargando etiquetas registradas...',
    vacio: 'Aún no hay etiquetas registradas en tu cuenta.',
    sinResultados: 'Ninguna etiqueta coincide con la búsqueda.',
    resultados: (mostradas, total, registradas) =>
      total === registradas ? `${total} etiquetas` : `${total} de ${registradas} etiquetas`,
    pagina: (actual, total) => `Página ${actual} de ${total}`,
    anterior: 'Página anterior',
    siguiente: 'Página siguiente',
  },
  en: {
    titulo: 'Registered labels',
    ayuda: 'Search or filter a label and select it to print it again without duplicating the record.',
    nueva: 'Just registered',
    buscar: 'Search asset, zone, site or ID',
    buscarDetalle: 'Search by asset, zone, floor, site or identifier',
    todasLasSedes: 'All sites',
    sede: 'Site',
    columnaEquipo: 'Asset / location',
    columnaAcciones: 'Actions',
    todosLosPisos: 'All floors',
    piso: 'Floor',
    todasEspecialidades: 'All specialties',
    sinEspecialidad: 'No specialty',
    especialidad: 'Specialty',
    limpiarFiltros: 'Clear filters',
    limpiar: 'Clear search',
    reimprimir: 'Reprint',
    editar: 'Edit label',
    verDetalle: 'View label details',
    eliminar: 'Delete label',
    cargando: 'Loading registered labels...',
    vacio: 'There are no labels registered in your account yet.',
    sinResultados: 'No label matches the search.',
    resultados: (mostradas, total, registradas) =>
      total === registradas ? `${total} labels` : `${total} of ${registradas} labels`,
    pagina: (actual, total) => `Page ${actual} of ${total}`,
    anterior: 'Previous page',
    siguiente: 'Next page',
  },
};

const normalizar = (valor) =>
  String(valor ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Registro persistente de etiquetas QR de la cuenta (datos reales de Firestore).
 * Busca, filtra por sede y pagina para que el listado no crezca sin límite en pantalla.
 */
export default function HistorialQR({
  etiquetas, cargando, idioma = 'es', isOffline = false, resaltadoId = null,
  onSeleccionar, onEditar, onEliminar,
}) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const fase = useEsqueleto(cargando); // esqueleto de carga (RD-066)
  const [busqueda, setBusqueda] = useState('');
  const [sede, setSede] = useState('');
  const [piso, setPiso] = useState('');
  const [especialidad, setEspecialidad] = useState('');
  // Si se llega desde "Ver en el registro", se abre la página que contiene esa etiqueta.
  const [pagina, setPagina] = useState(() => {
    const posicion = etiquetas.findIndex((e) => e.id === resaltadoId);
    return posicion > 0 ? Math.floor(posicion / POR_PAGINA) : 0;
  });

  const sedes = [...new Set(etiquetas.map((e) => e.Sede))].sort((a, b) => a.localeCompare(b, idioma));

  const pisos = [...new Set(etiquetas.map((e) => e.Piso))].sort((a, b) => String(a).localeCompare(String(b), idioma, { numeric: true }));
  const especialidades = [...new Set(etiquetas.map((e) => e.Especialidad_Nombre).filter(Boolean))].sort((a, b) => a.localeCompare(b, idioma));
  const hayFiltros = Boolean(sede || piso || especialidad);

  const termino = normalizar(busqueda.trim());
  const filtradas = etiquetas.filter((e) => {
    if (sede && e.Sede !== sede) return false;
    if (piso && e.Piso !== piso) return false;
    if (especialidad === SIN_ESPECIALIDAD ? Boolean(e.Especialidad_Nombre) : (especialidad && e.Especialidad_Nombre !== especialidad)) return false;
    if (!termino) return true;
    return normalizar(`${e.Equipo} ${e.Zona} ${e.Piso} ${e.Sede} ${textoBuscableQR(e)} ${e.Especialidad_Nombre ?? ''}`).includes(termino);
  });

  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA));
  const paginaActual = Math.min(pagina, totalPaginas - 1);
  const visibles = filtradas.slice(paginaActual * POR_PAGINA, (paginaActual + 1) * POR_PAGINA);

  const cambiarBusqueda = (valor) => {
    setBusqueda(valor);
    setPagina(0);
  };

  const cambiarFiltro = (establecer) => (valor) => {
    establecer(valor);
    setPagina(0);
  };

  const limpiarFiltros = () => {
    setSede('');
    setPiso('');
    setEspecialidad('');
    setPagina(0);
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm" aria-labelledby="titulo-historial-qr">
      <div className="border-b border-slate-100 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="titulo-historial-qr" className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900">
            {t.titulo}
          </h2>
          {fase === 'listo' && (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600" aria-live="polite">
              {t.resultados(visibles.length, filtradas.length, etiquetas.length)}
            </span>
          )}
        </div>
        <p className="mt-1 text-sm font-medium text-slate-600">{t.ayuda}</p>

        {etiquetas.length > 0 && (
          <BarraFiltros
            className="mt-4"
            buscador={<BuscadorLista valor={busqueda} onChange={cambiarBusqueda} placeholder={t.buscar} ariaLabel={t.buscarDetalle} textoLimpiar={t.limpiar} />}
            hayFiltros={hayFiltros}
            onLimpiar={limpiarFiltros}
            textoLimpiar={t.limpiarFiltros}
          >
            {sedes.length > 1 && (
              <FiltroLista etiqueta={t.sede} valor={sede} onChange={cambiarFiltro(setSede)}
                opciones={[{ valor: '', etiqueta: t.todasLasSedes }, ...sedes.map((nombre) => ({ valor: nombre, etiqueta: nombre }))]} />
            )}
            {pisos.length > 1 && (
              <FiltroLista etiqueta={t.piso} valor={piso} onChange={cambiarFiltro(setPiso)}
                opciones={[{ valor: '', etiqueta: t.todosLosPisos }, ...pisos.map((nombre) => ({ valor: nombre, etiqueta: nombre }))]} />
            )}
            {especialidades.length > 0 && (
              <FiltroLista etiqueta={t.especialidad} valor={especialidad} onChange={cambiarFiltro(setEspecialidad)}
                opciones={[{ valor: '', etiqueta: t.todasEspecialidades }, { valor: SIN_ESPECIALIDAD, etiqueta: t.sinEspecialidad }, ...especialidades.map((nombre) => ({ valor: nombre, etiqueta: nombre }))]} />
            )}
          </BarraFiltros>
        )}
      </div>

      <ConEsqueleto fase={fase} idioma={idioma} etiqueta={t.cargando} esqueleto={<EsqueletoTabla filas={5} sinMarco />}>
        {etiquetas.length === 0 ? (
          <p className="p-6 text-center text-sm font-medium text-slate-500">{t.vacio}</p>
        ) : filtradas.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-8 text-center">
            <SearchX className="h-6 w-6 text-slate-400" />
            <p className="text-sm font-medium text-slate-500">{t.sinResultados}</p>
          </div>
        ) : (
          <>
            <TablaLista
              sinMarco
              columnas={[
                { clave: 'id', etiqueta: 'ID', className: 'hidden w-28 sm:table-cell' },
                { clave: 'equipo', etiqueta: t.columnaEquipo },
                { clave: 'especialidad', etiqueta: t.especialidad, className: 'hidden w-52 md:table-cell' },
                { clave: 'acciones', etiqueta: t.columnaAcciones, soloLector: true, className: 'hidden w-64 sm:table-cell' },
              ]}
            >
              {visibles.map((etiqueta) => {
                const resaltada = resaltadoId === etiqueta.id;

                return (
                  <FilaLista key={etiqueta.id} onClick={() => onSeleccionar(etiqueta)} resaltada={resaltada}>
                    <CeldaId codigo={codigoQR(etiqueta)} className="hidden sm:table-cell" />
                    <CeldaLista>
                      <p className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <button type="button" aria-label={`${t.verDetalle}: ${etiqueta.Equipo}`} className={`block max-w-full fx-texto text-left ${CLASE_TEXTO_TOCABLE}`}>{etiqueta.Equipo}</button>
                        {resaltada && <span className="shrink-0 rounded-full bg-cyan-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">{t.nueva}</span>}
                      </p>
                      <p className="fx-texto text-xs font-medium text-slate-500">{etiqueta.Sede} · {etiqueta.Piso} · {etiqueta.Zona}</p>
                    </CeldaLista>
                    <CeldaLista className="hidden md:table-cell">
                      {etiqueta.Especialidad_Nombre
                        ? <span className="inline-flex max-w-full items-center fx-texto rounded-lg border border-cyan-100 bg-cyan-50 px-2.5 py-1 text-xs font-bold text-cyan-700">{etiqueta.Especialidad_Nombre}</span>
                        : <span className="text-xs font-medium text-slate-400">{t.sinEspecialidad}</span>}
                    </CeldaLista>
                    <CeldaLista className="hidden sm:table-cell">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); onSeleccionar(etiqueta); }}
                          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-100 hover:text-cyan-700"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> {t.reimprimir}
                        </button>
                        <GloboInfo texto={t.editar}>{(propiedades) => (<button {...propiedades}
                          type="button"
                          onClick={(e) => { e.stopPropagation(); onEditar(etiqueta); }}
                          disabled={isOffline}
                          aria-label={`${t.editar}: ${etiqueta.Equipo}`}
                          className="rounded-xl p-2 text-slate-400 transition-all hover:bg-cyan-50 hover:text-cyan-600 active:scale-95 disabled:pointer-events-none disabled:opacity-40"
                        >
                          <PenLine className="h-4.5 w-4.5" />
                        </button>)}</GloboInfo>
                        <GloboInfo texto={t.eliminar}>{(propiedades) => (<button {...propiedades}
                          type="button"
                          onClick={(e) => { e.stopPropagation(); onEliminar(etiqueta); }}
                          disabled={isOffline}
                          aria-label={`${t.eliminar}: ${etiqueta.Equipo}`}
                          className="rounded-xl p-2 text-slate-400 transition-all hover:bg-red-50 hover:text-red-600 active:scale-95 disabled:pointer-events-none disabled:opacity-40"
                        >
                          <Trash2 className="h-4.5 w-4.5" />
                        </button>)}</GloboInfo>
                      </div>
                    </CeldaLista>
                  </FilaLista>
                );
              })}
            </TablaLista>

            {totalPaginas > 1 && (
              <nav className="flex items-center justify-between gap-3 border-t border-slate-100 p-4 sm:px-6" aria-label={t.titulo}>
                <BotonIcono
                  etiqueta={t.anterior}
                  alineacion="izquierda"
                  onClick={() => setPagina(paginaActual - 1)}
                  disabled={paginaActual === 0}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </BotonIcono>
                <span className="text-sm font-semibold text-slate-500">{t.pagina(paginaActual + 1, totalPaginas)}</span>
                <BotonIcono
                  etiqueta={t.siguiente}
                  alineacion="derecha"
                  onClick={() => setPagina(paginaActual + 1)}
                  disabled={paginaActual >= totalPaginas - 1}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </BotonIcono>
              </nav>
            )}
          </>
        )}
      </ConEsqueleto>
    </section>
  );
}
