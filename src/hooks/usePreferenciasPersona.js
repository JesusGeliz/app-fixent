import { useState } from 'react';
import { actualizarPreferenciasPerfil } from '../firebase';

// Preferencias de interfaz que acompañan a la PERSONA (no al dispositivo): se guardan en su perfil
// (`usuarios/{uid}`) y se aplican en cualquier equipo donde inicie sesión (RD-034).
export function usePreferenciasPersona({ usuario, perfil }) {
  const remoto = perfil?.animaciones;
  const [remotoVisto, setRemotoVisto] = useState(remoto);
  const [local, setLocal] = useState(null);

  // Si el perfil remoto cambia (otro dispositivo), manda lo remoto: ajuste de estado durante el render.
  if (remoto !== remotoVisto) {
    setRemotoVisto(remoto);
    setLocal(null);
  }

  const animaciones = local ?? remoto !== false;

  // El cambio se refleja al instante; si el guardado falla se vuelve al valor del perfil.
  const cambiarAnimaciones = (valor) => {
    setLocal(valor);
    if (!usuario?.uid) return;
    actualizarPreferenciasPerfil(usuario.uid, { animaciones: valor }).catch((error) => {
      console.error('[Fixent][Preferencias] No se pudo guardar «Animaciones»:', error);
      setLocal(null);
    });
  };

  return { animaciones, cambiarAnimaciones };
}
