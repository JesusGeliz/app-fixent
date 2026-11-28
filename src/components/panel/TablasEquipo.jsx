import EstadoChip from './EstadoChip';
import { CeldaId, CeldaLista, FilaLista, TablaLista } from '../ListaTabla';
import { codigoEspecialidad, idCortoPersonal } from '../../utils/idCorto';
import { etiquetaDeRol } from '../../utils/duracionTurno';
import { esPrincipal } from '../../utils/permisosRol';
import { cubreEspecialidad } from '../../utils/especialidadesTecnico';
import { Activity, Briefcase, Clock, Layers, PenLine, ShieldCheck, Trash2, Users } from 'lucide-react';

import GloboInfo from './GloboInfo';
import { CLASE_TEXTO_TOCABLE } from './estilosBoton';
// Tablas del equipo: ID, persona (nombre y correo), dato clave y estado. El resto de la
// información (tickets resueltos, rol, etc.) se ve al abrir el detalle de la fila.
const iniciales = (nombre) => String(nombre || '').split(' ').filter(Boolean).map((n) => n[0]).join('').substring(0, 2).toUpperCase();

const Acciones = ({ idioma, isOffline, onEditar, onEliminar, etiquetaEditar }) => (
  <div className="flex justify-end gap-1">
    <GloboInfo texto={etiquetaEditar ?? (idioma === 'es' ? 'Editar' : 'Edit')}>{(propiedades) => (<button {...propiedades}
      type="button"
      onClick={(e) => { e.stopPropagation(); onEditar(); }}
      disabled={isOffline}
      className="rounded-xl p-2 text-slate-400 transition-all hover:bg-cyan-50 hover:text-cyan-600 active:scale-95 disabled:opacity-50"
      aria-label={etiquetaEditar ?? (idioma === 'es' ? 'Editar' : 'Edit')}
    >
      <PenLine className="h-4.5 w-4.5" />
    </button>)}</GloboInfo>
    <GloboInfo texto={idioma === 'es' ? 'Eliminar' : 'Delete'}>{(propiedades) => (<button {...propiedades}
      type="button"
      onClick={(e) => { e.stopPropagation(); onEliminar(); }}
      disabled={isOffline}
      className="rounded-xl p-2 text-slate-400 transition-all hover:bg-red-50 hover:text-red-600 active:scale-95 disabled:opacity-50"
      aria-label={idioma === 'es' ? 'Eliminar' : 'Delete'}
    >
      <Trash2 className="h-4.5 w-4.5" />
    </button>)}</GloboInfo>
  </div>
);

const ETIQUETAS = {
  tecnico: { es: ['Técnico', 'Especialidad'], en: ['Technician', 'Specialty'], prefijo: 'TEC' },
  empleado: { es: ['Empleado', 'Departamento'], en: ['Employee', 'Department'], prefijo: 'EMP' },
  administrador: { es: ['Administrador', 'Nivel de acceso'], en: ['Administrator', 'Access level'], prefijo: 'ADM' },
};

/**
 * Tabla de técnicos, empleados o administradores (`tipo`). Con `soloLectura` no ofrece editar ni
 * eliminar: el administrador que no es principal ve a los administradores pero no los modifica.
 */
export function TablaPersonal({ tipo, filas, idioma, isOffline, onDetalle, onEditar, onEliminar, traducirEspecialidad, traducirDepto, soloLectura = false }) {
  const [titulo, titulo2] = ETIQUETAS[tipo][idioma] ?? ETIQUETAS[tipo].es;
  const celdaClave = (fila) => {
    if (tipo === 'tecnico') {
      // Sin especialidad (técnico antiguo o aún sin elegir): solo recibe lo que se le asigne a mano.
      return fila.especialidad
        ? <span className="inline-flex max-w-full items-center fx-texto rounded-lg border border-cyan-100 bg-cyan-50 px-2.5 py-1 text-xs font-bold text-cyan-700">{traducirEspecialidad(fila.especialidad)}</span>
        : <span className="inline-flex max-w-full items-center fx-texto rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-500">{idioma === 'es' ? 'Sin especialidad' : 'No specialty'}</span>;
    }
    if (tipo === 'empleado') {
      return (
        <span className="inline-flex max-w-full items-center gap-1.5 fx-texto rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
          <Briefcase className="h-3 w-3 shrink-0" /> {fila.departamento ? traducirDepto(fila.departamento) : (idioma === 'es' ? 'Sin asignar' : 'Unassigned')}
        </span>
      );
    }
    return (
      <span className={`inline-flex max-w-full items-center gap-1.5 fx-texto rounded-lg border px-2.5 py-1 text-xs font-bold ${esPrincipal(fila.rol) ? 'border-indigo-100 bg-indigo-50 text-indigo-700' : 'border-cyan-100 bg-cyan-50 text-cyan-700'}`}>
        <ShieldCheck className="h-3 w-3 shrink-0" /> {etiquetaDeRol(fila.rol, idioma)}
      </span>
    );
  };

  return (
    <TablaLista
      columnas={[
        { clave: 'id', etiqueta: 'ID', className: 'hidden w-32 sm:table-cell' },
        { clave: 'nombre', etiqueta: titulo },
        { clave: 'clave', etiqueta: titulo2, className: 'hidden w-56 md:table-cell' },
        { clave: 'estado', etiqueta: idioma === 'es' ? 'Estado' : 'Status', className: 'w-28 sm:w-32' },
        { clave: 'acciones', etiqueta: idioma === 'es' ? 'Acciones' : 'Actions', soloLector: true, className: 'hidden w-24 sm:table-cell' },
      ]}
    >
      {filas.map((fila) => (
        <FilaLista key={fila.id} onClick={() => onDetalle(tipo, fila)}>
          <CeldaId codigo={idCortoPersonal(fila)} className="hidden sm:table-cell" />
          <CeldaLista>
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-xs font-bold text-slate-600 shadow-sm">{iniciales(fila.nombre)}</div>
              <div className="min-w-0">
                <button type="button" className={`block max-w-full fx-texto text-left text-sm font-bold text-slate-900 ${CLASE_TEXTO_TOCABLE}`}>{fila.nombre}</button>
                <p className="fx-texto text-xs font-medium text-slate-500">{fila.email}</p>
              </div>
            </div>
          </CeldaLista>
          <CeldaLista className="hidden md:table-cell">{celdaClave(fila)}</CeldaLista>
          <CeldaLista><EstadoChip estado={fila.estado} idioma={idioma} /></CeldaLista>
          <CeldaLista className="hidden sm:table-cell">
            {soloLectura
              ? <span className="block text-right text-xs font-medium text-slate-300" aria-hidden="true">—</span>
              : <Acciones idioma={idioma} isOffline={isOffline} onEditar={() => onEditar(tipo, fila)} onEliminar={() => onEliminar(fila.id)} />}
          </CeldaLista>
        </FilaLista>
      ))}
    </TablaLista>
  );
}

/** Tabla de la matriz de especialidades: código, área, ruteo, plazo y técnicos disponibles. */
export function TablaEspecialidades({ especialidades, tecnicos, idioma, isOffline, onDetalle, onEditar, onEliminar, traducirEspecialidad }) {
  return (
    <TablaLista
      columnas={[
        { clave: 'id', etiqueta: 'ID', className: 'hidden w-28 sm:table-cell' },
        { clave: 'nombre', etiqueta: idioma === 'es' ? 'Especialidad' : 'Specialty' },
        { clave: 'ruteo', etiqueta: idioma === 'es' ? 'Ruteo' : 'Routing', className: 'hidden w-44 md:table-cell' },
        { clave: 'sla', etiqueta: 'SLA', className: 'hidden w-24 sm:table-cell' },
        { clave: 'tecnicos', etiqueta: idioma === 'es' ? 'Técnicos' : 'Technicians', className: 'w-28 text-center' },
        { clave: 'acciones', etiqueta: idioma === 'es' ? 'Acciones' : 'Actions', soloLector: true, className: 'hidden w-24 sm:table-cell' },
      ]}
    >
      {especialidades.map((esp) => {
        // Inventario real: técnicos del equipo que trabajan esta área (un técnico puede estar en varias).
        const asignados = tecnicos.filter((tec) => cubreEspecialidad(tec, esp)).length;
        const esAutomatico = esp.tipo_ruteo !== 'manual';
        return (
          <FilaLista key={esp.id} onClick={() => onDetalle('especialidad', esp)}>
            <CeldaId codigo={codigoEspecialidad(esp)} className="hidden sm:table-cell" />
            <CeldaLista>
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-500 transition-colors group-hover:border-cyan-100 group-hover:bg-cyan-50 group-hover:text-cyan-600"><Layers className="h-4.5 w-4.5" /></div>
                <button type="button" className={`block max-w-full fx-texto text-left text-sm font-bold text-slate-900 ${CLASE_TEXTO_TOCABLE}`}>{traducirEspecialidad(esp.nombre)}</button>
              </div>
            </CeldaLista>
            <CeldaLista className="hidden md:table-cell">
              <span className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${esAutomatico ? 'border-cyan-200 bg-cyan-50 text-cyan-700' : 'border-slate-200 bg-slate-100 text-slate-600'}`}>
                <Activity className="h-3.5 w-3.5" /> {esAutomatico ? (idioma === 'es' ? 'Auto-ruteo' : 'Auto-routing') : 'Manual'}
              </span>
            </CeldaLista>
            <CeldaLista className="hidden sm:table-cell"><span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-slate-600"><Clock className="h-4 w-4 text-slate-400" /> {esp.sla_base} h</span></CeldaLista>
            <CeldaLista className="text-center"><span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700"><Users className="h-4 w-4 text-slate-400" /> {asignados}</span></CeldaLista>
            <CeldaLista className="hidden sm:table-cell">
              <Acciones idioma={idioma} isOffline={isOffline} onEditar={() => onEditar('especialidad', esp)} onEliminar={() => onEliminar(esp.id)} etiquetaEditar={idioma === 'es' ? 'Editar especialidad' : 'Edit specialty'} />
            </CeldaLista>
          </FilaLista>
        );
      })}
    </TablaLista>
  );
}
