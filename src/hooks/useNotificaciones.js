import { useEffect } from 'react';
import { updateDoc, doc } from 'firebase/firestore';
import { db } from '../firebase';
import { obtenerTexto } from '../utils/texto';

const INTERVALO_DESPERTADOR_MS = 3000;
const POSPOSICION_MS = 15000;

const registrarFalloNotificacion = (error) => {
  console.error('[Fixent][Notificaciones] Operación fallida:', error);
};

const actualizarNotificacion = async (id, cambios) => {
  try {
    await updateDoc(doc(db, 'notificaciones', id), cambios);
  } catch (error) { registrarFalloNotificacion(error); }
};

// Acciones sobre las notificaciones de la cuenta y el despertador global que
// reactiva las pospuestas cuando vence su plazo.
export function useNotificaciones({ notificaciones, lanzarToast, mostrarAviso }) {
  const notificacionesNoLeidas = notificaciones.filter((n) => !n.leido && !n.snoozed).length;

  // Despertador global persistente (reloj en la nube).
  useEffect(() => {
    const interval = setInterval(() => {
      const ahora = Date.now();
      notificaciones.forEach(async (n) => {
        if (n.snoozed && n.snoozeUntil && ahora >= n.snoozeUntil) {
          try {
            await updateDoc(doc(db, 'notificaciones', n.id), {
              snoozed: false, snoozeUntil: null, leido: false, timestamp: ahora,
            });
            mostrarAviso({
              ...n, id: `rec-${n.id}`, accionEspecial: 'recordatorio',
              titulo: {
                es: 'Recordatorio: ' + obtenerTexto(n.titulo, 'es'),
                en: 'Reminder: ' + obtenerTexto(n.titulo, 'en'),
              },
              tiempo: { es: 'Justo ahora', en: 'Just now' },
            });
          } catch (e) { console.error(e); }
        }
      });
    }, INTERVALO_DESPERTADOR_MS);
    return () => clearInterval(interval);
  }, [notificaciones, mostrarAviso]);

  const marcarTodasComoLeidas = () => {
    notificaciones.filter((n) => !n.leido).forEach((n) => actualizarNotificacion(n.id, { leido: true }));
    lanzarToast({
      tipo: 'sistema', titulo: { es: 'Bandeja actualizada', en: 'Inbox updated' },
      mensaje: { es: 'Notificaciones marcadas como leídas en la nube.', en: 'Notifications marked as read in the cloud.' },
      tiempo: { es: 'Justo ahora', en: 'Just now' },
    }, 'info');
  };

  const toggleLeido = async (id, e, estadoActual) => {
    if (e) e.stopPropagation();
    await actualizarNotificacion(id, { leido: !estadoActual, snoozed: false });
  };

  const posponerNotificacion = async (id, e) => {
    if (e) e.stopPropagation();
    await actualizarNotificacion(id, { snoozed: true, leido: false, snoozeUntil: Date.now() + POSPOSICION_MS });
  };

  const toggleExpandir = async (id, e, estadoActual) => {
    if (e) e.stopPropagation();
    await actualizarNotificacion(id, { expandido: !estadoActual });
  };

  const clickEnNotificacion = async (id, textoActual = '', estadoExpandido) => {
    const necesitaExpandir = String(textoActual || '').length > 80 && !estadoExpandido;
    await actualizarNotificacion(id, { leido: true, snoozed: false, expandido: necesitaExpandir ? true : estadoExpandido });
  };

  // Un grupo (varios avisos del mismo tipo juntos, RD-067) actúa sobre todos sus avisos a la vez.
  const toggleLeidoGrupo = async (miembros, e, estadoActual) => {
    if (e) e.stopPropagation();
    await Promise.all(miembros.map((m) => actualizarNotificacion(m.id, { leido: !estadoActual, snoozed: false })));
  };

  const clickEnGrupo = async (miembros) => {
    await Promise.all(miembros.filter((m) => !m.leido || m.snoozed).map((m) => actualizarNotificacion(m.id, { leido: true, snoozed: false })));
  };

  return {
    notificacionesNoLeidas, marcarTodasComoLeidas,
    toggleLeido, posponerNotificacion, toggleExpandir, clickEnNotificacion, toggleLeidoGrupo, clickEnGrupo,
  };
}
