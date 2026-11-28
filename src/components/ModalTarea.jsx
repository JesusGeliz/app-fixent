import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Ban, Check, CheckCircle2, FileText, MapPin, Pause, Play, ShieldAlert, Truck, WifiOff, X } from 'lucide-react';
import { FilaDato } from './DatosDetalle';
import TiraPlegable from './TiraPlegable';
import CabeceraTicket from './CabeceraTicket';
import BloqueSla from './BloqueSla';
import BloquePuntualidad from './BloquePuntualidad';
import TarjetaSuspension from './TarjetaSuspension';
import FormularioCierre from './FormularioCierre';
import { SeguimientoCompleto, SeguimientoResumen } from './SeguimientoTicket';
import CambioSuave from './panel/CambioSuave';
import { CLASE_BOTON_PRIMARIO, CLASE_BOTON_SECUNDARIO } from './panel/estilosBoton';
import { codigoQR, codigoTicket, idCorto } from '../utils/idCorto';
import { formatearDuracion } from '../utils/duracionTurno';
import { idsDeEspecialidad, nombresDeEspecialidad } from '../utils/especialidadesTecnico';
import { aMilisegundos, formatearFecha } from '../utils/presentacionTicket';
import { motivoNoCerrable } from '../utils/cierreTarea';
import { esServicioEnCampo, estaEnCamino, puedeMarcarEnCamino } from '../utils/servicioCampo';
import { tiempoDeViaje } from '../utils/puntualidad';
import { duracionCorta } from '../utils/formatoDuracion';
import { seguimientoDeTicket } from '../utils/seguimientoTicket';
import {
  MAXIMO_DETALLE, MINIMO_DETALLE, MOTIVOS_POR_TIPO, TEXTOS_SUSPENSION,
  detalleValido, detieneElSla, exigeDetalle, limpiarDetalle, suspensionDe,
} from '../utils/suspension';
import { tiempoDetenidoMs, vencimientoPorHoras } from '../utils/metricasTickets';
import BotonIcono from './panel/BotonIcono';

const TEXTOS = {
  es: {
    detalle: 'Detalle de la tarea', cerrar: 'Cerrar ventana',
    estados: { Abierto: 'Abierto', 'En Progreso': 'En progreso', Cerrado: 'Cerrado', Cancelado: 'Cancelado' },
    impactos: { Bajo: 'Bajo', Medio: 'Medio', Alto: 'Alto', 'Crítico': 'Crítico' },
    activo: 'Activo', sede: 'Sede', pisoZona: 'Piso · zona', codigoQr: 'Etiqueta QR', sinEtiqueta: 'Sin etiqueta (ubicación indicada a mano)',
    enCampo: 'En campo', direccion: 'Dirección', programado: 'Programado', sinProgramar: 'Sin hora programada',
    enCamino: 'En camino', enCaminoDesde: 'En camino desde', tiempoViaje: 'Tiempo de viaje', marcarEnCamino: 'Marcar en camino', marcando: 'Marcando…',
    enCaminoAyuda: 'Avisa que saliste hacia el cliente. Al llegar, pulsa «Iniciar tarea».',
    sinRedEnCamino: 'Sin conexión. Necesitas conexión para marcar que vas en camino.',
    reportadoPor: 'Reportado por', anonimo: 'Anónimo (QR público)', descripcion: 'Descripción',
    justoAhora: 'Justo ahora', verUbicacion: 'Ver ubicación', verReporte: 'Ver detalles del ticket',
    accion: 'Tu acción',
    tomaAviso: 'Esta tarea está en la Bandeja abierta. Al iniciarla quedará asignada a ti.',
    sstTitulo: 'Descargo de responsabilidad SST',
    sstTextoEspecialidad: (falla, suya) => `Esta tarea es de la especialidad «${falla}» y la tuya es «${suya}».`,
    sstTextoSinCategoria: (suya) => `Esta tarea no tiene una especialidad definida, así que no se puede confirmar que sea de la tuya («${suya}»).`,
    sstTextoSinEspecialidad: 'Esta tarea no tiene una especialidad definida y tu registro no tiene especialidad asignada.',
    sstExplica: 'Para iniciarla debes asumir el riesgo de intervenir fuera de tu especialidad. Queda registrado con tu nombre y la hora del servidor.',
    sstCasilla: 'Asumo el riesgo de intervenir en esta tarea fuera de mi especialidad.',
    iniciar: 'Iniciar tarea', iniciando: 'Iniciando…', volver: 'Volver',
    sinRed: 'Sin conexión: iniciar una tarea requiere red.',
    enCurso: 'En progreso desde', firmada: 'Descargo SST firmado',
    noMia: 'Esta tarea la tiene otro técnico.',
    cerradaInfo: 'Esta tarea ya no está disponible para iniciar.',
    cerrarTarea: 'Cerrar tarea', reanudaParaCerrar: 'Para cerrar la tarea, primero reanúdala.',
    pausar: 'Pausar', bloquear: 'Reportar bloqueo', reanudar: 'Reanudar tarea', reanudando: 'Reanudando…',
    motivo: 'Motivo', detalleCampo: 'Detalle', detalleObligatorio: (n) => `Obligatorio: mínimo ${n} caracteres.`, detalleOpcional: 'Opcional.',
    placeholderPausa: 'Ej.: regreso en 30 minutos', placeholderBloqueo: 'Ej.: falta la válvula de 1/2 pulgada; el proveedor entrega mañana',
    confirmarPausa: 'Confirmar pausa', confirmarBloqueo: 'Confirmar bloqueo', confirmar: 'Confirmar', tituloPausa: 'Pausar tarea', tituloBloqueo: 'Reportar bloqueo', guardandoSuspension: 'Guardando…', cancelar: 'Cancelar',
    avisoPausa: 'Pausar detiene tu trabajo por un momento. Queda registrado con la hora del servidor.',
    avisoBloqueo: 'Un bloqueo avisa a los administradores de que no puedes avanzar por una causa externa.',
  },
  en: {
    detalle: 'Task details', cerrar: 'Close window',
    estados: { Abierto: 'Open', 'En Progreso': 'In progress', Cerrado: 'Closed', Cancelado: 'Cancelled' },
    impactos: { Bajo: 'Low', Medio: 'Medium', Alto: 'High', 'Crítico': 'Critical' },
    activo: 'Asset', sede: 'Site', pisoZona: 'Floor · zone', codigoQr: 'QR label', sinEtiqueta: 'No label (location entered by hand)',
    enCampo: 'In the field', direccion: 'Address', programado: 'Scheduled', sinProgramar: 'No scheduled time',
    enCamino: 'On the way', enCaminoDesde: 'On the way since', tiempoViaje: 'Travel time', marcarEnCamino: 'Mark as on the way', marcando: 'Marking…',
    enCaminoAyuda: 'Let them know you left for the client. When you arrive, press “Start task”.',
    sinRedEnCamino: "You're offline. You need a connection to mark that you're on the way.",
    reportadoPor: 'Reported by', anonimo: 'Anonymous (public QR)', descripcion: 'Description',
    justoAhora: 'Just now', verUbicacion: 'View location', verReporte: 'View ticket details',
    accion: 'Your action',
    tomaAviso: 'This task is in the Open inbox. Starting it will assign it to you.',
    sstTitulo: 'OHS liability waiver',
    sstTextoEspecialidad: (falla, suya) => `This task belongs to the “${falla}” specialty and yours is “${suya}”.`,
    sstTextoSinCategoria: (suya) => `This task has no defined specialty, so it cannot be confirmed to be within yours (“${suya}”).`,
    sstTextoSinEspecialidad: 'This task has no defined specialty and your record has no specialty assigned.',
    sstExplica: 'To start it you must accept the risk of working outside your specialty. It is recorded with your name and the server time.',
    sstCasilla: 'I accept the risk of working on this task outside my specialty.',
    iniciar: 'Start task', iniciando: 'Starting…', volver: 'Back',
    sinRed: 'Offline: starting a task requires a connection.',
    enCurso: 'In progress since', firmada: 'OHS waiver signed',
    noMia: 'This task belongs to another technician.',
    cerradaInfo: 'This task is no longer available to start.',
    cerrarTarea: 'Close task', reanudaParaCerrar: 'To close the task, resume it first.',
    pausar: 'Pause', bloquear: 'Report blocker', reanudar: 'Resume task', reanudando: 'Resuming…',
    motivo: 'Reason', detalleCampo: 'Details', detalleObligatorio: (n) => `Required: at least ${n} characters.`, detalleOpcional: 'Optional.',
    placeholderPausa: 'E.g.: back in 30 minutes', placeholderBloqueo: 'E.g.: the 1/2 inch valve is missing; the supplier delivers tomorrow',
    confirmarPausa: 'Confirm pause', confirmarBloqueo: 'Confirm blocker', confirmar: 'Confirm', tituloPausa: 'Pause task', tituloBloqueo: 'Report blocker', guardandoSuspension: 'Saving…', cancelar: 'Cancel',
    avisoPausa: 'Pausing stops your work for a moment. It is recorded with the server time.',
    avisoBloqueo: 'A blocker tells the administrators that you cannot move forward because of an external cause.',
  },
};

/**
 * Ventana de una tarea del técnico. Si la tarea es de otra especialidad (RN-302), el botón
 * «Iniciar tarea» permanece bloqueado (gris) hasta marcar la casilla del descargo SST.
 */
export default function ModalTarea({
  idioma, ticket, ubicacion, especialidad, tecnico, deSuEspecialidad, ahora, toleranciaMin = 15, isOffline, guardando, guardandoEnCamino = false, onIniciar, onEnCamino, onSuspender, onReanudar, onFinalizar, onCerrar,
}) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const [firmada, setFirmada] = useState(false);
  // Formulario de pausa o bloqueo: tipo elegido (o null), motivo y detalle.
  const [formulario, setFormulario] = useState({ tipo: null, motivo: '', detalle: '' });
  // Formulario de cierre (foto + causa) abierto o no.
  const [cerrando, setCerrando] = useState(false);
  const [verSeguimiento, setVerSeguimiento] = useState(false);
  const ts = TEXTOS_SUSPENSION[idioma] ?? TEXTOS_SUSPENSION.es;

  // Escape cierra la ventana (accesibilidad por teclado); en el seguimiento completo primero vuelve al detalle.
  useEffect(() => {
    const alTeclear = (evento) => {
      if (evento.key !== 'Escape') return;
      if (verSeguimiento) setVerSeguimiento(false);
      else onCerrar();
    };
    document.addEventListener('keydown', alTeclear);
    return () => document.removeEventListener('keydown', alTeclear);
  }, [onCerrar, verSeguimiento]);

  const esMia = ticket.ID_Tecnico === tecnico.id;
  const enBandeja = !ticket.ID_Tecnico;
  const puedeIniciar = ticket.Estado === 'Abierto' && (esMia || enBandeja);
  const requiereFirma = !deSuEspecialidad;
  const firmaOk = !requiereFirma || firmada;

  const creadoMs = aMilisegundos(ticket.Creado_En);
  const iniciadoMs = aMilisegundos(ticket.Iniciado_En);
  const enCurso = ticket.Estado === 'En Progreso';
  const puedeCerrar = esMia && motivoNoCerrable(ticket) === null;
  const suspension = enCurso ? suspensionDe(ticket) : null;
  const horasSla = Number(especialidad?.sla_base);
  const venceMs = vencimientoPorHoras(ticket, horasSla, ahora);
  // El técnico no lee la bitácora de auditoría: su seguimiento se arma con las marcas del propio ticket (mismos textos que la administración).
  const seguimiento = useMemo(() => seguimientoDeTicket({ ticket, auditoria: null }), [ticket]);

  const motivosDelTipo = formulario.tipo ? MOTIVOS_POR_TIPO[formulario.tipo] : [];
  const detalleLimpio = limpiarDetalle(formulario.detalle);
  const formularioListo = Boolean(formulario.tipo && formulario.motivo && detalleValido(formulario.tipo, formulario.motivo, formulario.detalle));
  const abrirFormulario = (tipo) => setFormulario({ tipo, motivo: '', detalle: '' });
  const cerrarFormulario = () => setFormulario({ tipo: null, motivo: '', detalle: '' });

  const textoSst = ticket.ID_Categoria_Falla
    ? t.sstTextoEspecialidad(ticket.Categoria_Nombre ?? '—', nombresDeEspecialidad(tecnico) || '—')
    : (idsDeEspecialidad(tecnico).length ? t.sstTextoSinCategoria(nombresDeEspecialidad(tecnico)) : t.sstTextoSinEspecialidad);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-in fade-in duration-200"
      onMouseDown={(evento) => { if (evento.target === evento.currentTarget) onCerrar(); }}
    >
      <div role="dialog" aria-modal="true" aria-label={t.detalle} className="flex max-h-[96vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl animate-in zoom-in-95 duration-150">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-slate-50/50 px-5 py-3.5">
          <h2 className="text-lg font-bold tracking-tight text-slate-900">{t.detalle}</h2>
          <BotonIcono etiqueta={t.cerrar} alineacion="derecha" onClick={onCerrar} className="text-slate-400 transition-colors hover:text-rose-500"><X className="h-5 w-5" aria-hidden="true" /></BotonIcono>
        </div>

        {/* Pasar del detalle al seguimiento completo, y volver, entra con el mismo desvanecimiento corto de toda la app. */}
        <CambioSuave clave={verSeguimiento ? 'seguimiento' : 'detalle'} className="flex min-h-0 flex-1 flex-col">
        {verSeguimiento ? (
          <SeguimientoCompleto key={ticket.id} eventos={seguimiento} idioma={idioma} limitado={false} alVolver={() => setVerSeguimiento(false)} />
        ) : (
        <div className="custom-scrollbar grid grid-cols-1 gap-x-8 gap-y-5 overflow-y-auto p-6 md:grid-cols-5">
          <div className="space-y-4 md:col-span-3">
            <CabeceraTicket
              idioma={idioma}
              codigo={codigoTicket(ticket)}
              titulo={ubicacion?.Equipo ?? ticket.Titulo_Autogenerado}
              estadoTexto={suspension ? ts.tipos[suspension.tipo] : (estaEnCamino(ticket) ? t.enCamino : (t.estados[ticket.Estado] ?? ticket.Estado))}
              impactoTexto={t.impactos[ticket.Impacto] ?? ticket.Impacto}
              especialidad={ticket.Categoria_Nombre}
              asignado={ticket.Tecnico_Nombre}
              tipoTexto={esServicioEnCampo(ticket) ? t.enCampo : null}
              extras={esServicioEnCampo(ticket) ? [
                { etiqueta: t.direccion, valor: ticket.Direccion, ancho: true },
                { etiqueta: t.programado, valor: formatearFecha(ticket.Programado_Para, idioma, t.sinProgramar) },
                ...(estaEnCamino(ticket) ? [{ etiqueta: t.enCaminoDesde, valor: formatearFecha(ticket.En_Camino_En, idioma, t.justoAhora) }] : []),
                ...(tiempoDeViaje(ticket) !== null ? [{ etiqueta: t.tiempoViaje, valor: duracionCorta(tiempoDeViaje(ticket)) }] : []),
              ] : []}
            />

            {(ticket.Estado === 'Abierto' || enCurso) && (esServicioEnCampo(ticket)
              ? <BloquePuntualidad idioma={idioma} ticket={ticket} toleranciaMin={toleranciaMin} ahora={ahora} />
              : <BloqueSla idioma={idioma} venceMs={venceMs} horas={horasSla} ahora={ahora} detenido={detieneElSla(ticket)} detenidoMs={tiempoDetenidoMs(ticket, ahora)} />)}

            {suspension && enCurso && esMia && (
              <TarjetaSuspension key={ticket.id} suspension={suspension} tecnico={ticket.Tecnico_Nombre} idioma={idioma} ahora={ahora} />
            )}

            <div className="space-y-2">
              {!esServicioEnCampo(ticket) && (
                <TiraPlegable key={`ubicacion-${ticket.id}`} titulo={t.verUbicacion} icono={MapPin}>
                  <FilaDato etiqueta={t.activo}>{ubicacion?.Equipo ?? ticket.Titulo_Autogenerado}</FilaDato>
                  {ubicacion && <FilaDato etiqueta={t.sede}>{ubicacion.Sede}</FilaDato>}
                  {ubicacion && <FilaDato etiqueta={t.pisoZona}>{ubicacion.Piso} · {ubicacion.Zona}</FilaDato>}
                  <FilaDato etiqueta={t.codigoQr}>{ubicacion?.manual || !ticket.ID_QR ? <span>{t.sinEtiqueta}</span> : <span>{ubicacion ? codigoQR(ubicacion) : idCorto('QR', ticket.ID_QR)}</span>}</FilaDato>
                </TiraPlegable>
              )}

              <TiraPlegable key={`ticket-${ticket.id}`} titulo={t.verReporte} icono={FileText}>
                <FilaDato etiqueta={t.reportadoPor}>{ticket.Reportante_Nombre || t.anonimo}</FilaDato>
                <div className="py-2.5">
                  <p className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-500">{t.descripcion}</p>
                  <p className="whitespace-pre-wrap text-sm font-medium text-slate-800">{ticket.Descripcion}</p>
                </div>
              </TiraPlegable>
            </div>
          </div>

          <div className="space-y-5 md:col-span-2">
            <SeguimientoResumen
              eventos={seguimiento}
              idioma={idioma}
              transcurrido={creadoMs && (ticket.Estado === 'Abierto' || enCurso) ? formatearDuracion(Math.max(0, ahora - (iniciadoMs ?? creadoMs)), idioma) : null}
              alVerCompleto={() => setVerSeguimiento(true)}
            />

            <div className="space-y-3">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-cyan-700">{t.accion}</h4>
              {puedeIniciar ? (
                <>
                  {puedeMarcarEnCamino(ticket, tecnico) && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-slate-500">{t.enCaminoAyuda}</p>
                      {isOffline && <p className="flex items-center gap-2 text-xs font-semibold text-orange-700"><WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" /> {t.sinRedEnCamino}</p>}
                      <button type="button" onClick={onEnCamino} disabled={isOffline || guardando} className={`${CLASE_BOTON_SECUNDARIO} w-full py-3`}>
                        <Truck className="h-4 w-4 shrink-0" aria-hidden="true" /> {guardandoEnCamino ? t.marcando : t.marcarEnCamino}
                      </button>
                    </div>
                  )}
                  {estaEnCamino(ticket) && (
                    <p className="flex items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-sm font-bold text-cyan-800">
                      <Truck className="h-4 w-4 shrink-0" aria-hidden="true" /> {t.enCaminoDesde} {formatearFecha(ticket.En_Camino_En, idioma, t.justoAhora)}
                    </p>
                  )}
                  {enBandeja && <p className="text-xs font-medium text-slate-500">{t.tomaAviso}</p>}
                  {requiereFirma && (
                    <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3">
                      <p className="flex items-center gap-1.5 text-sm font-bold text-amber-800"><ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" /> {t.sstTitulo}</p>
                      <p className="text-xs font-semibold leading-relaxed text-amber-900">{textoSst} {t.sstExplica}</p>
                      <label className="flex cursor-pointer items-start gap-2.5">
                        <input type="checkbox" checked={firmada} onChange={(e) => setFirmada(e.target.checked)} disabled={guardando} className="peer sr-only" />
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 border-amber-400 bg-white text-white transition-colors peer-checked:border-cyan-600 peer-checked:bg-cyan-600 peer-focus-visible:ring-2 peer-focus-visible:ring-cyan-500 peer-focus-visible:ring-offset-1"><Check className="h-3.5 w-3.5" aria-hidden="true" /></span>
                        <span className="text-sm font-bold text-slate-900">{t.sstCasilla}</span>
                      </label>
                    </div>
                  )}
                  {isOffline && <p className="flex items-center gap-2 text-xs font-semibold text-orange-700"><WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" /> {t.sinRed}</p>}
                  <button type="button" onClick={onIniciar} disabled={!firmaOk || isOffline || guardando} className={`${CLASE_BOTON_PRIMARIO} w-full py-3`}>
                    <Play className="h-4 w-4" aria-hidden="true" /> {guardando && !guardandoEnCamino ? t.iniciando : t.iniciar}
                  </button>
                </>
              ) : enCurso && esMia ? (
                <>
                  <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
                    <p className="text-sm font-bold text-slate-900">{t.enCurso} {formatearFecha(ticket.Iniciado_En, idioma, t.justoAhora)}</p>
                    {ticket.Asuncion_Riesgo_SST === true && <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600"><ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {t.firmada}</p>}
                  </div>

                  {suspension ? (
                    <>
                      <p className="text-xs font-medium text-slate-500">{t.reanudaParaCerrar}</p>
                      {isOffline && <p className="flex items-center gap-2 text-xs font-semibold text-orange-700"><WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" /> {t.sinRed}</p>}
                      <button type="button" onClick={onReanudar} disabled={isOffline || guardando} className={`${CLASE_BOTON_PRIMARIO} w-full py-3`}>
                        <Play className="h-4 w-4" aria-hidden="true" /> {guardando ? t.reanudando : t.reanudar}
                      </button>
                    </>
                  ) : cerrando && puedeCerrar ? (
                    <FormularioCierre idioma={idioma} guardando={guardando} isOffline={isOffline} onConfirmar={onFinalizar} onCancelar={() => setCerrando(false)} />
                  ) : formulario.tipo ? (
                    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                        {formulario.tipo === 'BLOQUEO' ? <Ban className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" /> : <Pause className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />}
                        {formulario.tipo === 'BLOQUEO' ? t.tituloBloqueo : t.tituloPausa}
                      </p>
                      <p className="text-xs font-medium leading-relaxed text-slate-600">{formulario.tipo === 'BLOQUEO' ? t.avisoBloqueo : t.avisoPausa}</p>
                      <div>
                        <p id="motivo-suspension" className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.motivo}</p>
                        <div role="radiogroup" aria-labelledby="motivo-suspension" className="flex flex-wrap gap-1.5">
                          {motivosDelTipo.map((codigo) => {
                            const elegido = formulario.motivo === codigo;
                            return (
                              <button
                                key={codigo}
                                type="button"
                                role="radio"
                                aria-checked={elegido}
                                disabled={guardando}
                                onClick={() => setFormulario((f) => ({ ...f, motivo: codigo }))}
                                className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${elegido ? 'border-cyan-600 bg-cyan-50 text-cyan-800' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}
                              >
                                {ts.motivos[codigo]}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div>
                        <label htmlFor="detalle-suspension" className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.detalleCampo}</label>
                        <textarea
                          id="detalle-suspension"
                          rows={3}
                          maxLength={MAXIMO_DETALLE}
                          value={formulario.detalle}
                          disabled={guardando}
                          onChange={(e) => setFormulario((f) => ({ ...f, detalle: e.target.value }))}
                          placeholder={formulario.tipo === 'BLOQUEO' ? t.placeholderBloqueo : t.placeholderPausa}
                          className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
                        />
                        <p className="mt-1 flex justify-between gap-2 text-xs font-medium text-slate-500">
                          <span>{exigeDetalle(formulario.tipo, formulario.motivo) ? t.detalleObligatorio(MINIMO_DETALLE) : t.detalleOpcional}</span>
                          <span>{detalleLimpio.length}/{MAXIMO_DETALLE}</span>
                        </p>
                      </div>
                      {isOffline && <p className="flex items-center gap-2 text-xs font-semibold text-orange-700"><WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" /> {t.sinRed}</p>}
                      <div className="flex gap-2">
                        <button type="button" onClick={cerrarFormulario} disabled={guardando} className={`${CLASE_BOTON_SECUNDARIO} min-w-0 flex-1`}>{t.cancelar}</button>
                        <button
                          type="button"
                          onClick={() => onSuspender(formulario.tipo, formulario.motivo, detalleLimpio)}
                          disabled={!formularioListo || isOffline || guardando}
                          aria-label={formulario.tipo === 'BLOQUEO' ? t.confirmarBloqueo : t.confirmarPausa}
                          className={`${CLASE_BOTON_PRIMARIO} min-w-0 flex-1`}
                        >
                          {guardando ? t.guardandoSuspension : t.confirmar}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => setCerrando(true)} className={`${CLASE_BOTON_PRIMARIO} w-full py-3`}><CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /> {t.cerrarTarea}</button>
                      <button type="button" onClick={() => abrirFormulario('PAUSA')} className={`${CLASE_BOTON_SECUNDARIO} flex-1 whitespace-nowrap !gap-1.5 !px-3`}><Pause className="h-4 w-4 shrink-0" aria-hidden="true" /> {t.pausar}</button>
                      <button type="button" onClick={() => abrirFormulario('BLOQUEO')} className={`${CLASE_BOTON_SECUNDARIO} flex-1 whitespace-nowrap !gap-1.5 !px-3`}><Ban className="h-4 w-4 shrink-0" aria-hidden="true" /> {t.bloquear}</button>
                    </div>
                  )}
                </>
              ) : (
                <p className="flex items-start gap-2 text-sm font-semibold text-slate-600"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /> {ticket.ID_Tecnico && !esMia ? t.noMia : t.cerradaInfo}</p>
              )}
              <button type="button" onClick={onCerrar} className={`${CLASE_BOTON_SECUNDARIO} w-full`}>{t.volver}</button>
            </div>
          </div>
        </div>
        )}
        </CambioSuave>
      </div>
    </div>
  );
}
