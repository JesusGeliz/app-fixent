import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, FileDown, PenLine, Printer, Trash2, WifiOff, XCircle } from 'lucide-react';
import EtiquetaQR from './EtiquetaQR';
import { construirNombreArchivo, exportarPNG, exportarSVG } from '../utils/exportarEtiqueta';
import { codigoQR } from '../utils/idCorto';
import { FilaDato, SeccionDetalle } from './DatosDetalle';
import BotonIcono from './panel/BotonIcono';

const TEXTOS = {
  es: {
    titulo: 'Detalle de la etiqueta',
    ubicacion: 'Ubicación',
    equipo: 'Activo',
    sede: 'Sede',
    pisoZona: 'Piso · zona',
    identificacion: 'Identificación',
    codigo: 'Código',
    especialidad: 'Especialidad',
    sinEspecialidad: 'Sin especialidad',
    enlace: 'Enlace del reporte',
    copiar: 'Copiar enlace',
    copiado: 'Copiado',
    imprimir: 'Imprimir etiqueta',
    exportarPng: 'Exportar PNG',
    exportarSvg: 'Exportar SVG',
    editar: 'Editar',
    eliminar: 'Eliminar',
    cerrar: 'Cerrar',
    sinRed: 'Sin conexión: editar y eliminar requieren red.',
  },
  en: {
    titulo: 'Label details',
    ubicacion: 'Location',
    equipo: 'Asset',
    sede: 'Site',
    pisoZona: 'Floor · zone',
    identificacion: 'Identification',
    codigo: 'Code',
    especialidad: 'Specialty',
    sinEspecialidad: 'No specialty',
    enlace: 'Report link',
    copiar: 'Copy link',
    copiado: 'Copied',
    imprimir: 'Print label',
    exportarPng: 'Export PNG',
    exportarSvg: 'Export SVG',
    editar: 'Edit',
    eliminar: 'Delete',
    cerrar: 'Close',
    sinRed: 'No connection: editing and deleting require a network.',
  },
};

const CLASE_ETIQUETA = 'text-[11px] font-bold uppercase tracking-wider text-slate-500';
const CLASE_BOTON_SECUNDARIO = 'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40';

function ContenidoDetalle({ etiqueta, idioma, identidad, isOffline, onCerrar, onEditar, onEliminar }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const etiquetaRef = useRef(null);
  const temporizadorRef = useRef(null);
  const limpiarImpresionRef = useRef(null);
  const [copiado, setCopiado] = useState(false);

  const cerrarRef = useRef(onCerrar);
  useEffect(() => {
    cerrarRef.current = onCerrar;
  });

  useEffect(() => {
    const alPulsarTecla = (evento) => {
      if (evento.key === 'Escape') {
        evento.stopPropagation();
        cerrarRef.current();
      }
    };
    document.addEventListener('keydown', alPulsarTecla);
    return () => {
      document.removeEventListener('keydown', alPulsarTecla);
      clearTimeout(temporizadorRef.current);
      limpiarImpresionRef.current?.();
    };
  }, []);

  const copiarEnlace = async () => {
    try {
      await navigator.clipboard.writeText(etiqueta.url);
      setCopiado(true);
      clearTimeout(temporizadorRef.current);
      temporizadorRef.current = setTimeout(() => setCopiado(false), 2000);
    } catch (error) {
      // Sin permiso de portapapeles el enlace sigue visible y seleccionable en pantalla.
      console.error('[Fixent][QR] No se pudo copiar el enlace:', error);
    }
  };

  const imprimir = () => {
    const tituloOriginal = document.title;
    const restaurar = () => {
      document.title = tituloOriginal;
      window.removeEventListener('afterprint', restaurar);
      limpiarImpresionRef.current = null;
    };
    limpiarImpresionRef.current = restaurar;
    document.title = construirNombreArchivo(etiqueta);
    window.addEventListener('afterprint', restaurar);
    window.print();
  };

  return (
    <motion.div
      initial={{ scale: 0.95, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 10 }}
      transition={{ duration: 0.15, ease: 'easeOut' }}
      role="dialog" aria-modal="true" aria-label={t.titulo}
      className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
    >
      <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-slate-50/50 px-6 py-4">
        <h3 className="text-lg font-bold tracking-tight text-slate-900">{t.titulo}</h3>
        <BotonIcono etiqueta={t.cerrar} alineacion="derecha" onClick={onCerrar} className="text-slate-400 transition-colors hover:text-red-500"><XCircle className="h-5 w-5" aria-hidden="true" /></BotonIcono>
      </div>

      <div className="custom-scrollbar flex flex-col gap-6 overflow-y-auto p-6 sm:flex-row">
        <div id="zona-impresion" className="flex shrink-0 justify-center self-center rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:self-start">
          <EtiquetaQR ref={etiquetaRef} etiqueta={etiqueta} idioma={idioma} identidad={identidad} className="h-auto w-full max-w-[200px] sm:h-[300px] sm:w-auto sm:max-w-none" />
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <SeccionDetalle titulo={t.ubicacion}>
            <FilaDato etiqueta={t.equipo}>{etiqueta.Equipo}</FilaDato>
            <FilaDato etiqueta={t.sede}>{etiqueta.Sede}</FilaDato>
            <FilaDato etiqueta={t.pisoZona}>{etiqueta.Piso} · {etiqueta.Zona}</FilaDato>
          </SeccionDetalle>

          <SeccionDetalle titulo={t.identificacion}>
            <FilaDato etiqueta={t.codigo}><span>{codigoQR(etiqueta)}</span></FilaDato>
            <FilaDato etiqueta={t.especialidad}>
              {etiqueta.Especialidad_Nombre
                ? <span className="inline-flex items-center rounded-lg border border-cyan-100 bg-cyan-50 px-2 py-0.5 text-xs font-bold text-cyan-700">{etiqueta.Especialidad_Nombre}</span>
                : <span className="font-medium text-slate-500">{t.sinEspecialidad}</span>}
            </FilaDato>
          </SeccionDetalle>

          <div>
            <h4 className="mb-1 text-[11px] font-bold uppercase tracking-wider text-cyan-700">{t.enlace}</h4>
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 fx-texto rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">{etiqueta.url}</p>
              <button
                type="button"
                onClick={copiarEnlace}
                aria-label={t.copiar}
               
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50"
              >
                {copiado ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                <span aria-live="polite">{copiado ? t.copiado : t.copiar}</span>
              </button>
            </div>
          </div>

          <div className="mt-auto flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={imprimir}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-slate-900 px-3 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800 active:scale-[0.98]"
            >
              <Printer className="h-4.5 w-4.5" /> {t.imprimir}
            </button>
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" onClick={() => exportarPNG(etiquetaRef.current, etiqueta)} aria-label={t.exportarPng} className={CLASE_BOTON_SECUNDARIO}>
                <FileDown className="h-4.5 w-4.5" /> PNG
              </button>
              <button type="button" onClick={() => exportarSVG(etiquetaRef.current, etiqueta)} aria-label={t.exportarSvg} className={CLASE_BOTON_SECUNDARIO}>
                <FileDown className="h-4.5 w-4.5" /> SVG
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" onClick={() => onEditar(etiqueta)} disabled={isOffline} className={CLASE_BOTON_SECUNDARIO}>
                <PenLine className="h-4.5 w-4.5" /> {t.editar}
              </button>
              <button
                type="button"
                onClick={() => onEliminar(etiqueta)}
                disabled={isOffline}
                className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-red-100 bg-red-50 px-3 py-2.5 text-sm font-bold text-red-600 transition-colors hover:bg-red-100 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40"
              >
                <Trash2 className="h-4.5 w-4.5" /> {t.eliminar}
              </button>
            </div>
            {isOffline && (
              <p className="flex items-center gap-2 text-xs font-bold text-orange-700"><WifiOff className="h-4 w-4 shrink-0" /> {t.sinRed}</p>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

/**
 * Detalle de una etiqueta registrada: vista previa, datos, enlace y acciones
 * (reimprimir, exportar, editar, eliminar). Se cierra con Esc, con la X o al hacer clic fuera.
 */
export default function ModalDetalleQR({ etiqueta, idioma = 'es', identidad = null, isOffline = false, onCerrar, onEditar, onEliminar }) {
  return (
    <AnimatePresence>
      {etiqueta && (
        <motion.div
          key="fondo-detalle-qr"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
          onMouseDown={(evento) => { if (evento.target === evento.currentTarget) onCerrar(); }}
        >
          <ContenidoDetalle
            key={etiqueta.id}
            etiqueta={etiqueta}
            idioma={idioma}
            identidad={identidad}
            isOffline={isOffline}
            onCerrar={onCerrar}
            onEditar={onEditar}
            onEliminar={onEliminar}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
