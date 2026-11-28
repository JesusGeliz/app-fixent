import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db, COLECCIONES } from '../firebase';

/**
 * Estado de jornada de las cuentas de acceso de la empresa, en tiempo real: [{ uid, rol, estadoTurno, desde }].
 * Devuelve null mientras no está disponible (sin permiso de administración, reglas sin desplegar o error):
 * la pantalla lo trata como «dato no disponible» y no inventa un conteo.
 */
export function useJornadaEquipo({ idCuenta, habilitado }) {
  const [cuentas, setCuentas] = useState(null);

  useEffect(() => {
    if (!habilitado || !idCuenta) return undefined;
    const consulta = query(collection(db, COLECCIONES.USUARIOS), where('idCuenta', '==', idCuenta));
    const cancelar = onSnapshot(consulta, (snap) => {
      setCuentas(snap.docs.map((d) => ({
        uid: d.id,
        rol: d.data().rol ?? null,
        estadoTurno: d.data().estadoTurno ?? 'inactivo',
        desde: d.data().estadoTurnoDesde ?? null,
      })));
    }, (error) => {
      console.error('[Fixent][Jornada] No se pudo leer la jornada del equipo:', error);
      setCuentas(null);
    });
    return cancelar;
  }, [idCuenta, habilitado]);

  return habilitado ? cuentas : null;
}
