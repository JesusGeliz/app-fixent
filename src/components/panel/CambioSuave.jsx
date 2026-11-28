/**
 * Regla única de transición de Fixent (RD-062): todo cambio de contenido dentro de una misma pantalla (sección,
 * pestaña, filtro, periodo) entra con el mismo desvanecimiento corto (280 ms, clase `fx-cambio` de index.css).
 * La transición corre cada vez que cambia `clave`; sin cambio de clave no hace nada. Se apaga sola con el
 * interruptor «Animaciones» o con «reducir movimiento» del dispositivo.
 * `className` se usa para que el contenedor conserve el diseño de su padre (p. ej. `flex flex-1 flex-col`).
 */
export default function CambioSuave({ clave, className = '', children }) {
  return <div key={clave} className={`fx-cambio ${className}`}>{children}</div>;
}
