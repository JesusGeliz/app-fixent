import { useState } from 'react';
import { collection, addDoc } from 'firebase/firestore';
import { db, COLECCIONES, actualizarEstadoTurnoPerfil } from '../firebase';

const CONFIRMACION_CERRADA = { isOpen: false, nuevoEstado: null, mensaje: '' };

// Control de turno del operador: máquina de estados inactivo → activo ⇄ pausado,
// confirmación previa, persistencia en el perfil y registro de auditoría.
export function useTurno({ usuario, perfil, idCuenta, idioma, lanzarToast }) {
  const [estadoTurno, setEstadoTurno] = useState('inactivo');
  const [turnoRemoto, setTurnoRemoto] = useState(undefined);
  const [confirmModal, setConfirmModal] = useState(CONFIRMACION_CERRADA);

  // Sincronización con el perfil remoto durante el render (patrón oficial de
  // React "ajustar estado cuando cambia una prop"): evita un efecto con setState.
  if (perfil?.estadoTurno !== turnoRemoto) {
    setTurnoRemoto(perfil?.estadoTurno);
    if (perfil?.estadoTurno) setEstadoTurno(perfil.estadoTurno);
  }

  // Motor Lógico de los 3 Estados
  const solicitarCambioTurno = (nuevoEstado) => {
    if (nuevoEstado === estadoTurno) return;

    // REGLA DE NEGOCIO (State Machine): No se puede pausar si está Inactivo
    if (estadoTurno === 'inactivo' && nuevoEstado === 'pausado') {
      lanzarToast({
        tipo: 'alerta',
        titulo: {es: 'Acción no permitida', en: 'Action not allowed'},
        mensaje: {es: 'Inicia tu turno (Activo) para poder pausarlo.', en: 'Start your shift (Active) before pausing it.'},
        tiempo: {es: 'Justo ahora', en: 'Just now'}
      });
      return; // Bloquea la ejecución y no abre el modal
    }

    let mensajeConf = '';
    if (nuevoEstado === 'activo') mensajeConf = idioma === 'es' ? '¿Iniciar tu jornada? Empezarás a recibir asignaciones y tickets.' : 'Start your shift? You will begin receiving assignments and tickets.';
    if (nuevoEstado === 'pausado') mensajeConf = idioma === 'es' ? '¿Pausar tu turno? Tus tiempos de respuesta se detendrán mientras dure la pausa.' : 'Pause your shift? Your response times will stop while you are paused.';
    if (nuevoEstado === 'inactivo') mensajeConf = idioma === 'es' ? '¿Finalizar tu jornada? Tu turno de hoy terminará y dejarás de recibir asignaciones.' : 'End your shift? Today\'s shift will end and you will stop receiving assignments.';

    setConfirmModal({ isOpen: true, nuevoEstado, mensaje: mensajeConf });
  };

  const ejecutarCambioTurno = async () => {
    const { nuevoEstado } = confirmModal;
    
    // 1. Actualizamos la interfaz y la memoria local del navegador
    setEstadoTurno(nuevoEstado);
    setConfirmModal(CONFIRMACION_CERRADA);

    try {
      if (usuario?.uid) await actualizarEstadoTurnoPerfil(usuario.uid, nuevoEstado);
      await addDoc(collection(db, COLECCIONES.REGISTROS_TURNO), {
        usuario: usuario?.email || usuario?.uid || 'operador-desconocido',
        rol: perfil?.rol || 'socio',
        accion: nuevoEstado,
        timestamp: Date.now(),
        idCuenta,
      });
    } catch (error) {
      console.error("Error registrando auditoría de turno:", error);
    }

    // 3. Feedback Visual Inmediato (Toast flotante, pero NO ensucia la campana)
    lanzarToast({
      tipo: 'sistema',
      titulo: {es: 'Estado actualizado', en: 'Status updated'},
      mensaje: {es: `Tu turno ahora está: ${nuevoEstado.toUpperCase()}`, en: `Your shift is now: ${nuevoEstado.toUpperCase()}`},
      tiempo: {es: 'Justo ahora', en: 'Just now'}
    }, 'info_local'); // 'info_local' garantiza que solo sea un popup visual, sin ir a la campana
  };

  const cancelarCambioTurno = () => setConfirmModal(CONFIRMACION_CERRADA);

  const turnoDesde = estadoTurno === 'inactivo' ? null : (perfil?.estadoTurnoDesde ?? null);

  return { estadoTurno, turnoDesde, confirmModal, solicitarCambioTurno, ejecutarCambioTurno, cancelarCambioTurno };
}
