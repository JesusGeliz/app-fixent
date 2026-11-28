import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';

// Variantes visuales: reproducen los campos y filtros existentes de Fixent.
const VARIANTES = {
  campo: 'w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900',
  filtro: 'w-full rounded-full border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-700',
  compacto: 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700',
  // Se lee como parte del título de una sección («Hoy ▾ · domingo 22 de noviembre»): mismo cuerpo que el texto que lo rodea.
  titulo: 'rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-sm font-bold text-slate-900 shadow-sm hover:border-slate-300',
};

// Un filtro con un valor distinto del predeterminado se resalta en cian, para que se vea que hay un filtro puesto.
const FILTRO_ACTIVO = 'w-full rounded-full border border-cyan-300 bg-cyan-50/60 py-2.5 px-4 text-sm font-semibold text-cyan-800';

const ALTO_MAXIMO_LISTA = 256;

/**
 * Selector desplegable con el diseño de Fixent (sustituye al <select> nativo).
 * Teclado: ↑ ↓ Inicio Fin, Enter/Espacio para elegir, Esc para cerrar.
 * La lista se renderiza en un portal para no quedar recortada por modales con scroll.
 *
 * Una opción con `alElegir` es una acción, no un valor: se dibuja al final, separada por una línea fina, con su
 * `icono` y una flecha, y al elegirla se llama a `alElegir()` sin cambiar el valor del selector.
 *
 * Con `multiple`, `valor` es una lista de valores y `onChange` recibe la lista nueva: cada opción se marca o se
 * desmarca sin cerrar la lista (Esc, clic fuera o Tab la cierran) y el campo muestra los nombres elegidos. `maximo`
 * limita cuántas se pueden marcar (las demás quedan atenuadas); `placeholder` se ve mientras no hay ninguna.
 *
 * @param {Array<{valor: string, etiqueta: string, icono?: import('react').ElementType, alElegir?: () => void}>} opciones
 */
export default function Desplegable({
  id, valor, opciones, onChange, deshabilitado = false, ariaLabel, variante = 'campo', className = '', resaltado = false, anchoLista = 160,
  multiple = false, maximo = null, placeholder = '',
}) {
  const idGenerado = useId();
  const idCampo = id ?? `desplegable-${idGenerado}`;
  const idLista = `${idCampo}-lista`;

  const [abierto, setAbierto] = useState(false);
  const [indiceActivo, setIndiceActivo] = useState(0);
  const [posicion, setPosicion] = useState({ top: 0, left: 0, width: 0, arriba: false });

  const disparadorRef = useRef(null);
  const listaRef = useRef(null);

  const valores = multiple && Array.isArray(valor) ? valor : [];
  const alcanzoMaximo = multiple && maximo !== null && valores.length >= maximo;
  const indiceSeleccionado = multiple
    ? opciones.findIndex((o) => !o.alElegir && valores.includes(o.valor))
    : opciones.findIndex((o) => o.valor === valor);
  const seleccionada = indiceSeleccionado >= 0 ? opciones[indiceSeleccionado] : null;
  // En el orden en que se marcaron (en una lista de especialidades, la primera es la principal).
  const textoDisparador = multiple
    ? valores.map((v) => opciones.find((o) => !o.alElegir && o.valor === v)?.etiqueta).filter(Boolean).join(', ')
    : (seleccionada?.etiqueta ?? '');

  const calcularPosicion = useCallback(() => {
    const caja = disparadorRef.current?.getBoundingClientRect();
    if (!caja) return;
    const espacioAbajo = window.innerHeight - caja.bottom;
    const arriba = espacioAbajo < Math.min(ALTO_MAXIMO_LISTA, opciones.length * 40 + 16) && caja.top > espacioAbajo;
    setPosicion({
      top: arriba ? caja.top - 6 : caja.bottom + 6,
      left: caja.left,
      width: caja.width,
      arriba,
    });
  }, [opciones.length]);

  const abrir = () => {
    if (deshabilitado || opciones.length === 0) return;
    calcularPosicion();
    setIndiceActivo(indiceSeleccionado >= 0 ? indiceSeleccionado : 0);
    setAbierto(true);
  };

  const cerrar = useCallback(() => setAbierto(false), []);

  const elegir = (indice) => {
    const opcion = opciones[indice];
    if (!opcion) return;
    if (opcion.alElegir) {
      opcion.alElegir();
    } else if (multiple) {
      // Marcar o desmarcar: la lista sigue abierta para elegir varias de una vez.
      const marcada = valores.includes(opcion.valor);
      if (!marcada && alcanzoMaximo) return;
      onChange(marcada ? valores.filter((v) => v !== opcion.valor) : [...valores, opcion.valor]);
      return;
    } else {
      onChange(opcion.valor);
    }
    setAbierto(false);
    disparadorRef.current?.focus();
  };

  // Cierre al hacer clic fuera y reubicación al hacer scroll o redimensionar.
  useEffect(() => {
    if (!abierto) return undefined;

    const alPulsarFuera = (evento) => {
      if (disparadorRef.current?.contains(evento.target) || listaRef.current?.contains(evento.target)) return;
      cerrar();
    };
    const alMoverPantalla = (evento) => {
      // Al redimensionar, el destino del evento es `window`, que no es un nodo: `contains` lanzaría un error.
      if (evento.target instanceof Node && listaRef.current?.contains(evento.target)) return;
      calcularPosicion();
    };

    document.addEventListener('mousedown', alPulsarFuera);
    window.addEventListener('resize', alMoverPantalla);
    window.addEventListener('scroll', alMoverPantalla, true);
    return () => {
      document.removeEventListener('mousedown', alPulsarFuera);
      window.removeEventListener('resize', alMoverPantalla);
      window.removeEventListener('scroll', alMoverPantalla, true);
    };
  }, [abierto, calcularPosicion, cerrar]);

  // Mantiene visible la opción activa al navegar con el teclado.
  useEffect(() => {
    if (!abierto) return;
    listaRef.current?.querySelector(`[data-indice="${indiceActivo}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [abierto, indiceActivo]);

  const alPulsarTecla = (evento) => {
    const ultimo = opciones.length - 1;

    if (!abierto) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(evento.key)) {
        evento.preventDefault();
        abrir();
      }
      return;
    }

    switch (evento.key) {
      case 'ArrowDown':
        evento.preventDefault();
        setIndiceActivo((previo) => Math.min(previo + 1, ultimo));
        break;
      case 'ArrowUp':
        evento.preventDefault();
        setIndiceActivo((previo) => Math.max(previo - 1, 0));
        break;
      case 'Home':
        evento.preventDefault();
        setIndiceActivo(0);
        break;
      case 'End':
        evento.preventDefault();
        setIndiceActivo(ultimo);
        break;
      case 'Enter':
      case ' ':
        evento.preventDefault();
        elegir(indiceActivo);
        break;
      case 'Escape':
        // No debe cerrar un modal contenedor: solo la lista.
        evento.preventDefault();
        evento.stopPropagation();
        cerrar();
        break;
      case 'Tab':
        cerrar();
        break;
      default:
    }
  };

  const estiloLista = {
    position: 'fixed',
    left: posicion.left,
    width: Math.max(posicion.width, anchoLista),
    ...(posicion.arriba ? { bottom: window.innerHeight - posicion.top } : { top: posicion.top }),
  };

  return (
    <div className={className}>
      <button
        ref={disparadorRef}
        id={idCampo}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-label={ariaLabel}
        aria-activedescendant={abierto ? `${idCampo}-opcion-${indiceActivo}` : undefined}
        disabled={deshabilitado}
        onClick={() => (abierto ? cerrar() : abrir())}
        onKeyDown={alPulsarTecla}
        className={`flex items-center justify-between gap-2 text-left outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500/50 disabled:cursor-not-allowed disabled:opacity-60 ${resaltado && variante === 'filtro' ? FILTRO_ACTIVO : VARIANTES[variante]} ${abierto ? 'border-cyan-500 bg-white ring-1 ring-cyan-500/50' : ''}`}
      >
        <span className={`min-w-0 fx-texto ${multiple && !textoDisparador ? 'text-slate-400' : ''}`}>{textoDisparador || (multiple ? placeholder : '')}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${abierto ? 'rotate-180 text-cyan-600' : ''}`} />
      </button>

      {abierto && createPortal(
        <ul
          ref={listaRef}
          id={idLista}
          role="listbox"
          aria-label={ariaLabel}
          aria-multiselectable={multiple || undefined}
          style={estiloLista}
          className="custom-scrollbar z-[300] max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl shadow-slate-900/10 animate-in fade-in zoom-in-95 duration-150"
        >
          {opciones.map((opcion, indice) => {
            const esAccion = Boolean(opcion.alElegir);
            const esSeleccionada = !esAccion && (multiple ? valores.includes(opcion.valor) : opcion.valor === valor);
            // Con el máximo alcanzado, lo que no está marcado no se puede añadir (sí desmarcar lo marcado).
            const esBloqueada = multiple && !esAccion && !esSeleccionada && alcanzoMaximo;
            const esActiva = indice === indiceActivo;
            const Icono = opcion.icono;
            // La primera acción abre un bloque aparte, separado de los valores por una línea fina.
            const abreBloqueDeAcciones = esAccion && !opciones[indice - 1]?.alElegir && indice > 0;

            return (
              <li
                key={opcion.valor}
                id={`${idCampo}-opcion-${indice}`}
                data-indice={indice}
                role="option"
                aria-selected={esSeleccionada}
                aria-disabled={esBloqueada || undefined}
                onMouseEnter={() => setIndiceActivo(indice)}
                onMouseDown={(evento) => evento.preventDefault()}
                onClick={() => elegir(indice)}
                className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${esBloqueada ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'} ${
                  esActiva && !esBloqueada ? 'bg-cyan-50 text-cyan-700' : 'text-slate-700'
                } ${esSeleccionada ? 'font-bold' : ''} ${abreBloqueDeAcciones ? 'relative mt-2 before:absolute before:inset-x-1 before:-top-1 before:h-px before:bg-slate-200' : ''}`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {multiple && !esAccion && (
                    // Casilla: deja claro que se pueden marcar varias.
                    <span aria-hidden="true" className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${esSeleccionada ? 'border-cyan-600 bg-cyan-600 text-white' : 'border-slate-300 bg-white'}`}>
                      {esSeleccionada && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                  )}
                  {Icono && <Icono className="h-4 w-4 shrink-0 text-cyan-600" aria-hidden="true" />}
                  <span className="fx-texto">{opcion.etiqueta}</span>
                </span>
                {esSeleccionada && !multiple && <Check className="h-4 w-4 shrink-0 text-cyan-600" />}
                {esAccion && <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />}
              </li>
            );
          })}
        </ul>,
        document.body,
      )}
    </div>
  );
}
