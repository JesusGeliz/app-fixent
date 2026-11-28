import { useState } from 'react';
import PestanasSeccion from '../PestanasSeccion';
import ModalDetalleEquipo from './ModalDetalleEquipo';
import { TablaEspecialidades, TablaPersonal } from './TablasEquipo';
import EncabezadoSeccion from './EncabezadoSeccion';
import ConEsqueleto, { EsqueletoTabla } from './Esqueletos';
import { useEsqueleto } from '../../hooks/useEsqueleto';
import { Activity, Briefcase, Clock, Layers, Mail, PenLine, PlusCircle, Settings, ShieldCheck, Trash2, User, Users, WifiOff, Wrench } from 'lucide-react';

import GloboInfo from './GloboInfo';
// Sección «Equipo y especialidades»: pestañas de Técnicos, Matriz de
// Especialidades, Empleados base y Administradores. Es presentacional: los datos, filtros y
// acciones (alta, edición, baja) los entrega el Panel. Solo el Administrador principal nombra,
// edita y retira administradores (`puedeGestionarAdmins`); el resto de administradores los ve.
export default function SeccionEquipo({
  abrirModal, administradoresData, empleadosData, especialidadesBD, handleEliminarEspecialidad, handleEliminarPersonal,
  cargando = false, idioma, isOffline, puedeGestionarAdmins = false, setTabActiva, tabActiva,
  tecnicosData, traducirDepto, traducirEspecialidad,
}) {
  const fase = useEsqueleto(cargando); // esqueleto de carga (RD-066): sin él, mientras llegan los datos se vería «aún no hay técnicos»
  const [detalle, setDetalle] = useState(null);
  const abrirDetalle = (tipo, dato) => setDetalle({ tipo, dato });
  const editarDesdeDetalle = ({ tipo, dato }) => { setDetalle(null); abrirModal(tipo, dato); };
  const eliminarDesdeDetalle = ({ tipo, dato }) => {
    setDetalle(null);
    if (tipo === 'especialidad') handleEliminarEspecialidad(dato.id);
    else handleEliminarPersonal(dato.id);
  };

  return (
    <>
        <EncabezadoSeccion titulo={idioma === 'es' ? 'Gestión de equipo y especialidades' : 'Team and specialties management'} descripcion={idioma === 'es' ? 'Administra los accesos, roles y el motor de auto-asignación de tu empresa.' : "Manage accesses, roles, and your company's auto-assignment engine."}>
          <PestanasSeccion
            ariaLabel={idioma === 'es' ? 'Equipo y especialidades' : 'Team and specialties'}
            activa={tabActiva}
            onCambiar={setTabActiva}
            pestanas={[
              { clave: 'tecnicos', etiqueta: idioma === 'es' ? 'Técnicos' : 'Technicians', icono: Wrench },
              { clave: 'matriz', etiqueta: idioma === 'es' ? 'Matriz de especialidades' : 'Specialties matrix', icono: Layers },
              { clave: 'empleados', etiqueta: idioma === 'es' ? 'Empleados base' : 'Base employees', icono: User },
              { clave: 'administradores', etiqueta: idioma === 'es' ? 'Administradores' : 'Administrators', icono: ShieldCheck },
            ]}
          />
        </EncabezadoSeccion>

        <ConEsqueleto fase={fase} idioma={idioma} esqueleto={<EsqueletoTabla filas={5} />}>
          {tabActiva === 'tecnicos' && (
            <div className="space-y-6 fx-cambio">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 w-full">
                <div className="flex-1 min-w-0 pr-4">
                  <h3 className="text-lg font-bold text-slate-900 tracking-tight">{idioma === 'es' ? 'Equipo de técnicos operativos' : 'Operational technician team'}</h3>
                  <p className="text-sm font-medium text-slate-600 mt-1">
                    {idioma === 'es'
                      ? 'Gestiona el personal técnico certificado. El motor de auto-asignación rutea cada ticket según la especialidad registrada aquí.'
                      : 'Manage certified technical personnel. The auto-assignment engine routes each ticket based on the specialty registered here.'}
                  </p>
                </div>

                {/* El botón superior SOLO aparece si hay datos */}
                {tecnicosData.length > 0 && (
                  <button onClick={() => abrirModal('tecnico')} disabled={isOffline} className="group relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-6 py-2.5 text-sm font-semibold text-white transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none disabled:grayscale overflow-hidden shrink-0">
                    {!isOffline && <div className="absolute inset-0 translate-x-[-100%] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-[100%] group-active:translate-x-[100%]" />}
                    <span className="relative z-10 flex items-center gap-2"><PlusCircle className="h-4.5 w-4.5" /> {idioma === 'es' ? 'Añadir técnico' : 'Add technician'}</span>
                  </button>
                )}
              </div>

              {tecnicosData.length === 0 ? (
                /* === EMPTY STATE CORPORATIVO (SIN SCROLL, BORDES DASHED) === */
                <div className="flex flex-col items-center justify-center py-14 px-6 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">

                  {/* Ícono Tematizado: Versión Grayscale Flat */}
                  <div className="mb-6 relative">
                    {/* Contenedor Principal: Sin sombra, bordes limpios */}
                    <div className="h-16 w-16 bg-slate-100 rounded-xl flex items-center justify-center border border-slate-200 transition-colors">
                      <Users className="h-7 w-7 text-slate-500" />
                    </div>

                    {/* Indicador de Acción (Llave): Inclinación por defecto */}
                    <div className="absolute -bottom-1.5 -right-1.5 flex items-center justify-center">
                      <Wrench className="h-5 w-5 text-slate-400 drop-shadow-[0_2px_4px_rgba(0,0,0,0.1)]" strokeWidth={2.5} />
                    </div>
                  </div>

                  {/* Textos Profesionales y Amigables Unificados */}
                  <h3 className="text-lg font-bold text-slate-900 mb-2 tracking-tight">
                    {idioma === 'es' ? 'Tu equipo de técnicos está vacío' : 'Your technician team is empty'}
                  </h3>
                  <p className="text-sm text-slate-500 max-w-md mx-auto mb-8 leading-relaxed">
                    {idioma === 'es' 
                      ? 'Registra al personal encargado del mantenimiento. Al integrarlos, Fixent les asignará automáticamente los tickets según su especialidad.' 
                      : 'Register your maintenance personnel. Once integrated, Fixent will auto-assign tickets to them based on their operational specialty.'}
                  </p>

                  {/* Botón Principal (Proporciones ajustadas) */}
                  <button 
                    onClick={() => abrirModal('tecnico')} 
                    disabled={isOffline} 
                    className="group relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-7 py-3 text-sm font-bold text-white transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none disabled:grayscale overflow-hidden shadow-sm hover:shadow-md hover:shadow-cyan-500/20"
                  >
                    <div className="absolute inset-0 translate-x-[-100%] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-[100%]" />
                    <span className="relative z-10 flex items-center gap-2">
                      <PlusCircle className="h-4.5 w-4.5" /> 
                      {idioma === 'es' ? 'Registrar primer técnico' : 'Register first technician'}
                    </span>
                  </button>
                </div>
              ) : (
                /* === TABLA DE DATOS === */
                <TablaPersonal tipo="tecnico" filas={tecnicosData} idioma={idioma} isOffline={isOffline} onDetalle={abrirDetalle} onEditar={abrirModal} onEliminar={handleEliminarPersonal} traducirEspecialidad={traducirEspecialidad} traducirDepto={traducirDepto} />
              )}
            </div>
          )}

          {tabActiva === 'matriz' && (
            <div className="space-y-6 fx-cambio">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 w-full">
                <div className="flex-1 min-w-0 pr-4">
                  <h3 className="text-lg font-bold text-slate-900 tracking-tight fx-texto">{idioma === 'es' ? 'Matriz operativa de especialidades' : 'Operational specialties matrix'}</h3>
                  <p className="text-sm font-medium text-slate-600 mt-1 fx-texto">
                    {idioma === 'es' 
                      ? 'Define tus áreas operativas, tiempos de resolución (SLA) y reglas de auto-asignación.' 
                      : 'Define your operational areas, resolution times (SLA), and auto-assignment rules.'}
                  </p>
                </div>
                {especialidadesBD.length > 0 && (
                  <button onClick={() => abrirModal('especialidad')} disabled={isOffline} className="group relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-cyan-500/10 transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none disabled:grayscale overflow-hidden shrink-0">
                    {!isOffline && <div className="absolute inset-0 translate-x-[-100%] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-[100%] group-active:translate-x-[100%]" />}
                    <span className="relative z-10 flex items-center gap-2"><PlusCircle className="h-4.5 w-4.5" /> {idioma === 'es' ? 'Crear especialidad' : 'Create specialty'}</span>
                  </button>
                )}
              </div>

              {especialidadesBD.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 px-6 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                  <div className="mb-6 h-16 w-16 bg-slate-100 rounded-xl flex items-center justify-center border border-slate-200">
                    <Layers className="h-7 w-7 text-slate-500" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mb-2 tracking-tight">
                    {idioma === 'es' ? 'La matriz de especialidades está vacía' : 'The specialties matrix is empty'}
                  </h3>
                  <p className="text-sm text-slate-500 max-w-md mx-auto mb-8 leading-relaxed">
                    {idioma === 'es' 
                      ? 'Define las áreas operativas de tu empresa. El motor de auto-asignación necesita esta matriz para rutear cada ticket al técnico correcto.' 
                      : "Define your company's operational areas. The auto-assignment engine needs this matrix to route each ticket to the right technician."}
                  </p>
                  <button 
                    onClick={() => abrirModal('especialidad')} 
                    disabled={isOffline} 
                    className="group relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-7 py-3 text-sm font-bold text-white transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none disabled:grayscale overflow-hidden shadow-sm hover:shadow-md hover:shadow-cyan-500/20"
                  >
                    <div className="absolute inset-0 translate-x-[-100%] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-[100%]" />
                    <span className="relative z-10 flex items-center gap-2">
                      <PlusCircle className="h-4.5 w-4.5" /> 
                      {idioma === 'es' ? 'Crear primera especialidad' : 'Create first specialty'}
                    </span>
                  </button>
                </div>
              ) : (
              <TablaEspecialidades especialidades={especialidadesBD} tecnicos={tecnicosData} idioma={idioma} isOffline={isOffline} onDetalle={abrirDetalle} onEditar={abrirModal} onEliminar={handleEliminarEspecialidad} traducirEspecialidad={traducirEspecialidad} />
              )}
            </div>
          )}

          {tabActiva === 'empleados' && (
            <div className="space-y-6 fx-cambio">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 w-full">
                <div className="flex-1 min-w-0 pr-4">
                  <h3 className="text-lg font-bold text-slate-900 tracking-tight">{idioma === 'es' ? 'Equipo de empleados base' : 'Base employee team'}</h3>
                  <p className="text-sm font-medium text-slate-600 mt-1">
                    {idioma === 'es'
                      ? 'Registra al personal de planta que creará tickets con el formulario de Nuevo ticket.'
                      : 'Register site personnel who will create tickets with the New ticket form.'}
                  </p>
                </div>
                {empleadosData.length > 0 && (
                  <button onClick={() => abrirModal('empleado')} disabled={isOffline} className="group relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-6 py-2.5 text-sm font-semibold text-white transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none disabled:grayscale overflow-hidden shrink-0">
                    {!isOffline && <div className="absolute inset-0 translate-x-[-100%] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-[100%] group-active:translate-x-[100%]" />}
                    <span className="relative z-10 flex items-center gap-2"><PlusCircle className="h-4.5 w-4.5" /> {idioma === 'es' ? 'Añadir empleado' : 'Add employee'}</span>
                  </button>
                )}
              </div>

              {empleadosData.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 px-4 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                  <div className="h-16 w-16 rounded-full bg-slate-100 flex items-center justify-center mb-4 shadow-inner"><User className="h-8 w-8 text-slate-400" /></div>
                  <h3 className="text-lg font-bold text-slate-900 mb-2">{idioma === 'es' ? 'Aún no hay empleados registrados' : 'No employees registered yet'}</h3>
                  <p className="text-sm text-slate-500 max-w-md mb-8">{idioma === 'es' ? 'Registra al personal de planta que creará tickets con el formulario de Nuevo ticket.' : 'Register site personnel who will create tickets with the New ticket form.'}</p>
                  <GloboInfo texto={isOffline ? (idioma === 'es' ? 'Modo Lectura: acción deshabilitada sin conexión' : 'Read-only Mode: action disabled while offline') : undefined}>{(propiedades) => (<button {...propiedades} onClick={() => abrirModal('empleado')} disabled={isOffline}  className="group relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-7 py-3 text-sm font-bold text-white transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] shadow-md shadow-cyan-500/10 disabled:opacity-60 disabled:pointer-events-none disabled:grayscale disabled:shadow-none">
                    {isOffline ? <WifiOff className="h-4.5 w-4.5" /> : <PlusCircle className="h-4.5 w-4.5" />} {idioma === 'es' ? 'Registrar primer empleado' : 'Register first employee'}
                  </button>)}</GloboInfo>
                </div>
              ) : (
                <TablaPersonal tipo="empleado" filas={empleadosData} idioma={idioma} isOffline={isOffline} onDetalle={abrirDetalle} onEditar={abrirModal} onEliminar={handleEliminarPersonal} traducirEspecialidad={traducirEspecialidad} traducirDepto={traducirDepto} />
              )}
            </div>
          )}

          {tabActiva === 'administradores' && (
            <div className="space-y-6 fx-cambio">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 w-full">
                <div className="flex-1 min-w-0 pr-4">
                  <h3 className="text-lg font-bold text-slate-900 tracking-tight">{idioma === 'es' ? 'Administradores de la empresa' : 'Company administrators'}</h3>
                  <p className="text-sm font-medium text-slate-600 mt-1">
                    {puedeGestionarAdmins
                      ? (idioma === 'es'
                        ? 'Eres el Administrador principal: nombras y retiras administradores y configuras la empresa. Un administrador gestiona la operación diaria (tickets, equipo y etiquetas QR).'
                        : 'You are the Principal administrator: you appoint and remove administrators and configure the company. An administrator runs daily operations (tickets, team and QR labels).')
                      : (idioma === 'es'
                        ? 'Solo el Administrador principal puede nombrar, editar o retirar administradores y configurar la empresa.'
                        : 'Only the Principal administrator can appoint, edit or remove administrators and configure the company.')}
                  </p>
                </div>
                {puedeGestionarAdmins && administradoresData.length > 0 && (
                  <button onClick={() => abrirModal('administrador')} disabled={isOffline} className="group relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-6 py-2.5 text-sm font-semibold text-white transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none disabled:grayscale overflow-hidden shrink-0">
                    {!isOffline && <div className="absolute inset-0 translate-x-[-100%] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-[100%] group-active:translate-x-[100%]" />}
                    <span className="relative z-10 flex items-center gap-2"><PlusCircle className="h-4.5 w-4.5" /> {idioma === 'es' ? 'Añadir administrador' : 'Add administrator'}</span>
                  </button>
                )}
              </div>

              {administradoresData.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 px-4 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                  <div className="h-16 w-16 rounded-full bg-slate-100 flex items-center justify-center mb-4 shadow-inner"><ShieldCheck className="h-8 w-8 text-slate-400" /></div>
                  <h3 className="text-lg font-bold text-slate-900 mb-2">{idioma === 'es' ? 'Aún no hay administradores registrados' : 'No administrators registered yet'}</h3>
                  <p className={`text-sm text-slate-500 max-w-md ${puedeGestionarAdmins ? 'mb-8' : ''}`}>{puedeGestionarAdmins
                    ? (idioma === 'es' ? 'Nombra administradores para que te ayuden con la operación diaria. Reciben una invitación por correo para crear su contraseña.' : 'Appoint administrators to help with daily operations. They receive an email invitation to create their password.')
                    : (idioma === 'es' ? 'El Administrador principal aún no ha nombrado administradores adicionales.' : 'The Principal administrator has not appointed additional administrators yet.')}</p>
                  {puedeGestionarAdmins && (
                  <GloboInfo texto={isOffline ? (idioma === 'es' ? 'Modo Lectura: acción deshabilitada sin conexión' : 'Read-only Mode: action disabled while offline') : undefined}>{(propiedades) => (<button {...propiedades} onClick={() => abrirModal('administrador')} disabled={isOffline}  className="group relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-7 py-3 text-sm font-bold text-white transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] shadow-md shadow-cyan-500/10 disabled:opacity-60 disabled:pointer-events-none disabled:grayscale disabled:shadow-none">
                    {isOffline ? <WifiOff className="h-4.5 w-4.5" /> : <PlusCircle className="h-4.5 w-4.5" />} {idioma === 'es' ? 'Registrar nuevo administrador' : 'Register new administrator'}
                  </button>)}</GloboInfo>
                  )}
                </div>
              ) : (
                <TablaPersonal tipo="administrador" filas={administradoresData} soloLectura={!puedeGestionarAdmins} idioma={idioma} isOffline={isOffline} onDetalle={abrirDetalle} onEditar={abrirModal} onEliminar={handleEliminarPersonal} traducirEspecialidad={traducirEspecialidad} traducirDepto={traducirDepto} />
              )}
            </div>
          )}
        </ConEsqueleto>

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
    </>
  );
}
