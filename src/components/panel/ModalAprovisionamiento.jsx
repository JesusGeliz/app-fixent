import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Desplegable from '../Desplegable';
import { Save, Wifi, WifiOff, XCircle } from 'lucide-react';
import { IconoInfo } from './GloboInfo';
import { etiquetaDeRol } from '../../utils/duracionTurno';
import { MAX_ESPECIALIDADES_TECNICO, nombresDeEspecialidad } from '../../utils/especialidadesTecnico';
import { mismaSede, sedeBaseDe } from '../../utils/asignacionPorSede';
import BotonIcono from './BotonIcono';

// Modal de alta y edición: registra o edita personal (técnicos, empleados,
// administradores) y áreas operativas (especialidades). Es presentacional: el formulario,
// su borrador y el guardado real los controla el Panel. Compacto: no desplaza (el scroll queda solo como
// respaldo para pantallas diminutas) y las notas largas viven tras el icono de información.

const TITULO_ALTA = {
  es: { tecnico: 'Añadir técnico', empleado: 'Añadir empleado', administrador: 'Añadir administrador', socio: 'Añadir administrador principal', otro: 'Añadir personal' },
  en: { tecnico: 'Add technician', empleado: 'Add employee', administrador: 'Add administrator', socio: 'Add primary administrator', otro: 'Add team member' },
};

// Textos del campo de especialidades del técnico (un técnico puede tener varias; la primera es la principal).
const TEXTOS = {
  es: {
    especialidades: 'Especialidades', sinEspecialidad: 'Sin especialidad', definidaPorAlerta: 'Definida por la alerta',
    ayudaEspecialidades: (max) => `Puedes elegir hasta ${max}; la primera es la principal. Sin especialidad, solo recibe lo que se le asigne a mano.`,
    sinMatriz: 'Aún no hay especialidades. Crea una en Equipo y especialidades; mientras tanto, el técnico solo recibirá lo que se le asigne a mano.',
    sedeBase: 'Sede base (opcional)', sinSedeBase: 'Sin sede base', sedeSinEtiquetas: 'sin etiquetas',
    ayudaSedeBase: 'La asignación automática le da primero los tickets de esa sede. Sin sede base, cuenta como de todas las sedes.',
  },
  en: {
    especialidades: 'Specialties', sinEspecialidad: 'No specialty', definidaPorAlerta: 'Set by the alert',
    ayudaEspecialidades: (max) => `You can pick up to ${max}; the first is the main one. With no specialty, they only get what is assigned by hand.`,
    sinMatriz: 'There are no specialties yet. Create one in Team and specialties; until then, the technician only gets what is assigned by hand.',
    sedeBase: 'Home site (optional)', sinSedeBase: 'No home site', sedeSinEtiquetas: 'no labels',
    ayudaSedeBase: 'Automatic assignment gives them that site\u2019s tickets first. With no home site, they count as working at every site.',
  },
};

const NOTAS = {
  usuario: {
    es: 'Al registrar a la persona, Fixent le enviará un correo para que cree su propia contraseña. Por seguridad, las contraseñas nunca se muestran en pantalla.',
    en: 'When you register this person, Fixent will send them an email to create their own password. For security, passwords are never shown on screen.',
  },
  especialidad: {
    es: 'Al crear esta área, queda disponible al instante para que los técnicos la sumen a su perfil.',
    en: 'Once you create this area, it is available right away for technicians to add to their profile.',
  },
};
export default function ModalAprovisionamiento({
  borradorRestaurado, cerrarModal, conexionRestaurada, especialidadBloqueada = false, especialidadesBD, formData,
  guardando, handleGuardarEspecialidad, handleGuardarUsuario, handleInputChange, hayCambios, idioma,
  isModalOpen, isOffline, modalEditId, modalMode, alIrALaPagina, sedes = [],
}) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  // Sede base del técnico (RD-104). Se elige de las sedes de las etiquetas; si la que tiene guardada ya no existe en ninguna
  // etiqueta, se sigue mostrando (con su aviso) para que la administración pueda verla y quitarla.
  const sedeActual = sedeBaseDe(formData);
  const sedeCoincidente = sedes.find((sede) => mismaSede(sede, sedeActual));
  const opcionesSede = [
    { valor: '', etiqueta: t.sinSedeBase },
    ...sedes.map((sede) => ({ valor: sede, etiqueta: sede })),
    ...(sedeActual && !sedeCoincidente ? [{ valor: sedeActual, etiqueta: `${sedeActual} · ${t.sedeSinEtiquetas}` }] : []),
  ];
  // Esc cierra el modal (salvo mientras se guarda), igual que la ventana de ticket.
  useEffect(() => {
    if (!isModalOpen || guardando) return undefined;
    const alPulsar = (evento) => { if (evento.key === 'Escape') cerrarModal(); };
    document.addEventListener('keydown', alPulsar);
    return () => document.removeEventListener('keydown', alPulsar);
  }, [isModalOpen, guardando, cerrarModal]);

  return (
    <AnimatePresence>
      {isModalOpen && (
        <motion.div 
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
          onMouseDown={(evento) => { if (evento.target === evento.currentTarget && !guardando) cerrarModal(); }}
        >
          <motion.div 
            initial={{ scale: 0.95, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 10 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100 bg-slate-50/50 shrink-0">
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                {modalMode === 'especialidad' 
                  ? (modalEditId ? (idioma === 'es' ? 'Editar área operativa' : 'Edit operational area') : (idioma === 'es' ? 'Nueva área operativa' : 'New operational area'))
                  : (modalEditId ? (idioma === 'es' ? 'Editar registro' : 'Edit record') : (TITULO_ALTA[idioma] ?? TITULO_ALTA.es)[formData.rol] ?? (TITULO_ALTA[idioma] ?? TITULO_ALTA.es).otro)}
              </h3>
              <div className="flex items-center gap-2">
                {!modalEditId && <IconoInfo texto={(NOTAS[modalMode] ?? NOTAS.usuario)[idioma] ?? (NOTAS[modalMode] ?? NOTAS.usuario).es} etiqueta={idioma === 'es' ? 'Más información' : 'More information'} alineacion="derecha" />}
                <BotonIcono etiqueta={idioma === 'es' ? 'Cerrar' : 'Close'} alineacion="derecha" onClick={cerrarModal} disabled={guardando} className="text-slate-400 hover:text-red-500 transition-colors disabled:opacity-50"><XCircle className="h-5 w-5" aria-hidden="true" /></BotonIcono>
              </div>
            </div>

            <div className="overflow-y-auto custom-scrollbar p-5">
              <div className={`space-y-3 ${isOffline || conexionRestaurada || (borradorRestaurado && modalMode === 'usuario') ? 'mb-4' : ''}`}>
                {isOffline && <div className="flex gap-3 rounded-xl border border-orange-200 bg-orange-50 p-4 text-orange-700"><WifiOff className="h-5 w-5 shrink-0" /><div className="flex flex-col gap-1"><p className="text-sm font-bold">{idioma === 'es' ? 'Sin conexión a red' : 'No network connection'}</p><p className="text-xs font-medium leading-relaxed">{idioma === 'es' ? 'Tus datos están a salvo. El envío se reanuda cuando vuelva la conexión.' : 'Your data is safe. Sending resumes when the connection is back.'}</p></div></div>}
                {conexionRestaurada && !isOffline && <div className="flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-700"><Wifi className="h-5 w-5 shrink-0" /><p className="text-sm font-medium leading-relaxed">{idioma === 'es' ? 'Conexión restaurada. Sistema en línea.' : 'Connection restored. System online.'}</p></div>}
                {borradorRestaurado && modalMode === 'usuario' && <div className="flex gap-3 rounded-xl border border-cyan-200 bg-cyan-50 p-4 text-cyan-800"><Save className="h-5 w-5 shrink-0 mt-0.5 text-cyan-600" /><p className="text-sm font-semibold leading-relaxed">{idioma === 'es' ? 'Se recuperó el formulario que dejaste a medias.' : 'Your unfinished form was restored.'}</p></div>}
              </div>

              {modalMode === 'especialidad' ? (
                /* ====== FORMULARIO ESPECIALIDADES ====== */
                <form onSubmit={handleGuardarEspecialidad} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">{idioma === 'es' ? 'Nombre del área operativa' : 'Operational area name'}</label>
                    <input type="text" required placeholder={idioma === 'es' ? 'Ej. Redes Contra Incendio' : 'Ex. Fire Networks'} value={formData.nombre} onChange={(e) => handleInputChange('nombre', e.target.value)} disabled={guardando} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">{idioma === 'es' ? 'SLA Máximo (Horas)' : 'Max SLA (Hours)'}</label>
                      <Desplegable
                        valor={formData.sla}
                        onChange={(valor) => handleInputChange('sla', valor)}
                        deshabilitado={guardando}
                        opciones={['2', '4', '12', '24', '48'].map((h) => ({ valor: h, etiqueta: `${h} Horas` }))}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">{idioma === 'es' ? 'Asignación' : 'Assignment'}</label>
                      <Desplegable
                        valor={formData.ruteo}
                        onChange={(valor) => handleInputChange('ruteo', valor)}
                        deshabilitado={guardando}
                        opciones={[
                          { valor: 'automatico', etiqueta: idioma === 'es' ? 'Automática (Ruteo)' : 'Auto (Routing)' },
                          { valor: 'manual', etiqueta: 'Manual' },
                        ]}
                      />
                    </div>
                  </div>
                  <div className="pt-2 flex gap-3">
                    <button type="button" onClick={cerrarModal} className="flex-1 py-2.5 text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors">{idioma === 'es' ? 'Cancelar' : 'Cancel'}</button>
                    <button type="submit" disabled={guardando || !hayCambios} className="flex-1 disabled:opacity-50 disabled:cursor-not-allowed py-2.5 text-sm font-bold text-white bg-gradient-to-r from-cyan-600 to-cyan-400 rounded-xl shadow-md shadow-cyan-500/20 active:scale-[0.98] transition-all">
                      {guardando ? (idioma === 'es' ? 'Guardando...' : 'Saving...') : modalEditId ? (idioma === 'es' ? 'Guardar cambios' : 'Save changes') : (idioma === 'es' ? 'Registrar área' : 'Register area')}
                    </button>
                  </div>
                </form>
              ) : (
                /* ====== FORMULARIO USUARIOS ====== */
                <form onSubmit={handleGuardarUsuario} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      {idioma === 'es' ? 'Nombre completo' : 'Full name'}
                    </label>
                    <input type="text" required placeholder="Ej. Juan Pérez" value={formData.nombre} onChange={(e) => handleInputChange('nombre', e.target.value)} disabled={guardando} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500" />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      {idioma === 'es' ? 'Correo corporativo' : 'Corporate email'}
                    </label>
                    <input type="email" required placeholder="usuario@fixent.coop" value={formData.email} onChange={(e) => handleInputChange('email', e.target.value)} disabled={guardando} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500" />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">{idioma === 'es' ? 'Rol asignado' : 'Assigned role'}</label>
                      <div className="py-2.5 px-4 bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 uppercase tracking-tight">
                        {formData.rol === 'socio' ? etiquetaDeRol('socio', idioma) :
                         formData.rol === 'administrador' ? etiquetaDeRol('administrador', idioma) : 
                         formData.rol === 'empleado' ? (idioma === 'es' ? 'Empleado base' : 'Base employee') : 
                         (idioma === 'es' ? 'Técnico operativo' : 'Field technician')}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">{idioma === 'es' ? 'Estado de cuenta' : 'Account status'}</label>
                      <Desplegable
                        valor={formData.estado}
                        onChange={(valor) => handleInputChange('estado', valor)}
                        deshabilitado={guardando}
                        opciones={[
                          { valor: 'Activo', etiqueta: idioma === 'es' ? 'Activo' : 'Active' },
                          { valor: 'Inactivo', etiqueta: idioma === 'es' ? 'Inactivo' : 'Inactive' },
                        ]}
                      />
                    </div>
                  </div>

                  {formData.rol === 'tecnico' && (
                    <div>
                      <label htmlFor="alta-especialidades" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">{t.especialidades}</label>
                      {especialidadBloqueada ? (
                        // Llegó desde una alerta «especialidad sin técnicos»: la especialidad ya está decidida y se muestra como dato.
                        <p className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700">
                          <span className="min-w-0 fx-texto">{nombresDeEspecialidad(formData, especialidadesBD || [])}</span>
                          <span className="shrink-0 text-[11px] font-semibold text-slate-500">{t.definidaPorAlerta}</span>
                        </p>
                      ) : (
                        <>
                          <Desplegable
                            id="alta-especialidades"
                            multiple
                            maximo={MAX_ESPECIALIDADES_TECNICO}
                            placeholder={t.sinEspecialidad}
                            valor={formData.ID_Especialidades ?? []}
                            onChange={(valores) => handleInputChange('ID_Especialidades', valores)}
                            deshabilitado={guardando || (especialidadesBD || []).length === 0}
                            opciones={(especialidadesBD || []).map((esp) => ({ valor: esp.id, etiqueta: esp.nombre }))}
                          />
                          <p className="mt-1 px-1 text-[11px] font-medium leading-snug text-slate-500">
                            {(especialidadesBD || []).length === 0 ? t.sinMatriz : t.ayudaEspecialidades(MAX_ESPECIALIDADES_TECNICO)}
                          </p>
                        </>
                      )}
                    </div>
                  )}

                  {formData.rol === 'tecnico' && (sedes.length > 1 || sedeActual) && (
                    <div>
                      <label htmlFor="alta-sede-base" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">{t.sedeBase}</label>
                      <Desplegable
                        id="alta-sede-base"
                        valor={sedeCoincidente ?? sedeActual}
                        onChange={(valor) => handleInputChange('sedeBase', valor)}
                        deshabilitado={guardando}
                        opciones={opcionesSede}
                      />
                      <p className="mt-1 px-1 text-[11px] font-medium leading-snug text-slate-500">{t.ayudaSedeBase}</p>
                    </div>
                  )}

                  {formData.rol === 'empleado' && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">{idioma === 'es' ? 'Departamento' : 'Department'}</label>
                      <input type="text" placeholder={idioma === 'es' ? 'Ej. Mantenimiento' : 'Ex. Maintenance'} value={formData.departamento} onChange={(e) => handleInputChange('departamento', e.target.value)} disabled={guardando} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500" />
                    </div>
                  )}

                  <div className="pt-2 flex gap-3">
                    <button type="button" onClick={cerrarModal} className="flex-1 py-2.5 text-sm font-bold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors">{idioma === 'es' ? 'Cancelar' : 'Cancel'}</button>
                    <button type="submit" disabled={guardando || !hayCambios} className="flex-1 disabled:opacity-50 disabled:cursor-not-allowed py-2.5 text-sm font-bold text-white bg-gradient-to-r from-cyan-600 to-cyan-400 rounded-xl shadow-md shadow-cyan-500/20 active:scale-[0.98] transition-all">
                      {guardando ? (idioma === 'es' ? 'Procesando...' : 'Processing...') : modalEditId ? (idioma === 'es' ? 'Guardar cambios' : 'Save changes') : (idioma === 'es' ? 'Registrar e invitar' : 'Register and invite')}
                    </button>
                  </div>
                  {/* Acción rápida desde Inicio: la alta se hace aquí mismo; si se quiere, se sigue en la página completa. */}
                  {alIrALaPagina && !modalEditId && (
                    <button type="button" onClick={alIrALaPagina} disabled={guardando} className="w-full rounded-lg py-1 text-center text-xs font-bold text-cyan-700 transition-colors hover:text-cyan-900 disabled:opacity-50">
                      {idioma === 'es' ? 'Ir a Equipo y especialidades' : 'Go to Team and specialties'}
                    </button>
                  )}
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
