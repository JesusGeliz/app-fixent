import { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';

const valorFecha = (valor) => {
  if (!valor) return 0;
  if (typeof valor === 'number') return valor;
  if (typeof valor.toMillis === 'function') return valor.toMillis();
  return 0;
};

/**
 * Listener en tiempo real de una colección operativa, aislado por cuenta
 * (`idCuenta`). Cancela la suscripción al desmontar o al cambiar de cuenta y
 * reporta los fallos al llamador para mostrar retroalimentación visual.
 *
 * @param {object} opciones
 * @param {string} opciones.coleccion  Nombre de la colección (usar COLECCIONES).
 * @param {string|null} opciones.idCuenta  Sin cuenta resuelta no se suscribe.
 * @param {(id: string, data: object, metadata: object) => object} [opciones.normalizar]
 * @param {boolean} [opciones.conMetadatos]  Pide también los cambios de metadatos (p. ej. `hasPendingWrites`, para saber qué
 *   escrituras locales aún no confirmó el servidor). Cuesta un render extra al confirmarse: solo para tickets.
 * @param {string} [opciones.ordenarPor]  Campo de fecha, orden descendente.
 * @param {(error: Error, coleccion: string) => void} [opciones.alError]
 */
export function useColeccionDeCuenta({
  coleccion,
  idCuenta,
  normalizar = (id, data) => ({ id, ...data }),
  ordenarPor = null,
  conMetadatos = false,
  alError,
}) {
  const [datos, setDatos] = useState([]);
  const [cargando, setCargando] = useState(true);

  // Referencias a los últimos callbacks: evitan re-suscribirse en cada render.
  const alErrorRef = useRef(alError);
  const normalizarRef = useRef(normalizar);
  useEffect(() => {
    alErrorRef.current = alError;
    normalizarRef.current = normalizar;
  });

  useEffect(() => {
    if (!idCuenta) return undefined;

    const consulta = query(collection(db, coleccion), where('idCuenta', '==', idCuenta));

    const cancelar = onSnapshot(consulta, { includeMetadataChanges: conMetadatos }, (snap) => {
      const filas = snap.docs.map((d) => normalizarRef.current(d.id, d.data(), d.metadata));
      setDatos(
        ordenarPor
          ? [...filas].sort((a, b) => valorFecha(b[ordenarPor]) - valorFecha(a[ordenarPor]))
          : filas,
      );
      setCargando(false);
    }, (error) => {
      console.error(`[Fixent][${coleccion}] Listener en tiempo real fallido:`, error);
      setCargando(false);
      alErrorRef.current?.(error, coleccion);
    });

    return cancelar;
  }, [coleccion, idCuenta, ordenarPor, conMetadatos]);

  return { datos, cargando };
}
