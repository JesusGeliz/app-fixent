/**
 * Estilo único de lista de Fixent (tickets, etiquetas QR, técnicos, empleados, administradores,
 * especialidades y resultados de búsqueda): tabla con encabezado, filas clicables que abren
 * el detalle, código (ID) en la primera columna y acciones a la derecha. Sin scroll horizontal:
 * las columnas secundarias se ocultan en pantallas pequeñas.
 */

/**
 * `encabezadoFijo`: la fila de títulos se queda visible bajo el encabezado de la sección mientras la tabla
 * hace scroll (usa --alto-encabezado-seccion, que mide EncabezadoSeccion). Solo se usa en tablas largas.
 *
 * `sangria` (px): cuando la tabla va dentro de una tarjeta con relleno, la tabla se extiende ese ancho a cada lado
 * hasta los bordes de la tarjeta. Así la franja gris del encabezado anclado llega de borde a borde, sin huecos
 * blancos a los lados por donde asome el contenido que pasa por debajo, y no hay ningún salto entre «anclado» y
 * «sin anclar» que animar (RD-067). Debe valer lo mismo que el relleno de la tarjeta (TarjetaPanel: 16 px).
 */
export function TablaLista({ columnas, children, sinMarco = false, densa = false, encabezadoFijo = false, sangria = 0 }) {
  const claseCelda = encabezadoFijo
    ? 'sticky top-[var(--alto-encabezado-seccion,0px)] z-[31] border-b border-slate-100 bg-slate-50'
    : '';
  const tabla = (
    <table
      className={`table-fixed text-left ${sangria > 0 ? '' : 'w-full'} ${encabezadoFijo ? 'border-separate border-spacing-0' : 'border-collapse'} ${densa ? '[&_td]:!py-2 [&_th]:!py-2' : ''}`}
      style={sangria > 0 ? { width: `calc(100% + ${sangria * 2}px)`, marginInline: -sangria } : undefined}
    >
      <thead>
        <tr className={encabezadoFijo ? '' : 'border-b border-slate-100 bg-slate-50/50'}>
          {columnas.map((columna) => (
            <th key={columna.clave} className={`px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500 sm:px-5 ${claseCelda} ${columna.className ?? ''}`}>
              {columna.soloLector ? <span className="sr-only">{columna.etiqueta}</span> : columna.etiqueta}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">{children}</tbody>
    </table>
  );
  return sinMarco ? tabla : <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">{tabla}</div>;
}

export function FilaLista({ onClick, resaltada = false, id, children }) {
  // Con `onClick` la fila es navegable con el teclado (RD-062): se enfoca con Tab, las flechas pasan a la
  // anterior o siguiente (hook useFlechasEnListas) y Enter o espacio la abren, igual que un clic.
  const alPulsarTecla = (evento) => {
    if (!onClick || evento.target !== evento.currentTarget) return; // los botones de dentro de la fila siguen siendo suyos
    if (evento.key === 'Enter' || evento.key === ' ') {
      evento.preventDefault();
      onClick(evento);
    }
  };
  return (
    <tr
      id={id}
      onClick={onClick}
      onKeyDown={onClick ? alPulsarTecla : undefined}
      tabIndex={onClick ? 0 : undefined}
      data-fila={onClick ? '' : undefined}
      className={`group transition-colors hover:bg-slate-50/80 ${onClick ? 'cursor-pointer' : ''} ${resaltada ? 'bg-cyan-50/70 ring-1 ring-inset ring-cyan-200' : ''}`}
    >
      {children}
    </tr>
  );
}

export function CeldaLista({ className = '', children }) {
  return <td className={`px-4 py-3.5 align-middle sm:px-5 ${className}`}>{children}</td>;
}

/** Código corto del registro (TCK-001, QR-001, TEC-001…). El ID interno no se muestra en las listas (RD-031). */
export function CeldaId({ codigo, className = '' }) {
  return (
    <CeldaLista className={className}>
      <span className="fx-texto inline-block max-w-full rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">{codigo}</span>
    </CeldaLista>
  );
}
