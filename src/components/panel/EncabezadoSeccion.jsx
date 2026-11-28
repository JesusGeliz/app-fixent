// Encabezado único de cada sección del Panel (título, descripción, acción y pestañas).
// Queda anclado arriba mientras el contenido hace scroll: así el título y la navegación
// de segundo nivel nunca se pierden en listas largas. Es el ÚNICO lugar donde se define
// este patrón; el relleno superior vive aquí y el inferior en el contenedor del Panel,
// de modo que el espacio es idéntico en todas las secciones.
import { useEffect, useRef } from 'react';

export default function EncabezadoSeccion({ titulo, descripcion, accion = null, children = null }) {
  const ref = useRef(null);

  // Publica su alto como --alto-encabezado-seccion en el contenedor de la sección. Lo usan las piezas que se
  // anclan o se posicionan justo debajo (encabezado fijo de una tabla, scroll-margin al llegar a una tarjeta).
  useEffect(() => {
    const encabezado = ref.current;
    const contenedor = encabezado?.parentElement;
    if (!encabezado || !contenedor) return undefined;
    const medir = () => contenedor.style.setProperty('--alto-encabezado-seccion', `${encabezado.offsetHeight}px`);
    medir();
    const observador = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir);
    observador?.observe(encabezado);
    return () => {
      observador?.disconnect();
      contenedor.style.removeProperty('--alto-encabezado-seccion');
    };
  }, []);

  return (
    <header
      ref={ref}
      className={`sticky top-0 z-30 -mx-6 bg-[#F8FAFC] px-6 pt-6 lg:-mx-10 lg:px-10 lg:pt-10 ${children ? 'pb-0' : 'pb-3'} space-y-4 [@media(max-height:800px)]:space-y-3 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-4 after:bg-gradient-to-b after:from-[#F8FAFC] after:to-transparent`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 lg:text-4xl [@media(max-height:800px)]:lg:text-3xl">{titulo}</h1>
          {descripcion && <div className="mt-2 text-base text-slate-500 [@media(max-height:800px)]:mt-1 [@media(max-height:800px)]:text-sm">{descripcion}</div>}
        </div>
        {accion}
      </div>
      {children}
    </header>
  );
}
