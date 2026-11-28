import { createContext, useContext, useEffect, useRef } from 'react';

// Zona con scroll del Panel, compartida con las pantallas para que una vista nueva dentro de la misma sección (otra
// pestaña, el detalle de un técnico) empiece arriba y no donde estaba la anterior (RD-067).
export const ContextoDesplazamiento = createContext(null);

/**
 * Cuando `clave` cambia, la zona con scroll vuelve al inicio. En el primer render no hace nada (la navegación entre
 * secciones ya sube sola en `irASeccion`), para no pelear con una llegada que debe quedar en otro punto.
 */
export const useSubirAlCambiar = (clave) => {
  const contenedor = useContext(ContextoDesplazamiento);
  const anterior = useRef(clave);
  useEffect(() => {
    if (anterior.current === clave) return;
    anterior.current = clave;
    contenedor?.current?.scrollTo({ top: 0 });
  }, [clave, contenedor]);
};
