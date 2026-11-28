import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import BotonIcono from './BotonIcono';

// Avisos flotantes (toasts) de la esquina inferior derecha. Es presentacional:
// la cola de avisos y su descarte los gestiona el Panel. Un aviso se cierra con su
// X o con un clic/toque en cualquier punto fuera de los avisos.
export default function AvisosFlotantes({
  getEstiloNotificacion, idioma, obtenerTexto, removerToast, toastsActivos,
}) {
  const contenedorRef = useRef(null);
  const idsRef = useRef([]);
  const removerRef = useRef(removerToast);
  useEffect(() => {
    idsRef.current = toastsActivos.map((toast) => toast.id);
    removerRef.current = removerToast;
  });

  const hayAvisos = toastsActivos.length > 0;
  useEffect(() => {
    if (!hayAvisos) return undefined;
    const alPulsarFuera = (evento) => {
      if (contenedorRef.current?.contains(evento.target)) return;
      idsRef.current.forEach((id) => removerRef.current(id));
    };
    document.addEventListener('pointerdown', alPulsarFuera, true);
    return () => document.removeEventListener('pointerdown', alPulsarFuera, true);
  }, [hayAvisos]);

  return (
    <div ref={contenedorRef} className="fixed bottom-6 right-6 z-[120] flex flex-col gap-3 pointer-events-none">
      <AnimatePresence>
        {toastsActivos.map((toast) => {
          const Estilo = getEstiloNotificacion(toast.tipo);
          const Icono = Estilo.icon;
          return (
            <motion.div 
              key={toast.id}
              initial={{ opacity: 0, y: 50, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 100, scale: 0.9 }}
              className="w-80 bg-white rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.15)] border border-slate-200 overflow-hidden pointer-events-auto flex"
            >
              <div className={`w-1.5 ${Estilo.border} border-l-4`} />
              <div className="p-4 flex-1 flex flex-col gap-2">
                <div className="flex gap-3">
                  <div className={`shrink-0 mt-0.5 ${Estilo.color}`}>
                    <div className={`h-8 w-8 rounded-full ${Estilo.bg} flex items-center justify-center`}>
                      <Icono className="h-4 w-4" />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                   <p className="text-sm font-bold text-slate-900 mb-0.5 tracking-tight">{obtenerTexto(toast.titulo, idioma)}</p>
                   <p className="text-xs font-medium text-slate-500 leading-relaxed fx-texto">{obtenerTexto(toast.mensaje, idioma)}</p>
                  </div>
                  <BotonIcono etiqueta={idioma === 'es' ? 'Cerrar aviso' : 'Dismiss'} alineacion="derecha" claseRaiz="shrink-0 self-start" onClick={() => removerToast(toast.id)} className="text-slate-400 hover:text-slate-600 transition-colors">
                    <X className="h-4 w-4" aria-hidden="true" />
                  </BotonIcono>
                </div>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
