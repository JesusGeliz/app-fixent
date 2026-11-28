import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Layers, PenLine, ShieldCheck, Trash2, WifiOff, XCircle } from 'lucide-react';
import EstadoChip from './EstadoChip';
import { FilaDato as Fila, SeccionDetalle } from '../DatosDetalle';
import { codigoEspecialidad, idCortoPersonal } from '../../utils/idCorto';
import { etiquetaDeRol } from '../../utils/duracionTurno';
import { cubreEspecialidad } from '../../utils/especialidadesTecnico';
import BotonIcono from './BotonIcono';

const TEXTOS = {
  es: {
    titulos: { tecnico: 'Técnico', empleado: 'Empleado', administrador: 'Administrador', especialidad: 'Especialidad' },
    contacto: 'Contacto', asignacion: 'Asignación', configuracion: 'Configuración', codigo: 'Código', correo: 'Correo', estado: 'Estado', rol: 'Rol', especialidad: 'Especialidad',
    departamento: 'Departamento', resueltos: 'Tickets resueltos', sinDato: 'Sin registrar',
    ruteo: 'Ruteo', ruteoAuto: 'Auto-ruteo', ruteoManual: 'Asignación manual',
    sla: 'SLA base', horas: 'h (máx.)', tecnicos: 'Técnicos asignados', ningunTecnico: 'Aún no hay técnicos con esta especialidad.',
    editar: 'Editar', eliminar: 'Eliminar', cerrar: 'Cerrar',
    sinRed: 'Sin conexión: editar y eliminar requieren red.',
    soloPrincipal: 'Solo el Administrador principal puede modificar o retirar administradores.',
  },
  en: {
    titulos: { tecnico: 'Technician', empleado: 'Employee', administrador: 'Administrator', especialidad: 'Specialty' },
    contacto: 'Contact', asignacion: 'Assignment', configuracion: 'Settings', codigo: 'Code', correo: 'Email', estado: 'Status', rol: 'Role', especialidad: 'Specialty',
    departamento: 'Department', resueltos: 'Resolved tickets', sinDato: 'Not recorded',
    ruteo: 'Routing', ruteoAuto: 'Auto-routing', ruteoManual: 'Manual assignment',
    sla: 'Base SLA', horas: 'h (max.)', tecnicos: 'Assigned technicians', ningunTecnico: 'No technicians with this specialty yet.',
    editar: 'Edit', eliminar: 'Delete', cerrar: 'Close',
    sinRed: 'Offline: editing and deleting require a network.',
    soloPrincipal: 'Only the Principal administrator can edit or remove administrators.',
  },
};


function Contenido({ detalle, idioma, isOffline, soloLectura = false, tecnicos, traducirDepto, traducirEspecialidad, onCerrar, onEditar, onEliminar }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const { tipo, dato } = detalle;
  const esEspecialidad = tipo === 'especialidad';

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
    return () => document.removeEventListener('keydown', alPulsarTecla);
  }, []);

  const asignados = esEspecialidad ? tecnicos.filter((tec) => cubreEspecialidad(tec, dato)) : [];
  const iniciales = String(dato.nombre || '').split(' ').filter(Boolean).map((n) => n[0]).join('').substring(0, 2).toUpperCase();
  const esAutomatico = dato.tipo_ruteo !== 'manual';
  const codigo = esEspecialidad ? codigoEspecialidad(dato) : idCortoPersonal(dato);

  return (
    <motion.div
      initial={{ scale: 0.95, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 10 }}
      transition={{ duration: 0.15, ease: 'easeOut' }}
      role="dialog" aria-modal="true" aria-label={`${t.titulos[tipo]}: ${dato.nombre}`}
      className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
    >
      <div className="relative shrink-0 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-cyan-50/40 px-6 py-5">
        <BotonIcono etiqueta={t.cerrar} alineacion="derecha" claseRaiz="absolute right-4 top-4" onClick={onCerrar} className="text-slate-400 transition-colors hover:text-red-500"><XCircle className="h-5 w-5" aria-hidden="true" /></BotonIcono>
        <div className="flex items-center gap-4 pr-6">
          {esEspecialidad
            ? <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-cyan-100 bg-white text-cyan-600 shadow-sm"><Layers className="h-6 w-6" /></div>
            : <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-sm font-bold text-slate-600 shadow-sm">{iniciales}</div>}
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-700">{t.titulos[tipo]}</p>
            <p className="fx-texto text-lg font-bold leading-tight text-slate-900">{esEspecialidad ? traducirEspecialidad(dato.nombre) : dato.nombre}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-white px-2 py-0.5 text-xs font-bold text-slate-600 ring-1 ring-slate-200">{codigo}</span>
              {!esEspecialidad && <EstadoChip estado={dato.estado} idioma={idioma} />}
            </div>
          </div>
        </div>
      </div>

      <div className="custom-scrollbar overflow-y-auto px-6 py-5">
        <div className="space-y-4">
          {!esEspecialidad && (
            <SeccionDetalle titulo={t.contacto}>
              <Fila etiqueta={t.correo}><span>{dato.email}</span></Fila>
            </SeccionDetalle>
          )}
          <SeccionDetalle titulo={esEspecialidad ? t.configuracion : t.asignacion}>
            {tipo === 'tecnico' && <Fila etiqueta={t.especialidad}>{dato.especialidad ? traducirEspecialidad(dato.especialidad) : t.sinDato}</Fila>}
            {tipo === 'tecnico' && <Fila etiqueta={t.resueltos}>{dato.tickets ?? 0}</Fila>}
            {tipo === 'empleado' && <Fila etiqueta={t.departamento}>{dato.departamento ? traducirDepto(dato.departamento) : t.sinDato}</Fila>}
            {tipo === 'administrador' && <Fila etiqueta={t.rol}>{etiquetaDeRol(dato.rol, idioma)}</Fila>}
            {esEspecialidad && <Fila etiqueta={t.ruteo}>{esAutomatico ? t.ruteoAuto : t.ruteoManual}</Fila>}
            {esEspecialidad && <Fila etiqueta={t.sla}>{dato.sla_base} {t.horas}</Fila>}
          </SeccionDetalle>
        </div>

        {esEspecialidad && (
          <div className="mt-4">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-cyan-700">{t.tecnicos} ({asignados.length})</p>
            {asignados.length === 0 ? (
              <p className="rounded-xl border border-slate-100 px-4 py-3 text-sm font-medium text-slate-500">{t.ningunTecnico}</p>
            ) : (
              <ul className="custom-scrollbar max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-100">
                {asignados.map((tec) => (
                  <li key={tec.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="fx-texto text-sm font-bold text-slate-800">{tec.nombre}</span>
                    <EstadoChip estado={tec.estado} idioma={idioma} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-slate-100 bg-slate-50/50 px-6 py-4">
        {soloLectura ? (
          <p className="flex items-center gap-2 text-xs font-bold text-slate-600"><ShieldCheck className="h-4 w-4 shrink-0 text-slate-400" /> {t.soloPrincipal}</p>
        ) : (
        <div className="flex gap-2.5">
          <button
            type="button" disabled={isOffline} onClick={() => onEditar(detalle)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40"
          >
            <PenLine className="h-4.5 w-4.5" /> {t.editar}
          </button>
          <button
            type="button" disabled={isOffline} onClick={() => onEliminar(detalle)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-red-100 bg-red-50 px-3 py-2.5 text-sm font-bold text-red-600 transition-colors hover:bg-red-100 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40"
          >
            <Trash2 className="h-4.5 w-4.5" /> {t.eliminar}
          </button>
        </div>
        )}
        {isOffline && !soloLectura && <p className="mt-3 flex items-center gap-2 text-xs font-bold text-orange-700"><WifiOff className="h-4 w-4 shrink-0" /> {t.sinRed}</p>}
      </div>
    </motion.div>
  );
}

/**
 * Detalle de un técnico, empleado, administrador o especialidad al hacer clic en su fila.
 * Con `soloLectura` (administrador que no es principal viendo a otro administrador) no ofrece editar ni eliminar.
 * Se cierra con Esc, con la X o al hacer clic fuera (mismo patrón que el detalle de QR).
 */
export default function ModalDetalleEquipo({ detalle, ...resto }) {
  return (
    <AnimatePresence>
      {detalle && (
        <motion.div
          key="fondo-detalle-equipo"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          onMouseDown={(evento) => { if (evento.target === evento.currentTarget) resto.onCerrar(); }}
        >
          <Contenido key={`${detalle.tipo}-${detalle.dato.id}`} detalle={detalle} {...resto} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
