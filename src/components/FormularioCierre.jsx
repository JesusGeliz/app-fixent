import { useRef, useState } from 'react';
import { Camera, CheckCircle2, Loader2, RefreshCw, WifiOff } from 'lucide-react';
import { CLASE_BOTON_PRIMARIO, CLASE_BOTON_SECUNDARIO } from './panel/estilosBoton';
import { CAUSAS_FALLA, ETIQUETAS_CAUSA } from '../utils/cierreTarea';
import { prepararEvidencia, urlDeEvidencia } from '../utils/evidenciaFoto';

const TEXTOS = {
  es: {
    titulo: 'Cerrar tarea',
    aviso: 'Toma una foto del trabajo terminado. Es obligatoria y queda como evidencia.',
    foto: 'Foto del trabajo terminado', tomar: 'Tomar foto', cambiar: 'Cambiar foto', preparando: 'Preparando la foto…',
    alt: 'Vista previa de la foto del trabajo terminado', listaFoto: 'Foto lista',
    causa: 'Causa de la falla', causaAyuda: 'Opcional. Toca de nuevo para quitarla.',
    confirmar: 'Confirmar cierre', cerrando: 'Cerrando…', cancelar: 'Cancelar',
    sinRed: 'Sin conexión: el cierre se guardará en este dispositivo y se enviará al volver la red.',
    errores: {
      sinArchivo: 'No se recibió ninguna foto. Inténtalo de nuevo.',
      noEsImagen: 'El archivo no es una imagen. Toma o elige una foto.',
      muyGrande: 'La foto pesa demasiado. Toma otra con menor resolución.',
      ilegible: 'No se pudo leer la foto. Toma otra.',
      noReduce: 'No se pudo preparar la foto. Toma otra más cerca del trabajo.',
      generico: 'No se pudo preparar la foto. Inténtalo de nuevo.',
    },
  },
  en: {
    titulo: 'Close task',
    aviso: 'Take a photo of the finished work. It is required and is kept as evidence.',
    foto: 'Photo of the finished work', tomar: 'Take photo', cambiar: 'Change photo', preparando: 'Preparing the photo…',
    alt: 'Preview of the finished work photo', listaFoto: 'Photo ready',
    causa: 'Cause of the failure', causaAyuda: 'Optional. Tap again to clear it.',
    confirmar: 'Confirm closing', cerrando: 'Closing…', cancelar: 'Cancel',
    sinRed: 'Offline: the closing will be saved on this device and sent when the network is back.',
    errores: {
      sinArchivo: 'No photo was received. Try again.',
      noEsImagen: 'The file is not an image. Take or choose a photo.',
      muyGrande: 'The photo is too large. Take another one at a lower resolution.',
      ilegible: 'The photo could not be read. Take another one.',
      noReduce: 'The photo could not be prepared. Take another one closer to the work.',
      generico: 'The photo could not be prepared. Try again.',
    },
  },
};

/**
 * Cierre de una tarea en curso (RN-301): foto obligatoria del trabajo terminado y causa de la falla opcional.
 * La foto se reduce en el propio teléfono antes de enviarse (`prepararEvidencia`); este formulario no guarda
 * nada: entrega `{ causa, evidencia }` a `onConfirmar` y quien lo monta hace la escritura.
 */
export default function FormularioCierre({ idioma, guardando, isOffline, onConfirmar, onCancelar }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const etiquetas = ETIQUETAS_CAUSA[idioma] ?? ETIQUETAS_CAUSA.es;
  const entrada = useRef(null);
  const [causa, setCausa] = useState('');
  const [evidencia, setEvidencia] = useState(null);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState(null);

  const elegirFoto = async (evento) => {
    const archivo = evento.target.files?.[0];
    evento.target.value = ''; // permite volver a elegir el mismo archivo
    if (!archivo) return;
    setProcesando(true);
    setError(null);
    try {
      setEvidencia(await prepararEvidencia(archivo));
    } catch (falla) {
      // Un error de la lista se traduce; cualquier otro (p. ej. un navegador sin canvas) usa el texto genérico.
      setEvidencia(null);
      setError(Object.hasOwn(t.errores, falla?.message) ? falla.message : 'generico');
    } finally {
      setProcesando(false);
    }
  };

  const ocupado = procesando || guardando;

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900"><CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" /> {t.titulo}</p>
      <p className="text-xs font-medium leading-relaxed text-slate-600">{t.aviso}</p>

      <div>
        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.foto}</p>
        <input ref={entrada} type="file" accept="image/*" capture="environment" onChange={elegirFoto} disabled={ocupado} className="sr-only" tabIndex={-1} aria-hidden="true" />
        {evidencia && (
          <img
            src={urlDeEvidencia(evidencia.mime, evidencia.datos)}
            alt={t.alt}
            width={evidencia.ancho}
            height={evidencia.alto}
            className="mb-2 max-h-56 w-full rounded-xl border border-slate-200 bg-white object-contain"
          />
        )}
        <button type="button" onClick={() => entrada.current?.click()} disabled={ocupado} className={`${CLASE_BOTON_SECUNDARIO} w-full`}>
          {procesando
            ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {t.preparando}</>
            : evidencia
              ? <><RefreshCw className="h-4 w-4" aria-hidden="true" /> {t.cambiar}</>
              : <><Camera className="h-4 w-4" aria-hidden="true" /> {t.tomar}</>}
        </button>
        <div aria-live="polite">
          {error && <p className="mt-1.5 text-xs font-semibold text-rose-700">{t.errores[error]}</p>}
          {evidencia && !procesando && <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {t.listaFoto}</p>}
        </div>
      </div>

      <div>
        <p id="causa-falla" className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.causa}</p>
        <div role="group" aria-labelledby="causa-falla" className="flex flex-wrap gap-1.5">
          {CAUSAS_FALLA.map((codigo) => {
            const elegida = causa === codigo;
            return (
              <button
                key={codigo}
                type="button"
                aria-pressed={elegida}
                disabled={guardando}
                onClick={() => setCausa(elegida ? '' : codigo)}
                className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${elegida ? 'border-cyan-600 bg-cyan-50 text-cyan-800' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}
              >
                {etiquetas[codigo]}
              </button>
            );
          })}
        </div>
        <p className="mt-1 text-xs font-medium text-slate-500">{t.causaAyuda}</p>
      </div>

      {isOffline && <p className="flex items-center gap-2 text-xs font-semibold text-orange-700"><WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" /> {t.sinRed}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onCancelar} disabled={guardando} className={`${CLASE_BOTON_SECUNDARIO} min-w-0 flex-1`}>{t.cancelar}</button>
        <button
          type="button"
          onClick={() => onConfirmar({ causa, evidencia })}
          disabled={!evidencia || ocupado}
          className={`${CLASE_BOTON_PRIMARIO} min-w-0 flex-1`}
        >
          {guardando ? t.cerrando : t.confirmar}
        </button>
      </div>
    </div>
  );
}
