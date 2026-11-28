import { useEffect, useMemo, useRef } from 'react';
import { avisosDeConciliacion, conciliarCierres, esCierrePendiente, guardarRegistrados, leerRegistrados } from '../utils/cierresPendientes';

const almacenLocal = () => {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
};

/**
 * Cierres de esta persona en cola (Paso 3.3 · 1C). Devuelve los tickets «Cerrados» que el servidor aún no confirma y, cada vez
 * que cambian los tickets, avisa (`alAvisar` recibe los toasts) de los cierres que el servidor confirmó o rechazó, incluso si
 * la aplicación se recargó entre medias. Los anota en el almacenamiento local del dispositivo; sin él solo se pierde el aviso
 * posterior a una recarga.
 * @param {{ tickets: object[], uid: string|undefined, listo: boolean, alAvisar: (avisos: object[]) => void }} opciones
 */
export function useCierresPendientes({ tickets, uid, listo, alAvisar }) {
  const pendientes = useMemo(() => tickets.filter((t) => esCierrePendiente(t, uid)), [tickets, uid]);
  const avisar = useRef(alAvisar);
  useEffect(() => { avisar.current = alAvisar; });

  useEffect(() => {
    if (!listo || !uid) return;
    const almacen = almacenLocal();
    const resultado = conciliarCierres({ registrados: leerRegistrados(almacen, uid), tickets, uid, ahora: Date.now() });
    // Se guarda antes de avisar: si el efecto corre dos veces (modo estricto, otra pestaña) el aviso sale una sola vez.
    guardarRegistrados(almacen, uid, resultado.registrados);
    const avisos = avisosDeConciliacion(resultado);
    if (avisos.length > 0) avisar.current?.(avisos);
  }, [tickets, uid, listo]);

  return pendientes;
}
