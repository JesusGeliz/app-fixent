import { useState } from 'react';
import { Layers, Search, SearchX, ShieldCheck, User, Wrench } from 'lucide-react';
import BarraFiltros, { FiltroLista } from '../FiltrosLista';
import EncabezadoSeccion from './EncabezadoSeccion';
import ModalDetalleEquipo from './ModalDetalleEquipo';
import { TablaEspecialidades, TablaPersonal } from './TablasEquipo';

const TEXTOS = {
  es: {
    titulo: 'Búsqueda en el equipo', coincidencias: 'Mostrando coincidencias para:',
    tipo: 'Tipo', todosLosTipos: 'Todos los tipos', estado: 'Estado', todosLosEstados: 'Todos los estados', activo: 'Activo', inactivo: 'Inactivo',
    tipos: { tecnicos: 'Técnicos', especialidades: 'Especialidades', empleados: 'Empleados', administradores: 'Administradores' },
    secciones: { tecnicos: 'Técnicos', especialidades: 'Especialidades encontradas', empleados: 'Empleados base', administradores: 'Administradores encontrados' },
    limpiar: 'Limpiar filtros', resultados: (n) => `${n} resultado${n === 1 ? '' : 's'}`,
    vacioTitulo: 'No se encontraron resultados', vacioDetalle: 'Intenta ajustar los términos de búsqueda o elimina los filtros aplicados.',
  },
  en: {
    titulo: 'Team search', coincidencias: 'Showing matches for:',
    tipo: 'Type', todosLosTipos: 'All types', estado: 'Status', todosLosEstados: 'All statuses', activo: 'Active', inactivo: 'Inactive',
    tipos: { tecnicos: 'Technicians', especialidades: 'Specialties', empleados: 'Employees', administradores: 'Administrators' },
    secciones: { tecnicos: 'Technicians', especialidades: 'Specialties found', empleados: 'Base employees', administradores: 'Administrators found' },
    limpiar: 'Clear filters', resultados: (n) => `${n} result${n === 1 ? '' : 's'}`,
    vacioTitulo: 'No results found', vacioDetalle: 'Try adjusting the search terms or remove the applied filters.',
  },
};

const ICONOS = { tecnicos: Wrench, especialidades: Layers, empleados: User, administradores: ShieldCheck };

// Resultados de la búsqueda global: agrupa técnicos, especialidades, empleados y administradores que
// coinciden con el término del buscador. El filtrado lo calcula el Panel; las tablas y el
// detalle son los mismos de la sección Equipo.
export default function VistaBusqueda({
  abrirModal, administradoresFiltrados, busqueda, categoriasSeleccionadas, empleadosFiltrados, especialidadesFiltradas,
  filtroEstado, handleEliminarEspecialidad, handleEliminarPersonal, idioma, isOffline, mostrarCategoria,
  puedeGestionarAdmins = false, setCategoriasSeleccionadas, setFiltroEstado, tecnicosData, tecnicosFiltrados, totalResultados,
  traducirDepto, traducirEspecialidad,
}) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const [detalle, setDetalle] = useState(null);
  const abrirDetalle = (tipo, dato) => setDetalle({ tipo, dato });
  const editarDesdeDetalle = ({ tipo, dato }) => { setDetalle(null); abrirModal(tipo, dato); };
  const eliminarDesdeDetalle = ({ tipo, dato }) => {
    setDetalle(null);
    if (tipo === 'especialidad') handleEliminarEspecialidad(dato.id);
    else handleEliminarPersonal(dato.id);
  };

  const tipoElegido = categoriasSeleccionadas.length === 1 ? categoriasSeleccionadas[0] : '';
  const hayFiltros = categoriasSeleccionadas.length > 0 || filtroEstado !== 'todos';
  const limpiarFiltros = () => {
    setCategoriasSeleccionadas([]);
    setFiltroEstado('todos');
  };

  const bloque = (clave, cantidad, contenido) => mostrarCategoria(clave) && cantidad > 0 && (
    <div className="space-y-3">
      {(() => {
        const Icono = ICONOS[clave];
        return (
          <h3 className="flex items-center gap-2 border-b border-slate-200 pb-2 text-sm font-bold uppercase tracking-wider text-slate-500">
            <Icono className="h-4 w-4" /> {t.secciones[clave]} ({cantidad})
          </h3>
        );
      })()}
      {contenido}
    </div>
  );

  const propsPersonal = { idioma, isOffline, onDetalle: abrirDetalle, onEditar: abrirModal, onEliminar: handleEliminarPersonal, traducirEspecialidad, traducirDepto };

  return (
    <div className="space-y-6">
      <EncabezadoSeccion
        titulo={t.titulo}
        descripcion={<span className="inline-flex items-center gap-2"><Search className="h-4 w-4" /> {t.coincidencias} <span className="font-bold text-cyan-600">&quot;{busqueda}&quot;</span></span>}
      />

      <BarraFiltros hayFiltros={hayFiltros} onLimpiar={limpiarFiltros} textoLimpiar={t.limpiar} resumen={t.resultados(totalResultados)}>
        <FiltroLista
          etiqueta={t.tipo}
          valor={tipoElegido}
          onChange={(valor) => setCategoriasSeleccionadas(valor ? [valor] : [])}
         
          opciones={[{ valor: '', etiqueta: t.todosLosTipos }, ...Object.keys(t.tipos).map((clave) => ({ valor: clave, etiqueta: t.tipos[clave] }))]}
        />
        <FiltroLista
          etiqueta={t.estado}
          valor={filtroEstado}
          onChange={setFiltroEstado}
         
          opciones={[{ valor: 'todos', etiqueta: t.todosLosEstados }, { valor: 'activo', etiqueta: t.activo }, { valor: 'inactivo', etiqueta: t.inactivo }]}
        />
      </BarraFiltros>

      {totalResultados === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-20 text-center shadow-sm">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-slate-100 bg-slate-50"><SearchX className="h-8 w-8 text-slate-300" /></div>
          <h3 className="mb-2 text-lg font-bold text-slate-900">{t.vacioTitulo}</h3>
          <p className="max-w-md text-sm text-slate-500">{t.vacioDetalle}</p>
        </div>
      ) : (
        <div className="space-y-8">
          {bloque('tecnicos', tecnicosFiltrados.length, <TablaPersonal tipo="tecnico" filas={tecnicosFiltrados} {...propsPersonal} />)}
          {bloque('especialidades', especialidadesFiltradas.length, (
            <TablaEspecialidades
              especialidades={especialidadesFiltradas} tecnicos={tecnicosData} idioma={idioma} isOffline={isOffline}
              onDetalle={abrirDetalle} onEditar={abrirModal} onEliminar={handleEliminarEspecialidad} traducirEspecialidad={traducirEspecialidad}
            />
          ))}
          {bloque('empleados', empleadosFiltrados.length, <TablaPersonal tipo="empleado" filas={empleadosFiltrados} {...propsPersonal} />)}
          {bloque('administradores', administradoresFiltrados.length, <TablaPersonal tipo="administrador" filas={administradoresFiltrados} soloLectura={!puedeGestionarAdmins} {...propsPersonal} />)}
        </div>
      )}

      <ModalDetalleEquipo
        detalle={detalle}
        idioma={idioma}
        isOffline={isOffline}
        soloLectura={detalle?.tipo === 'administrador' && !puedeGestionarAdmins}
        tecnicos={tecnicosData}
        traducirDepto={traducirDepto}
        traducirEspecialidad={traducirEspecialidad}
        onCerrar={() => setDetalle(null)}
        onEditar={editarDesdeDetalle}
        onEliminar={eliminarDesdeDetalle}
      />
    </div>
  );
}
