import { useEffect, useRef, useState } from 'react';
import { actualizarPreferenciasPerfil } from '../firebase';

// «Desde tu última visita» (RD-035): el sistema guarda en el perfil de la persona (`usuarios/{uid}.ultimaVisita`)
// el momento en que dejó de mirar la aplicación (pestaña oculta o cerrada) y, al volver, marca como nuevo lo
// ocurrido desde entonces. El punto de referencia se fija al cargar la sesión y NO se mueve mientras se trabaja
// (así lo nuevo no desaparece a mitad de lectura); solo se renueva si la pestaña estuvo oculta más de 30 minutos.
// Se guarda solo al ocultarse la pestaña: unas pocas escrituras por día y persona.

const AUSENCIA_QUE_RENUEVA_MS = 30 * 60000;

/** Devuelve el instante (ms) de la visita anterior, o null si aún no hay ninguna registrada. */
export function useUltimaVisita({ usuario, perfil }) {
  const [referencia, setReferencia] = useState(undefined);
  const ocultadoEn = useRef(null);

  // Ajuste de estado durante el render (patrón oficial): se fija una sola vez, cuando el perfil ya cargó.
  if (referencia === undefined && perfil) setReferencia(perfil.ultimaVisita ?? null);

  const uid = usuario?.uid;
  useEffect(() => {
    if (!uid) return undefined;
    const guardar = () => {
      actualizarPreferenciasPerfil(uid, { ultimaVisita: Date.now() })
        .catch((error) => console.error('[Fixent][Visita] No se pudo guardar la última visita:', error));
    };
    const alCambiarVisibilidad = () => {
      if (document.visibilityState === 'hidden') {
        ocultadoEn.current = Date.now();
        guardar();
      } else if (ocultadoEn.current && Date.now() - ocultadoEn.current > AUSENCIA_QUE_RENUEVA_MS) {
        setReferencia(ocultadoEn.current);
        ocultadoEn.current = null;
      }
    };
    document.addEventListener('visibilitychange', alCambiarVisibilidad);
    window.addEventListener('pagehide', guardar);
    return () => {
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
      window.removeEventListener('pagehide', guardar);
    };
  }, [uid]);

  return referencia ?? null;
}
