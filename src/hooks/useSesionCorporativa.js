import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db, COLECCIONES, asegurarPerfilFundador } from '../firebase';

/**
 * Resuelve el perfil de sesión y la cuenta corporativa del usuario autenticado.
 * Si el UID aún no tiene documentos (cuenta previa a la tenencia), los crea
 * una sola vez. Las colecciones operativas filtran por `idCuenta`: una cuenta
 * nueva no hereda notificaciones ni equipo de otra organización.
 */
export function useSesionCorporativa(usuario) {
  const [perfil, setPerfil] = useState(null);
  const [cuenta, setCuenta] = useState(null);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    if (!usuario?.uid) return undefined;

    let cancelado = false;
    const referencia = doc(db, COLECCIONES.USUARIOS, usuario.uid);

    const cancelar = onSnapshot(referencia, async (snap) => {
      if (cancelado) return;

      if (!snap.exists()) {
        try {
          await asegurarPerfilFundador(usuario);
        } catch (error) {
          console.error('No se pudo sellar el perfil fundador:', error);
          setListo(true);
        }
        return;
      }

      setPerfil({ id: snap.id, ...snap.data() });
    }, (error) => {
      console.error('Error de perfil de sesión:', error);
      if (!cancelado) setListo(true);
    });

    return () => {
      cancelado = true;
      cancelar();
    };
  }, [usuario]);

  useEffect(() => {
    if (!perfil?.idCuenta) return undefined;

    const cancelar = onSnapshot(doc(db, COLECCIONES.CUENTAS, perfil.idCuenta), (snap) => {
      setCuenta(snap.exists() ? { id: snap.id, ...snap.data() } : null);
      setListo(true);
    }, (error) => {
      console.error('Error de cuenta corporativa:', error);
      setListo(true);
    });

    return cancelar;
  }, [perfil?.idCuenta]);

  // Sin usuario autenticado, el estado previo se ignora en lugar de reiniciarse
  // dentro de un efecto.
  const activo = Boolean(usuario?.uid);
  return {
    perfil: activo ? perfil : null,
    cuenta: activo ? cuenta : null,
    idCuenta: activo ? (perfil?.idCuenta ?? null) : null,
    listo: activo && listo,
  };
}
