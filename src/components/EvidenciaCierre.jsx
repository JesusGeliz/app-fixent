import { useEffect, useState } from 'react';
import { ImageOff, Loader2, Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import { leerEvidenciaFinal } from '../firebase';
import { urlDeEvidencia } from '../utils/evidenciaFoto';
import { CLASE_BOTON_SECUNDARIO } from './panel/estilosBoton';

const TEXTOS = {
  es: {
    cargando: 'Cargando la foto…', alt: 'Foto del trabajo terminado',
    sinFoto: 'Este cierre no tiene foto registrada.',
    error: 'No se pudo cargar la foto. Revisa tu conexión e inténtalo de nuevo.',
    noDisponible: 'La foto está guardada en un servicio que aún no está activo en esta cuenta.',
    reintentar: 'Reintentar', ampliar: 'Ampliar foto', reducir: 'Reducir foto',
  },
  en: {
    cargando: 'Loading the photo…', alt: 'Photo of the finished work',
    sinFoto: 'This closing has no photo on record.',
    error: 'The photo could not be loaded. Check your connection and try again.',
    noDisponible: 'The photo is stored in a service that is not active on this account yet.',
    reintentar: 'Try again', ampliar: 'Enlarge photo', reducir: 'Shrink photo',
  },
};

/**
 * Foto del trabajo terminado (RN-301). Recibe la referencia del ticket (`Evidencia_Foto_Final`: controlador y ruta). Se pide al abrir la franja, no antes: la imagen pesa y la lista de tickets
 * nunca la descarga. Solo la leen los administradores (lo exigen las reglas); el técnico ve su foto en el momento de cerrar.
 */
export default function EvidenciaCierre({ idioma, controlador, ruta }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const [estado, setEstado] = useState({ fase: 'cargando', imagen: null });
  const [ampliada, setAmpliada] = useState(false);
  const [intento, setIntento] = useState(0);

  // Se pide al montar y de nuevo solo si cambia la referencia de la foto (valores simples: un ticket que se actualiza
  // por otro motivo no la descarga otra vez) o la persona pulsa «Reintentar». Si se desmonta antes de responder, se descarta.
  useEffect(() => {
    let vigente = true;
    leerEvidenciaFinal(ruta ? { Controlador: controlador, Ruta: ruta } : null)
      .then((imagen) => { if (vigente) setEstado(imagen ? { fase: 'lista', imagen } : { fase: 'sinFoto', imagen: null }); })
      .catch((error) => {
        console.error('[Fixent][evidencias_tickets] No se pudo leer la foto del cierre:', error);
        if (vigente) setEstado({ fase: error?.code === 'controlador-no-disponible' ? 'noDisponible' : 'error', imagen: null });
      });
    return () => { vigente = false; };
  }, [controlador, ruta, intento]);

  const reintentar = () => {
    setEstado({ fase: 'cargando', imagen: null });
    setIntento((n) => n + 1);
  };

  const { fase, imagen } = estado;
  return (
    <div className="space-y-2 py-3" aria-live="polite">
      {fase === 'cargando' && <p className="flex items-center gap-2 text-xs font-semibold text-slate-500"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {t.cargando}</p>}
      {(fase === 'sinFoto' || fase === 'noDisponible') && (
        <p className="flex items-start gap-2 text-xs font-semibold text-slate-600"><ImageOff className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /> {fase === 'sinFoto' ? t.sinFoto : t.noDisponible}</p>
      )}
      {fase === 'error' && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-rose-700">{t.error}</p>
          <button type="button" onClick={reintentar} className={`${CLASE_BOTON_SECUNDARIO} !px-3 !py-1.5 !text-xs`}><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> {t.reintentar}</button>
        </div>
      )}
      {fase === 'lista' && imagen && (
        <div className="space-y-2">
          <img
            src={urlDeEvidencia(imagen.mime, imagen.datos)}
            alt={t.alt}
            className={`w-full rounded-xl border border-slate-200 bg-white object-contain ${ampliada ? 'max-h-[70vh]' : 'max-h-56'}`}
          />
          <button type="button" onClick={() => setAmpliada((valor) => !valor)} className={`${CLASE_BOTON_SECUNDARIO} !px-3 !py-1.5 !text-xs`}>
            {ampliada ? <><Minimize2 className="h-3.5 w-3.5" aria-hidden="true" /> {t.reducir}</> : <><Maximize2 className="h-3.5 w-3.5" aria-hidden="true" /> {t.ampliar}</>}
          </button>
        </div>
      )}
    </div>
  );
}
