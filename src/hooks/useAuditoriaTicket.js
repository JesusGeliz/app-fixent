import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db, COLECCIONES } from '../firebase';

/**
 * Bitácora de auditoría de UN ticket en tiempo real (solo administradores; las reglas lo exigen). Filtra por
 * empresa y ticket (sin índices compuestos). Devuelve `{ auditoria, cargando }`; `auditoria` es null mientras
 * no esté disponible (sin permiso, sin sesión de empresa o fallo de lectura), para que el seguimiento se
 * arme con las marcas del propio ticket en lugar de quedar roto.
 */
export function useAuditoriaTicket({ idCuenta, idTicket, activo }) {
  const clave = `${idCuenta}/${idTicket}`;
  const [estado, setEstado] = useState({ clave: '', registros: null });

  useEffect(() => {
    if (!activo || !idCuenta || !idTicket) return undefined;
    const consulta = query(
      collection(db, COLECCIONES.AUDITORIA_TICKETS),
      where('idCuenta', '==', idCuenta),
      where('ID_Ticket', '==', idTicket),
    );
    return onSnapshot(
      consulta,
      (snap) => setEstado({ clave, registros: snap.docs.map((d) => ({ id: d.id, ...d.data() })) }),
      (error) => {
        console.error('[Fixent][Auditoría] No se pudo leer el seguimiento del ticket:', error);
        setEstado({ clave, registros: null });
      },
    );
  }, [activo, idCuenta, idTicket, clave]);

  // Datos de otro ticket (cambio de selección) no se muestran mientras llega el nuevo snapshot.
  const vigente = activo && estado.clave === clave;
  return { auditoria: vigente ? estado.registros : null, cargando: activo && !vigente };
}
