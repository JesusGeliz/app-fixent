import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Info, WifiOff, XCircle } from 'lucide-react';
import Desplegable from './Desplegable';
import { CARACTERES_CONTROL, CLAVES_UBICACION, LIMITES_UBICACION, sanearTexto } from '../utils/ubicacionQR';
import BotonIcono from './panel/BotonIcono';

const TEXTOS = {
  es: {
    titulo: 'Editar etiqueta',
    campos: { Sede: 'Sede', Piso: 'Piso', Zona: 'Zona', Equipo: 'Activo / Ubicación' },
    especialidad: 'Especialidad (opcional)',
    ninguna: 'Sin especialidad',
    aviso: 'El código QR y su enlace no cambian: la etiqueta ya impresa sigue funcionando. Los tickets anteriores conservan el nombre que tenían.',
    sinRed: 'Sin conexión: la edición requiere red.',
    cancelar: 'Cancelar',
    guardar: 'Guardar cambios',
    guardando: 'Guardando...',
    cerrar: 'Cerrar',
  },
  en: {
    titulo: 'Edit label',
    campos: { Sede: 'Site', Piso: 'Floor', Zona: 'Zone', Equipo: 'Asset / Location' },
    especialidad: 'Specialty (optional)',
    ninguna: 'No specialty',
    aviso: 'The QR code and its link do not change: the already printed label keeps working. Earlier tickets keep their original name.',
    sinRed: 'No connection: editing requires a network.',
    cancelar: 'Cancel',
    guardar: 'Save changes',
    guardando: 'Saving...',
    cerrar: 'Close',
  },
};

const CLASE_ETIQUETA = 'block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2';
const CLASE_CAMPO = 'w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-60';

function FormularioEdicion({ etiqueta, idioma, especialidades, guardando, isOffline, onGuardar, onCerrar }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const [valores, setValores] = useState(() =>
    CLAVES_UBICACION.reduce((acc, clave) => ({ ...acc, [clave]: etiqueta[clave] ?? '' }), {}),
  );
  // Una especialidad eliminada en la matriz deja de ser válida: la etiqueta pasa a «sin especialidad».
  const idInicial = especialidades.some((e) => e.id === etiqueta.ID_Especialidad) ? etiqueta.ID_Especialidad : '';
  const [idEspecialidad, setIdEspecialidad] = useState(idInicial);
  const primerCampoRef = useRef(null);
  const ultimoRef = useRef({ guardando, onCerrar });

  useEffect(() => {
    ultimoRef.current = { guardando, onCerrar };
  });

  useEffect(() => {
    primerCampoRef.current?.focus();
    const alPulsarTecla = (evento) => {
      if (evento.key === 'Escape' && !ultimoRef.current.guardando) {
        evento.stopPropagation();
        ultimoRef.current.onCerrar();
      }
    };
    document.addEventListener('keydown', alPulsarTecla);
    return () => document.removeEventListener('keydown', alPulsarTecla);
  }, []);

  const saneados = CLAVES_UBICACION.reduce((acc, clave) => ({ ...acc, [clave]: sanearTexto(valores[clave], LIMITES_UBICACION[clave]) }), {});
  const completo = CLAVES_UBICACION.every((clave) => saneados[clave].length > 0);
  const hayCambios = CLAVES_UBICACION.some((clave) => saneados[clave] !== (etiqueta[clave] ?? ''))
    || idEspecialidad !== idInicial;
  const especialidadElegida = especialidades.find((e) => e.id === idEspecialidad) ?? null;

  const enviar = (evento) => {
    evento.preventDefault();
    if (!completo || !hayCambios || guardando || isOffline) return;
    onGuardar({
      ...saneados,
      ID_Especialidad: especialidadElegida?.id ?? null,
      Especialidad_Nombre: especialidadElegida?.nombre ?? null,
    });
  };

  return (
    <motion.div
      initial={{ scale: 0.95, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 10 }}
      transition={{ duration: 0.15, ease: 'easeOut' }}
      role="dialog" aria-modal="true" aria-label={t.titulo}
      className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
    >
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50 shrink-0">
        <h3 className="text-lg font-bold text-slate-900 tracking-tight">{t.titulo}</h3>
        <BotonIcono etiqueta={t.cerrar} alineacion="derecha" onClick={onCerrar} disabled={guardando} className="text-slate-400 hover:text-red-500 transition-colors disabled:opacity-50"><XCircle className="h-5 w-5" aria-hidden="true" /></BotonIcono>
      </div>

      <form onSubmit={enviar} className="overflow-y-auto custom-scrollbar p-6 space-y-5">
        {isOffline && (
          <div className="flex gap-3 rounded-xl border border-orange-200 bg-orange-50 p-4 text-orange-700">
            <WifiOff className="h-5 w-5 shrink-0" /><p className="text-sm font-bold">{t.sinRed}</p>
          </div>
        )}

        {CLAVES_UBICACION.map((clave, indice) => (
          <div key={clave}>
            <label htmlFor={`editar-qr-${clave}`} className={CLASE_ETIQUETA}>{t.campos[clave]}</label>
            <input
              ref={indice === 0 ? primerCampoRef : undefined}
              id={`editar-qr-${clave}`}
              type="text"
              required
              autoComplete="off"
              maxLength={LIMITES_UBICACION[clave]}
              value={valores[clave]}
              onChange={(e) => setValores((previo) => ({ ...previo, [clave]: e.target.value.replace(CARACTERES_CONTROL, '') }))}
              disabled={guardando}
              className={CLASE_CAMPO}
            />
          </div>
        ))}

        <div>
          <label htmlFor="editar-qr-Especialidad" className={CLASE_ETIQUETA}>{t.especialidad}</label>
          <Desplegable
            id="editar-qr-Especialidad"
            valor={idEspecialidad}
            onChange={setIdEspecialidad}
            deshabilitado={guardando}
            opciones={[{ valor: '', etiqueta: t.ninguna }, ...especialidades.map((e) => ({ valor: e.id, etiqueta: e.nombre }))]}
          />
        </div>

        <div className="p-4 bg-cyan-50 rounded-xl border border-cyan-100 flex gap-3">
          <Info className="h-5 w-5 text-cyan-600 shrink-0" />
          <p className="text-[10px] font-bold text-cyan-800 leading-tight">{t.aviso}</p>
        </div>

        <div className="pt-2 flex gap-3">
          <button type="button" onClick={onCerrar} disabled={guardando} className="flex-1 py-2.5 text-sm font-bold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors disabled:opacity-50">{t.cancelar}</button>
          <button
            type="submit"
            disabled={guardando || isOffline || !completo || !hayCambios}
            className="flex-1 disabled:opacity-50 disabled:cursor-not-allowed py-2.5 text-sm font-bold text-white bg-gradient-to-r from-cyan-600 to-cyan-400 rounded-xl shadow-md shadow-cyan-500/20 transition-all"
          >
            {guardando ? t.guardando : t.guardar}
          </button>
        </div>
      </form>
    </motion.div>
  );
}

/**
 * Edición de los datos de ubicación de una etiqueta QR. El botón Guardar solo se
 * habilita cuando hay cambios válidos (mismo criterio que el resto de modales de Fixent).
 */
export default function ModalEdicionQR({ etiqueta, idioma = 'es', especialidades = [], guardando = false, isOffline = false, onGuardar, onCerrar }) {
  return (
    <AnimatePresence>
      {etiqueta && (
        <motion.div
          key="fondo-edicion-qr"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
          onMouseDown={(evento) => { if (evento.target === evento.currentTarget && !guardando) onCerrar(); }}
        >
          <FormularioEdicion
            key={etiqueta.id}
            etiqueta={etiqueta}
            idioma={idioma}
            especialidades={especialidades}
            guardando={guardando}
            isOffline={isOffline}
            onGuardar={onGuardar}
            onCerrar={onCerrar}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
