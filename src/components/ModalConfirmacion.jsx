import { useEffect, useId, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, AlertTriangle, CheckCircle2, Loader2, Trash2 } from 'lucide-react';

// Modal de confirmación reutilizable (Enterprise-Lite). Recibe los textos ya
// traducidos, de modo que no depende del idioma ni de ningún módulo concreto.
//
//   <ModalConfirmacion
//     abierto={Boolean}
//     tono="peligro" | "informativo"
//     titulo, subtitulo?, mensaje, textoConfirmar, textoCancelar
//     cargando={Boolean}            // bloquea cierre y botones mientras se ejecuta
//     onConfirmar={() => ...} onCancelar={() => ...}
//   />
//
// Accesibilidad: role="alertdialog", foco inicial en «Cancelar» (la opción
// segura), Tab atrapado dentro del diálogo, Escape cancela y el foco vuelve al
// elemento que lo abrió.

const TONOS = {
  peligro: {
    Icono: AlertTriangle,
    IconoConfirmar: Trash2,
    contenedorIcono: 'bg-red-50 border-red-100',
    colorIcono: 'text-red-600',
    botonConfirmar: 'bg-red-600 hover:bg-red-700 focus-visible:ring-red-500 shadow-sm shadow-red-600/20',
  },
  informativo: {
    Icono: AlertCircle,
    IconoConfirmar: CheckCircle2,
    contenedorIcono: 'bg-cyan-50 border-cyan-100',
    colorIcono: 'text-cyan-600',
    botonConfirmar: 'bg-gradient-to-r from-cyan-600 to-cyan-400 hover:from-cyan-700 hover:to-cyan-500 focus-visible:ring-cyan-500 shadow-sm shadow-cyan-500/20',
  },
};

function DialogoConfirmacion({
  tono, titulo, subtitulo, mensaje, textoConfirmar, textoCancelar, cargando, onConfirmar, onCancelar,
}) {
  const estilo = TONOS[tono] ?? TONOS.informativo;
  const { Icono, IconoConfirmar } = estilo;
  const idTitulo = useId();
  const idMensaje = useId();
  const contenedorRef = useRef(null);
  const cancelarRef = useRef(null);
  const ultimoRef = useRef({ cargando, onCancelar });

  useEffect(() => {
    ultimoRef.current = { cargando, onCancelar };
  });

  useEffect(() => {
    const elementoPrevio = document.activeElement;
    cancelarRef.current?.focus();

    const alPulsarTecla = (evento) => {
      if (evento.key === 'Escape') {
        evento.stopPropagation();
        if (!ultimoRef.current.cargando) ultimoRef.current.onCancelar();
        return;
      }
      if (evento.key !== 'Tab') return;

      const enfocables = contenedorRef.current?.querySelectorAll('button:not([disabled])');
      if (!enfocables || enfocables.length === 0) {
        evento.preventDefault();
        return;
      }
      const primero = enfocables[0];
      const ultimo = enfocables[enfocables.length - 1];
      if (evento.shiftKey && document.activeElement === primero) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && document.activeElement === ultimo) {
        evento.preventDefault();
        primero.focus();
      }
    };

    document.addEventListener('keydown', alPulsarTecla, true);
    return () => {
      document.removeEventListener('keydown', alPulsarTecla, true);
      if (elementoPrevio instanceof HTMLElement) elementoPrevio.focus();
    };
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
      className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
      onMouseDown={(evento) => { if (evento.target === evento.currentTarget && !cargando) onCancelar(); }}
    >
      <motion.div
        ref={contenedorRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        aria-describedby={idMensaje}
        initial={{ scale: 0.95, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 10 }}
        transition={{ duration: 0.15, ease: 'easeOut' }}
        className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden p-6"
      >
        <div className="flex items-center gap-4 mb-4">
          <div className={`h-12 w-12 rounded-full flex items-center justify-center border shrink-0 ${estilo.contenedorIcono}`}>
            <Icono className={`h-6 w-6 ${estilo.colorIcono}`} aria-hidden="true" />
          </div>
          <div>
            <h3 id={idTitulo} className="text-lg font-bold text-slate-900 tracking-tight">{titulo}</h3>
            {subtitulo && <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{subtitulo}</p>}
          </div>
        </div>
        <p id={idMensaje} className="text-sm font-medium text-slate-600 mb-6 leading-relaxed">{mensaje}</p>
        <div className="flex gap-3">
          <button
            ref={cancelarRef}
            type="button"
            onClick={onCancelar}
            disabled={cargando}
            className="flex-1 py-2.5 text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {textoCancelar}
          </button>
          <button
            type="button"
            onClick={onConfirmar}
            disabled={cargando}
            className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-70 disabled:cursor-not-allowed ${estilo.botonConfirmar}`}
          >
            {cargando
              ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              : <IconoConfirmar className="h-4 w-4" aria-hidden="true" />}
            {textoConfirmar}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function ModalConfirmacion({ abierto, ...propiedades }) {
  return (
    <AnimatePresence>
      {abierto && <DialogoConfirmacion {...propiedades} />}
    </AnimatePresence>
  );
}
