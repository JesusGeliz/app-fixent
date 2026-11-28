import { useState, useCallback, useRef } from 'react';
import { collection, addDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { db, COLECCIONES } from '../firebase';

const DURACION_AVISO_MS = 6000;
// Con más avisos a la vez la esquina se llena y tapa el trabajo (RD-063): se muestran como máximo estos y los más viejos se retiran.
const MAXIMO_AVISOS_VISIBLES = 3;

// Avisos flotantes (toasts) del panel.
//
// Un aviso flotante es, por defecto, retroalimentación LOCAL para quien hizo la acción
// («Guardado», «No se pudo eliminar»): aparece unos segundos y no se guarda. Solo pasa a la
// bandeja de notificaciones de la empresa lo que se marca `persistir: true` (un hecho de la
// operación que la administración debe poder revisar después). Así la bandeja no se llena de
// confirmaciones ni de mensajes con datos personales que verían todos los usuarios.
//
//  · `persistir: true`  guarda la notificación en la cuenta.
//  · `idUnico: 'texto'` la guarda con ese identificador y solo una vez: si ya existe (otra sesión
//    de administración, o esta misma tras recargar) no se vuelve a guardar ni a mostrar.
//  · `agrupar: { clave, titulo(n), mensaje(n) }` junta los avisos de la misma clave que sigan en pantalla en uno solo
//    que cuenta cuántos son («3 tickets sin técnico»), en lugar de apilarlos. Solo cambia lo que se ve: cada hecho
//    sigue guardándose por separado en la bandeja de notificaciones.
let secuenciaAvisos = 0;

export function useAvisos(idCuenta) {
  const [toastsActivos, setToastsActivos] = useState([]);
  // Espejo de la lista y temporizadores de retiro por aviso: permiten fusionar y recortar sin efectos dentro del setState.
  const activos = useRef([]);
  const temporizadores = useRef(new Map());

  const fijarAvisos = useCallback((lista) => {
    activos.current = lista;
    setToastsActivos(lista);
  }, []);

  const cancelarRetiro = useCallback((id) => {
    clearTimeout(temporizadores.current.get(id));
    temporizadores.current.delete(id);
  }, []);

  const removerToast = useCallback((id) => {
    cancelarRetiro(id);
    fijarAvisos(activos.current.filter((toast) => toast.id !== id));
  }, [cancelarRetiro, fijarAvisos]);

  const programarRetiro = useCallback((id) => {
    cancelarRetiro(id);
    temporizadores.current.set(id, setTimeout(() => removerToast(id), DURACION_AVISO_MS));
  }, [cancelarRetiro, removerToast]);

  // Muestra un aviso ya construido (sin persistirlo) y lo retira a los 6 s. Un aviso agrupable se suma al que ya esté
  // en pantalla con su misma clave (y reinicia sus 6 s); si hay más de tres, se retiran los más viejos.
  const mostrarAviso = useCallback((toast) => {
    const actuales = activos.current;
    if (actuales.some((actual) => actual.id === toast.id)) return;
    const existente = toast.agrupar ? actuales.find((actual) => actual.agrupar?.clave === toast.agrupar.clave) : null;
    if (existente) {
      const conteo = (existente.conteo ?? 1) + 1;
      fijarAvisos(actuales.map((actual) => (actual.id === existente.id
        ? { ...actual, conteo, titulo: toast.agrupar.titulo(conteo), mensaje: toast.agrupar.mensaje(conteo) }
        : actual)));
      programarRetiro(existente.id);
      return;
    }
    const lista = [...actuales, { ...toast, conteo: 1 }];
    lista.slice(0, Math.max(0, lista.length - MAXIMO_AVISOS_VISIBLES)).forEach((viejo) => cancelarRetiro(viejo.id));
    fijarAvisos(lista.slice(-MAXIMO_AVISOS_VISIBLES));
    programarRetiro(toast.id);
  }, [cancelarRetiro, fijarAvisos, programarRetiro]);

  const lanzarToast = async (nuevaAlerta, accionEspecial = null) => {
    const { persistir = false, idUnico = null, ...visible } = nuevaAlerta;
    const referenciaUnica = persistir && idUnico && idCuenta
      ? doc(db, COLECCIONES.NOTIFICACIONES, `${idCuenta}_${idUnico}`)
      : null;

    // Notificación ya registrada (por esta u otra sesión): no se repite ni el aviso.
    if (referenciaUnica) {
      try {
        if ((await getDoc(referenciaUnica)).exists()) return;
      } catch (error) {
        console.error('[Fixent][Notificaciones] No se pudo verificar si la alerta ya existía:', error);
      }
    }

    // El aviso visual aparece de inmediato: no puede depender de que Firestore
    // confirme la escritura (con red lenta o caída el usuario no vería nada).
    // El identificador lleva una secuencia: dos avisos en el mismo milisegundo no se pisan.
    secuenciaAvisos += 1;
    mostrarAviso({ ...visible, accionEspecial, id: `${Date.now()}-${secuenciaAvisos}` });

    if (persistir && !accionEspecial && idCuenta) {
      const contenido = {
        tipo: visible.tipo, titulo: visible.titulo, mensaje: visible.mensaje,
        leido: false, snoozed: false, expandido: false, timestamp: Date.now(),
        idCuenta,
      };
      try {
        if (referenciaUnica) await setDoc(referenciaUnica, contenido);
        else await addDoc(collection(db, COLECCIONES.NOTIFICACIONES), contenido);
      } catch (error) { console.error('[Fixent][Notificaciones] No se pudo persistir la alerta:', error); }
    }
  };

  return { toastsActivos, lanzarToast, removerToast, mostrarAviso };
}
