import { useEffect, useRef } from 'react';
import { avisosDeAsignacion, conciliarAsignaciones, guardarVistos, leerVistos } from '../utils/avisosAsignacion';

const almacenLocal = () => {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
};

/**
 * Avisa al técnico de los servicios nuevos que le asignaron (2E-iii, RD-103). Cada vez que cambian los tickets compara lo que
 * tiene asignado con lo que tenía la última vez en este dispositivo (`avisosAsignacion.js`) y avisa de lo nuevo, también si se
 * lo asignaron con la aplicación cerrada. La primera vez en un dispositivo solo toma nota. Espera a que lleguen los tickets
 * y el registro del técnico: con la lista vacía de la carga se «olvidaría» lo anotado y todo parecería nuevo.
 * @param {{ tickets: object[], uid: string|undefined, idTecnico: string|undefined, listo: boolean, alAvisar: (avisos: object[]) => void }} opciones
 */
export function useAsignacionesNuevas({ tickets, uid, idTecnico, listo, alAvisar }) {
  const avisar = useRef(alAvisar);
  useEffect(() => { avisar.current = alAvisar; });
  // Lo anotado vive también en memoria: si el almacén del navegador falla, los avisos de esta sesión siguen funcionando.
  const vistos = useRef(undefined);

  useEffect(() => {
    if (!listo || !uid || !idTecnico) return;
    const almacen = almacenLocal();
    if (vistos.current === undefined) vistos.current = leerVistos(almacen, uid);
    const resultado = conciliarAsignaciones({ vistos: vistos.current, tickets, idTecnico });
    // Se anota antes de avisar: si el efecto corre dos veces (modo estricto, otra pestaña) el aviso sale una sola vez.
    vistos.current = resultado.vistos;
    guardarVistos(almacen, uid, resultado.vistos);
    const avisos = avisosDeAsignacion({ nuevos: resultado.nuevos, ahora: Date.now() });
    if (avisos.length > 0) avisar.current?.(avisos);
  }, [tickets, uid, idTecnico, listo]);
}
