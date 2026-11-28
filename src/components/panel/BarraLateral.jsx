import { Settings, X } from 'lucide-react';
import MarcaFixent from '../MarcaFixent';
import { SECCIONES } from './secciones';
import { seccionesPermitidas } from '../../utils/permisosRol';

// Grupos del menú; cada rol ve solo las secciones que le corresponden (utils/permisosRol).
const GRUPOS = [
  { clave: 'gerencial', es: 'Gerencial', en: 'Management', secciones: ['inicio', 'estadisticas', 'actividad', 'exportacion'] },
  { clave: 'operativo', es: 'Operativo', en: 'Operations', secciones: ['mistareas', 'tickets', 'agenda', 'nuevo'] },
  { clave: 'administracion', es: 'Administración', en: 'Administration', secciones: ['equipo', 'qrs'] },
];

const EnlaceSeccion = ({ icono: Icono, etiqueta, activo, onClick, insignia = 0 }) => (
  <button
    onClick={onClick}
    className={`relative w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg overflow-hidden transition-colors text-left ${activo ? 'bg-slate-800/80 text-white font-semibold' : 'text-slate-400 font-medium hover:text-slate-200 hover:bg-slate-800/50'}`}
  >
    {activo && <div className="absolute left-0 top-0 bottom-0 w-1 bg-cyan-500" />}
    <Icono className={`h-5 w-5 shrink-0 ${activo ? 'text-cyan-400' : ''}`} /> <span className="whitespace-nowrap">{etiqueta}</span>
    {insignia > 0 && <span className="ml-auto rounded-full bg-cyan-500 px-2 py-0.5 text-[11px] font-bold text-white">{insignia}</span>}
  </button>
);

// Barra lateral de navegación (sidebar) y su velo en móvil. Es presentacional:
// la sección activa y la navegación las controla el Panel.
export default function BarraLateral({
  idioma, irASeccion, rol, seccionActiva, serviciosEnCampo = false,
  setSidebarOpen, sidebarOpen, tareasPendientes = 0, ticketsSinAsignar,
}) {
  const permitidas = seccionesPermitidas(rol, { serviciosEnCampo });
  const insignias = { tickets: ticketsSinAsignar, mistareas: tareasPendientes };
  return (
    <>
    {sidebarOpen && <div className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm lg:hidden" onClick={() => setSidebarOpen(false)} />}
    <aside className={`fixed inset-y-0 left-0 z-50 w-[280px] flex flex-col bg-[#0F172A] transform transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_right,rgba(6,182,212,0.05),transparent_70%)] pointer-events-none" />
      <div className="relative z-10 flex items-center justify-between h-20 px-6 border-b border-slate-800/50">
        <MarcaFixent tono="oscuro" />
        <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-slate-400 hover:text-white transition-colors"><X className="h-6 w-6" /></button>
      </div>
      <nav className="relative z-10 flex-1 px-3 py-6 space-y-7 overflow-y-auto custom-scrollbar">
        {GRUPOS.map((grupo) => {
          const visibles = grupo.secciones.filter((clave) => permitidas.includes(clave));
          if (visibles.length === 0) return null;
          return (
            <div key={grupo.clave}>
              <h3 className="px-3 text-[10px] font-bold tracking-widest text-slate-500 uppercase mb-2">{grupo[idioma] ?? grupo.es}</h3>
              <div className="space-y-1">
                {visibles.map((clave) => (
                  <EnlaceSeccion
                    key={clave}
                    icono={SECCIONES[clave].icono}
                    etiqueta={SECCIONES[clave][idioma] ?? SECCIONES[clave].es}
                    activo={seccionActiva === clave}
                    onClick={() => irASeccion(clave)}
                    insignia={insignias[clave] ?? 0}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </nav>
      <div className="relative z-10 border-t border-slate-800/50 p-3">
        <button
          onClick={() => irASeccion('configuracion')}
          aria-current={seccionActiva === 'configuracion' ? 'page' : undefined}
          className={`relative flex w-full items-center gap-3 overflow-hidden rounded-lg px-3 py-2.5 text-sm transition-colors ${seccionActiva === 'configuracion' ? 'bg-slate-800/80 text-white' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
        >
          {seccionActiva === 'configuracion' && <div className="absolute bottom-0 left-0 top-0 w-1 bg-cyan-500" />}
          <Settings className={`h-5 w-5 shrink-0 ${seccionActiva === 'configuracion' ? 'text-cyan-400' : ''}`} />
          <span className="min-w-0 flex-1 fx-texto text-left font-semibold">{idioma === 'es' ? 'Configuración' : 'Settings'}</span>
        </button>
      </div>
    </aside>
    </>
  );
}
