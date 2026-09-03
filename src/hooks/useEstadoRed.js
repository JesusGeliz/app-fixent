import { useCallback, useEffect, useRef, useState } from 'react';

const MS_AVISO_RESTAURADA = 4000;

const sinRedAhora = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/**
 * Fuente única de verdad del estado de red para toda la plataforma.
 *
 * La detección es puramente lógica (navigator.onLine + eventos del navegador):
 * no depende del layout, de media queries ni de las dimensiones de pantalla.
 * Los eventos `online`/`offline` no se entregan cuando la pestaña está oculta,
 * por lo que se reconcilia el estado al recuperar foco o visibilidad.
 */
export function useEstadoRed() {
  const [isOffline, setIsOffline] = useState(sinRedAhora);
  const [conexionRestaurada, setConexionRestaurada] = useState(false);

  const sinRedRef = useRef(isOffline);
  const temporizadorRef = useRef(null);

  const sincronizar = useCallback((sinRed) => {
    if (sinRedRef.current === sinRed) return;
    sinRedRef.current = sinRed;

    clearTimeout(temporizadorRef.current);
    setIsOffline(sinRed);
    setConexionRestaurada(!sinRed);

    if (!sinRed) {
      temporizadorRef.current = setTimeout(() => setConexionRestaurada(false), MS_AVISO_RESTAURADA);
    }
  }, []);

  useEffect(() => {
    const alPerderRed = () => sincronizar(true);
    const alRecuperarRed = () => sincronizar(false);
    const reconciliar = () => sincronizar(sinRedAhora());

    window.addEventListener('offline', alPerderRed);
    window.addEventListener('online', alRecuperarRed);
    window.addEventListener('focus', reconciliar);
    document.addEventListener('visibilitychange', reconciliar);

    reconciliar();

    return () => {
      window.removeEventListener('offline', alPerderRed);
      window.removeEventListener('online', alRecuperarRed);
      window.removeEventListener('focus', reconciliar);
      document.removeEventListener('visibilitychange', reconciliar);
      clearTimeout(temporizadorRef.current);
    };
  }, [sincronizar]);

  // Permite que un fallo de red reportado por el SDK (auth/network-request-failed)
  // alimente el mismo estado que los eventos del navegador.
  const reportarFalloDeRed = useCallback(() => sincronizar(true), [sincronizar]);

  return { isOffline, conexionRestaurada, reportarFalloDeRed };
}
