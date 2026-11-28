import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, Check, ChevronDown, ChevronUp, Clock, Globe, LogOut, Mail, MailOpen, Menu, Search, Sparkles, UserRound, XCircle } from 'lucide-react';
import { cerrarSesionSegura } from '../../firebase';
import { SECCIONES } from './secciones';
import { etiquetaDeRol, formatearDuracion, formatearHora } from '../../utils/duracionTurno';
import { esRolGerencial, tieneJornada } from '../../utils/permisosRol';
import { useAhora } from '../../hooks/useAhora';
import MarcaFixent from '../MarcaFixent';

import GloboInfo from './GloboInfo';
import BotonIcono from './BotonIcono';
// Estilos compartidos por los dos menús desplegables del encabezado (notificaciones y perfil): mismo
// contenedor sólido, misma sombra, mismo borde y la MISMA regla de posición (RD-036): anclados al borde
// inferior del encabezado, con el mismo hueco y alineados al mismo borde derecho.
const POSICION_DESPLEGABLE = 'absolute right-6 top-full z-50 mt-2 origin-top-right lg:right-10';
const CONTENEDOR_DESPLEGABLE = 'overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_20px_60px_-15px_rgba(0,0,0,0.1)] ring-1 ring-slate-900/5';
const ENFOQUE = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-500';

/** Fila de opción del menú de perfil: icono, título con detalle opcional y un control a la derecha. */
function FilaOpcion({ icono: Icono, titulo, detalle, children }) {
  return (
    <div className="flex items-center gap-3 rounded-xl px-3 py-2.5">
      <div className="rounded-lg bg-slate-100 p-2 text-slate-500"><Icono className="h-4 w-4" aria-hidden="true" /></div>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-slate-700">{titulo}</span>
        {detalle && <span className="block text-[11px] font-medium leading-snug text-slate-500">{detalle}</span>}
      </span>
      {children}
    </div>
  );
}

// Encabezado del Panel: miga de pan, buscador global, centro de notificaciones,
// control de turno y menú de perfil. Es presentacional: el estado y las acciones
// los entrega el Panel.
export default function EncabezadoPanel({
  abrirHistorialCompleto, animaciones, cambiarAnimaciones, busqueda, clickEnNotificacion, dropdownRef, estadoTurno,
  getEstiloNotificacion, idioma, inicialesOperador, irAMiPerfil, lanzarToast, marcarTodasComoLeidas,
  nombreEmpresa, seccionInicio, alIrAInicio, nombreOperador, notificaciones, notificacionesNoLeidas, obtenerTexto,
  obtenerTiempoRelativo, posponerNotificacion, profileRef, seccionActiva, setBusqueda,
  setCategoriasSeleccionadas, setFiltroEstado, setIdioma, setShowNotificaciones, setShowProfileMenu, setSidebarOpen,
  showNotificaciones, showProfileMenu, solicitarCambioTurno, toggleExpandir, toggleLeido, clickEnGrupo, alVerGrupo,
  usuario, turnoDesde, isOffline, rol, movimientoReducido = false,
}) {
  const conJornada = tieneJornada(rol);
  // Reloj de un minuto para «Hace 5 min» de las notificaciones: sin él el texto se quedaría congelado.
  const ahoraNotificaciones = useAhora();
  // Grupos de avisos desplegados en la campana (solo de esta sesión, no se guarda).
  const [gruposAbiertos, setGruposAbiertos] = useState(() => new Set());
  // Reloj real (cada 30 s) solo mientras hay un turno en curso: alimenta el tiempo transcurrido.
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (!turnoDesde || !conJornada) return undefined;
    const intervalo = setInterval(() => setAhora(Date.now()), 30000);
    return () => clearInterval(intervalo);
  }, [turnoDesde, conJornada]);
  const transcurrido = turnoDesde && conJornada ? formatearDuracion(Math.max(0, ahora - turnoDesde), idioma) : null;
  const etiquetaRol = etiquetaDeRol(rol, idioma);
  const textoCampana = idioma === 'es'
    ? `Notificaciones${notificacionesNoLeidas > 0 ? ` · ${notificacionesNoLeidas} sin leer` : ''}`
    : `Notifications${notificacionesNoLeidas > 0 ? ` · ${notificacionesNoLeidas} unread` : ''}`;

  return (
    <>
    <header className="flex items-center justify-between h-20 px-6 lg:px-10 border-b border-slate-200 bg-white/80 backdrop-blur-md z-40 relative shrink-0">
      <div className="flex items-center gap-4">
        <BotonIcono etiqueta={idioma === 'es' ? 'Abrir menú' : 'Open menu'} alineacion="izquierda" onClick={() => setSidebarOpen(true)} className="lg:hidden text-slate-500 hover:text-cyan-600 transition-colors"><Menu className="h-6 w-6" aria-hidden="true" /></BotonIcono>
        <MarcaFixent tono="claro" tamano="compacto" className="sm:hidden !gap-2" />
        <div className="hidden sm:flex items-center text-sm font-medium text-slate-500">
          {/* El nombre de la empresa lleva a la pantalla de inicio del rol; ya en ella, es solo texto. */}
          {seccionActiva === seccionInicio ? (
            <span className="max-w-[14rem] fx-texto text-slate-500 cursor-default">{nombreEmpresa || (idioma === 'es' ? 'Administración' : 'Administration')}</span>
          ) : (
            <button
              type="button"
              onClick={alIrAInicio}
             
              className={`max-w-[14rem] fx-texto rounded-md text-slate-500 transition-colors hover:text-cyan-700 focus-visible:text-cyan-700 ${ENFOQUE}`}
            >
              {nombreEmpresa || (idioma === 'es' ? 'Administración' : 'Administration')}
            </button>
          )}
          <span className="mx-2 text-slate-300">/</span>
          <span className="text-slate-900 font-semibold">{SECCIONES[seccionActiva][idioma] ?? SECCIONES[seccionActiva].es}</span>
        </div>
      </div>
      <div className="flex items-center gap-4 sm:gap-6">

        {/* Buscador Global Interactivo (solo roles gerenciales: busca en el equipo y las especialidades) */}
        {esRolGerencial(rol) && (
          <div className="hidden md:flex relative group">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-cyan-600 transition-colors" />
            <input type="text" placeholder={idioma === 'es' ? 'Buscar técnico, administrador, ID...' : 'Search technician, administrator, ID...'} value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className={`w-64 lg:w-80 rounded-full border border-slate-200 bg-slate-50 py-2.5 pl-10 ${busqueda ? 'pr-10' : 'pr-4'} text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500/50`} />
            {busqueda && <BotonIcono etiqueta={idioma === 'es' ? 'Limpiar búsqueda' : 'Clear search'} claseRaiz="absolute right-3.5 top-1/2 -translate-y-1/2" onClick={() => { setBusqueda(''); setCategoriasSeleccionadas([]); setFiltroEstado('todos'); }} className="text-slate-400 hover:text-red-500 transition-colors"><XCircle className="h-4 w-4" aria-hidden="true" /></BotonIcono>}
          </div>
        )}

        {/* === SISTEMA DE NOTIFICACIONES (HUB) ANIMADO RÁPIDO === */}
        <div ref={dropdownRef}>
          <BotonIcono
            etiqueta={showNotificaciones ? '' : textoCampana}
            alineacion="derecha"
            onClick={() => { setShowProfileMenu(false); setShowNotificaciones(!showNotificaciones); }}
            aria-haspopup="true"
            aria-expanded={showNotificaciones}
            aria-label={textoCampana}
            className={`relative p-2 rounded-full transition-colors ${ENFOQUE} ${showNotificaciones ? 'bg-cyan-100 text-cyan-700' : 'text-slate-400 hover:text-cyan-600 hover:bg-cyan-50'}`}
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {notificacionesNoLeidas > 0 && (
              <span className="absolute top-1.5 right-1.5 flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500 border-2 border-white"></span>
              </span>
            )}
          </BotonIcono>

          <AnimatePresence>
            {showNotificaciones && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: -10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: -10 }}
                transition={{ duration: 0.15, ease: "easeOut" }}
                className={`${POSICION_DESPLEGABLE} ${CONTENEDOR_DESPLEGABLE} w-80 sm:w-[420px]`}
              >
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/80">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 tracking-tight">{idioma === 'es' ? 'Centro de operaciones' : 'Operations center'}</h3>
                    {notificacionesNoLeidas > 0 && <span className="bg-cyan-100 text-cyan-700 text-[10px] font-bold px-2 py-0.5 rounded-full">{notificacionesNoLeidas} {idioma === 'es' ? 'nuevas' : 'new'}</span>}
                  </div>
                  {notificacionesNoLeidas > 0 && (
                    <button onClick={marcarTodasComoLeidas} className="text-xs font-bold text-cyan-600 hover:text-cyan-700 flex items-center gap-1.5 transition-colors"><Check className="h-3.5 w-3.5" /> {idioma === 'es' ? 'Marcar leídas' : 'Mark all read'}</button>
                  )}
                </div>
                <div className="max-h-[400px] overflow-y-auto custom-scrollbar">
                  {notificaciones.length === 0 ? (
                    <div className="py-10 text-center px-4">
                      <div className="h-12 w-12 rounded-full bg-slate-50 flex items-center justify-center mx-auto mb-3 border border-slate-100"><Bell className="h-6 w-6 text-slate-300" /></div>
                      <p className="text-sm font-medium text-slate-500">{idioma === 'es' ? 'Sistemas sincronizados y al día.' : 'Systems synchronized and up to date.'}</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {notificaciones.map((notif) => {
                        const Estilo = getEstiloNotificacion(notif.tipo);
                        const Icono = Estilo.icon;
                        const textoTitulo = obtenerTexto(notif.titulo, idioma);
                        const textoMensaje = obtenerTexto(notif.mensaje, idioma);
                        const textoTiempo = obtenerTiempoRelativo(notif.timestamp, idioma, ahoraNotificaciones);
                        const textoSeguro = String(textoMensaje || '');
                        const esLargo = textoSeguro.length > 80;

                        // Varios avisos del mismo tipo vienen juntos (RD-067): uno solo que dice cuántos son; al tocarlo se ven cuáles.
                        if (notif.grupo) {
                          const abierto = gruposAbiertos.has(notif.clave);
                          const sinLeer = !notif.leido && !notif.snoozed;
                          return (
                            <div key={notif.id} className={`relative ${sinLeer ? 'bg-cyan-50/10' : ''}`}>
                              {sinLeer && <span className="absolute left-0 top-0 bottom-0 w-1 bg-cyan-500"></span>}
                              <button
                                type="button"
                                aria-expanded={abierto}
                                onClick={() => {
                                  setGruposAbiertos((previo) => { const nuevo = new Set(previo); if (nuevo.has(notif.clave)) nuevo.delete(notif.clave); else nuevo.add(notif.clave); return nuevo; });
                                  clickEnGrupo(notif.miembros);
                                }}
                                className={`flex w-full gap-4 p-5 text-left transition-colors hover:bg-slate-50 ${ENFOQUE}`}
                              >
                                <div className={`shrink-0 mt-0.5 ${sinLeer ? Estilo.color : 'text-slate-400'}`}>
                                  <div className={`h-8 w-8 rounded-full ${sinLeer ? Estilo.bg : 'bg-slate-100'} flex items-center justify-center`}><Icono className="h-4 w-4" aria-hidden="true" /></div>
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className={`text-sm ${sinLeer ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'}`}>{textoTitulo}</p>
                                  <p className="mt-1 text-xs font-medium leading-relaxed text-slate-500">{textoSeguro}</p>
                                  <span className="mt-3 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400"><Clock className="h-3 w-3" aria-hidden="true" /> {textoTiempo}</span>
                                </div>
                                <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
                              </button>
                              {abierto && (
                                <ul className="fx-cambio space-y-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3">
                                  {notif.miembros.map((m) => (
                                    <li key={m.id} className="flex items-baseline justify-between gap-3 text-xs">
                                      <span className="fx-texto font-medium text-slate-600">{obtenerTexto(m.mensaje, idioma)}</span>
                                      <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-400">{obtenerTiempoRelativo(m.timestamp, idioma, ahoraNotificaciones)}</span>
                                    </li>
                                  ))}
                                  {notif.destino && (
                                    <li>
                                      <button type="button" onClick={() => alVerGrupo(notif.destino)} className="text-xs font-bold text-cyan-700 transition-colors hover:text-cyan-900">
                                        {idioma === 'es' ? 'Ver en la Bandeja' : 'View in the Inbox'}
                                      </button>
                                    </li>
                                  )}
                                </ul>
                              )}
                            </div>
                          );
                        }

                        return (
                          <div key={notif.id} onClick={() => clickEnNotificacion(notif.id, textoSeguro, notif.expandido)} className={`p-5 transition-colors relative cursor-pointer group ${notif.snoozed ? 'opacity-50 grayscale bg-slate-50' : (!notif.leido ? 'bg-cyan-50/10' : 'hover:bg-slate-50')}`}>
                            {!notif.leido && !notif.snoozed && <span className="absolute left-0 top-0 bottom-0 w-1 bg-cyan-500"></span>}
                            <div className="flex gap-4">
                              <div className={`shrink-0 mt-0.5 ${!notif.leido && !notif.snoozed ? Estilo.color : 'text-slate-400'}`}>
                                <div className={`h-8 w-8 rounded-full ${!notif.leido && !notif.snoozed ? Estilo.bg : 'bg-slate-100'} flex items-center justify-center`}><Icono className="h-4 w-4" /></div>
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-2 mb-1">
                                  <p className={`text-sm ${!notif.leido && !notif.snoozed ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'}`}>{textoTitulo}</p>
                                  {notif.snoozed && <span className="shrink-0 text-[9px] font-bold uppercase tracking-wider bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded">{idioma === 'es' ? 'Pospuesto' : 'Snoozed'}</span>}
                                </div>
                                <motion.div layout>
                                  <p className={`text-xs font-medium leading-relaxed ${!notif.leido && !notif.snoozed ? 'text-slate-600' : 'text-slate-500'} ${!notif.expandido && esLargo ? 'line-clamp-2' : ''}`}>{textoSeguro}</p>
                                  {esLargo && (
                                    <button onClick={(e) => toggleExpandir(notif.id, e, notif.expandido)} className="mt-1.5 text-xs font-bold text-cyan-600 hover:text-cyan-700 flex items-center gap-1 transition-colors">
                                      {notif.expandido ? <><ChevronUp className="h-3 w-3"/> {idioma === 'es' ? 'Ver menos' : 'See less'}</> : <><ChevronDown className="h-3 w-3"/> {idioma === 'es' ? 'Ver más' : 'See more'}</>}
                                    </button>
                                  )}
                                </motion.div>
                                <div className="flex items-center justify-between mt-3">
                                  <span className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider"><Clock className="h-3 w-3" /> {textoTiempo}</span>
                                  <div className="flex items-center gap-3 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100">
                                    {!notif.snoozed && (<GloboInfo comoEtiqueta texto={idioma === 'es' ? 'Recordar más tarde' : 'Remind me later'}>{(propiedades) => (<button {...propiedades} onClick={(e) => posponerNotificacion(notif.id, e)} className="text-slate-400 hover:text-orange-500 transition-colors flex items-center gap-1 text-xs font-bold" ><Clock className="h-3.5 w-3.5" /></button>)}</GloboInfo>)}
                                    <GloboInfo comoEtiqueta texto={notif.leido ? (idioma === 'es' ? 'Marcar como no leída' : 'Mark as unread') : (idioma === 'es' ? 'Marcar como leída' : 'Mark as read')}>{(propiedades) => (<button {...propiedades} onClick={(e) => toggleLeido(notif.id, e, notif.leido)} className={`transition-colors flex items-center gap-1 text-xs font-bold ${notif.leido ? 'text-slate-400 hover:text-cyan-600' : 'text-cyan-600 hover:text-cyan-700'}`} >{notif.leido ? <Mail className="h-3.5 w-3.5" /> : <MailOpen className="h-3.5 w-3.5" />}</button>)}</GloboInfo>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="p-3 border-t border-slate-100 bg-white text-center shadow-[0_-10px_20px_-10px_rgba(0,0,0,0.05)] relative z-10">
                  <button onClick={abrirHistorialCompleto} className="text-xs font-bold text-slate-600 hover:text-cyan-700 transition-colors w-full py-2.5 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-200">{idioma === 'es' ? 'Ver todas las notificaciones' : 'View all notifications'}</button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="flex items-center border-l border-slate-200 pl-4" ref={profileRef}>
          {/* Botón del perfil: sin recuadro. Solo las iniciales, el nombre y la flecha se activan (azul) al pasar el cursor y mientras el menú está abierto; en reposo vuelven al gris. */}
          <BotonIcono
            etiqueta={showProfileMenu ? '' : (idioma === 'es' ? 'Perfil, idioma, animaciones y cierre de sesión' : 'Profile, language, animations and sign out')}
            alineacion="derecha"
            onClick={() => { setShowNotificaciones(false); setShowProfileMenu(!showProfileMenu); }}
            aria-haspopup="true"
            aria-expanded={showProfileMenu}
            aria-label={idioma === 'es' ? 'Menú de perfil' : 'Profile menu'}
            className={`group flex items-center gap-3 rounded-full p-1.5 pr-3 ${ENFOQUE}`}
          >
            <div className="relative">
              <div className={`flex h-9 w-9 items-center justify-center rounded-full border text-sm font-bold transition-colors ${showProfileMenu ? 'border-cyan-200 bg-cyan-100 text-cyan-700' : 'border-slate-200 bg-slate-100 text-slate-500 group-hover:border-cyan-200 group-hover:bg-cyan-100 group-hover:text-cyan-700'}`}>{inicialesOperador}</div>
              {conJornada && <span className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white shadow-sm transition-colors ${estadoTurno === 'activo' ? 'bg-emerald-500' : estadoTurno === 'pausado' ? 'bg-amber-500' : 'bg-slate-400'}`}></span>}
            </div>
            <div className="hidden text-left sm:block">
              <p className={`text-sm font-bold leading-none tracking-tight transition-colors ${showProfileMenu ? 'text-cyan-700' : 'text-slate-700 group-hover:text-cyan-700'}`}>{nombreOperador}</p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">{etiquetaRol}{conJornada && transcurrido && estadoTurno === 'activo' ? ` · ${transcurrido}` : ''}</p>
            </div>
            <ChevronDown className={`ml-0.5 h-4 w-4 transition-transform ${showProfileMenu ? 'rotate-180 text-cyan-600' : 'text-slate-400 group-hover:text-cyan-600'}`} aria-hidden="true" />
          </BotonIcono>

          <AnimatePresence>
            {showProfileMenu && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: -10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: -10 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                role="dialog"
                aria-label={idioma === 'es' ? 'Menú de perfil' : 'Profile menu'}
                className={`${POSICION_DESPLEGABLE} ${CONTENEDOR_DESPLEGABLE} w-[22rem] max-w-[calc(100vw-1.5rem)]`}
              >
                {/* Zona 1 · quién eres */}
                <div className="flex items-center gap-3 px-4 py-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-cyan-200 bg-cyan-100 text-sm font-bold text-cyan-700">{inicialesOperador}</div>
                  <div className="min-w-0">
                    <p className="fx-texto text-sm font-bold tracking-tight text-slate-900">{nombreOperador}</p>
                    <p className="fx-texto text-xs font-semibold text-slate-600">{etiquetaRol}{nombreEmpresa ? ` · ${nombreEmpresa}` : ''}</p>
                    <p className="fx-texto text-xs font-medium text-slate-500">{usuario?.email}</p>
                  </div>
                </div>

                {/* Zona 2 · opciones */}
                <div className="space-y-0.5 border-t border-slate-100 p-2">
                  <button
                    type="button"
                    onClick={() => { setShowProfileMenu(false); irAMiPerfil(); }}
                    className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-slate-50 ${ENFOQUE}`}
                  >
                    <div className="rounded-lg bg-slate-100 p-2 text-slate-500 transition-colors group-hover:bg-cyan-100 group-hover:text-cyan-700"><UserRound className="h-4 w-4" aria-hidden="true" /></div>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-700 transition-colors group-hover:text-cyan-700">{idioma === 'es' ? 'Mi perfil' : 'My profile'}</span>
                      <span className="block text-[11px] font-medium text-slate-500">{idioma === 'es' ? 'Datos personales y contraseña' : 'Personal details and password'}</span>
                    </span>
                  </button>

                  <FilaOpcion icono={Globe} titulo={idioma === 'es' ? 'Idioma' : 'Language'}>
                    <div role="group" aria-label={idioma === 'es' ? 'Idioma de la plataforma' : 'Platform language'} className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                      {[['es', 'ES'], ['en', 'EN']].map(([codigo, etiqueta]) => (
                        <button
                          key={codigo}
                          type="button"
                          onClick={() => setIdioma(codigo)}
                          aria-pressed={idioma === codigo}
                          className={`rounded-md px-3 py-1 text-xs font-bold transition-colors ${ENFOQUE} ${idioma === codigo ? 'bg-white text-cyan-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                          {etiqueta}
                        </button>
                      ))}
                    </div>
                  </FilaOpcion>

                  <FilaOpcion
                    icono={Sparkles}
                    titulo={idioma === 'es' ? 'Animaciones' : 'Animations'}
                    detalle={movimientoReducido ? (idioma === 'es' ? 'Tu dispositivo pide reducir el movimiento: por eso no se anima nada, aunque esté activo.' : 'Your device asks to reduce motion, so nothing animates even if this is on.') : undefined}
                  >
                    <button
                      type="button"
                      role="switch"
                      aria-checked={animaciones}
                      aria-label={idioma === 'es' ? 'Animaciones' : 'Animations'}
                      onClick={() => cambiarAnimaciones(!animaciones)}
                      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 ${animaciones ? 'bg-cyan-600' : 'bg-slate-300'}`}
                    >
                      <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${animaciones ? 'translate-x-5' : 'translate-x-0'}`} />
                    </button>
                  </FilaOpcion>

                  {/* Jornada: solo el técnico cumple turno de campo. */}
                  {conJornada && (
                    <div className="mt-1 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-sm font-bold leading-none text-slate-900">{idioma === 'es' ? 'Estado de jornada' : 'Shift status'}</span>
                        <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <span className={`h-1.5 w-1.5 rounded-full ${estadoTurno === 'activo' ? 'bg-emerald-500 animate-pulse' : estadoTurno === 'pausado' ? 'bg-amber-500' : 'bg-slate-400'}`}></span>
                          {estadoTurno === 'activo' ? (idioma === 'es' ? 'EN TURNO' : 'ON SHIFT') : estadoTurno === 'pausado' ? (idioma === 'es' ? 'EN PAUSA' : 'PAUSED') : (idioma === 'es' ? 'FUERA DE TURNO' : 'OFF SHIFT')}
                        </span>
                      </div>
                      <dl className="mb-3 space-y-1.5 text-xs">
                        <div className="flex justify-between gap-3"><dt className="font-medium text-slate-500">{idioma === 'es' ? 'Rol' : 'Role'}</dt><dd className="font-bold text-slate-800">{etiquetaRol}</dd></div>
                        {turnoDesde && (
                          <div className="flex justify-between gap-3">
                            <dt className="font-medium text-slate-500">{estadoTurno === 'pausado' ? (idioma === 'es' ? 'En pausa desde' : 'Paused since') : (idioma === 'es' ? 'Turno desde' : 'Shift since')}</dt>
                            <dd className="font-bold text-slate-800">{`${formatearHora(turnoDesde, idioma)} · ${transcurrido}`}</dd>
                          </div>
                        )}
                        <div className="flex justify-between gap-3">
                          <dt className="font-medium text-slate-500">{idioma === 'es' ? 'Conexión' : 'Connection'}</dt>
                          <dd className={`font-bold ${isOffline ? 'text-orange-600' : 'text-emerald-600'}`}>{isOffline ? (idioma === 'es' ? 'Sin conexión' : 'Offline') : (idioma === 'es' ? 'En línea' : 'Online')}</dd>
                        </div>
                      </dl>
                      <div className="flex w-full gap-2">
                        <button type="button" onClick={() => solicitarCambioTurno('activo')} className={`flex-1 rounded-lg border py-2 text-xs font-bold transition-colors ${ENFOQUE} ${estadoTurno === 'activo' ? 'border-emerald-200 bg-emerald-50 text-emerald-700 shadow-sm' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700'}`}>
                          {idioma === 'es' ? 'Activo' : 'Active'}
                        </button>
                        <button type="button" onClick={() => solicitarCambioTurno('pausado')} className={`flex-1 rounded-lg border py-2 text-xs font-bold transition-colors ${ENFOQUE} ${estadoTurno === 'pausado' ? 'border-amber-200 bg-amber-50 text-amber-700 shadow-sm' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700'}`}>
                          {idioma === 'es' ? 'Pausado' : 'Paused'}
                        </button>
                        <button type="button" onClick={() => solicitarCambioTurno('inactivo')} className={`flex-1 rounded-lg border py-2 text-xs font-bold transition-colors ${ENFOQUE} ${estadoTurno === 'inactivo' ? 'border-slate-300 bg-slate-100 text-slate-700 shadow-sm' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700'}`}>
                          {idioma === 'es' ? 'Finalizar' : 'End'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Zona 3 · salir (solo, con tono propio) */}
                <div className="border-t border-slate-100 p-2">
                  <GloboInfo texto={idioma === 'es' ? 'Cierra tu sesión en este dispositivo' : 'Signs you out on this device'} alineacion="izquierda" lado="arriba" className="w-full">
                  {(propiedades) => (
                  <button
                    type="button"
                    {...propiedades}
                    onClick={async () => {
                      setShowProfileMenu(false);
                      try {
                        await cerrarSesionSegura();
                      } catch (error) {
                        console.error('[Fixent][Sesión] Cierre de sesión fallido:', error);
                        lanzarToast({
                          tipo: 'alerta',
                          titulo: { es: 'No se pudo cerrar la sesión', en: 'Could not sign out' },
                          mensaje: { es: 'Revisa tu conexión e inténtalo de nuevo.', en: 'Check your connection and try again.' },
                          tiempo: { es: 'Justo ahora', en: 'Just now' },
                        }, 'info');
                      }
                    }}
                    className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold text-rose-700 transition-colors hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose-400"
                  >
                    <div className="rounded-lg bg-rose-50 p-2 text-rose-600 transition-colors group-hover:bg-rose-100"><LogOut className="h-4 w-4" aria-hidden="true" /></div>
                    {idioma === 'es' ? 'Cerrar sesión' : 'Sign out'}
                  </button>
                  )}
                  </GloboInfo>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

      </div>
    </header>
    </>
  );
}
