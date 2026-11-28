import { useState } from 'react';
import { ClipboardList, CloudUpload, Inbox, ShieldAlert, Truck, UserX } from 'lucide-react';
import { COLECCIONES, cerrarTarea, conLimiteDeTiempo, iniciarTarea, marcarEnCamino, reanudarTarea, suspenderTarea } from '../../firebase';
import EncabezadoSeccion from './EncabezadoSeccion';
import PestanasSeccion from '../PestanasSeccion';
import ConEsqueleto, { EsqueletoTabla } from './Esqueletos';
import ModalTarea from '../ModalTarea';
import { CeldaId, CeldaLista, FilaLista, TablaLista } from '../ListaTabla';
import { codigoTicket } from '../../utils/idCorto';
import { ubicacionDeTicket } from '../../utils/ubicacionTicket';
import { desdeCuandoEspera, estaAbierto } from '../../utils/metricasTickets';
import { motivoNoCerrable } from '../../utils/cierreTarea';
import { antiguedad, esDeSuEspecialidad, ordenarMisTareas, porUrgencia, tecnicoDeSesion } from '../../utils/ejecucionTecnica';
import { esServicioEnCampo, estaEnCamino } from '../../utils/servicioCampo';
import { ESTILO_ESTADO, ESTILO_IMPACTO, aMilisegundos, formatearFecha } from '../../utils/presentacionTicket';
import { ESTILO_SUSPENSION, TEXTOS_SUSPENSION, suspensionDe } from '../../utils/suspension';
import { useAhora } from '../../hooks/useAhora';
import { useEsqueleto } from '../../hooks/useEsqueleto';
import { CLASE_TEXTO_TOCABLE } from './estilosBoton';

const TEXTOS = {
  es: {
    titulo: 'Mis tareas',
    descripcion: 'Tu trabajo asignado y la bandeja abierta, en tiempo real.',
    pestanas: { mias: 'Mis tareas', abierta: 'Bandeja abierta' },
    columnas: { tarea: 'Tarea', impacto: 'Impacto', estado: 'Estado', especialidad: 'Especialidad', tiempo: 'Tiempo' },
    estados: { Abierto: 'Abierto', 'En Progreso': 'En progreso' },
    enCampo: 'En campo', enCamino: 'En camino', sinProgramar: 'Sin hora programada',
    impactos: { Bajo: 'Bajo', Medio: 'Medio', Alto: 'Alto', 'Crítico': 'Crítico' },
    sinCategoria: 'Sin categoría', requiereFirma: 'Requiere firma SST', suEspecialidad: 'Tu especialidad',
    vacioMias: 'No tienes tareas asignadas', vacioMiasDetalle: 'Cuando te asignen una tarea, o tomes una de la Bandeja abierta, aparecerá aquí.',
    vacioAbierta: 'La Bandeja abierta está vacía', vacioAbiertaDetalle: 'No hay tickets sin técnico por ahora.',
    sinVinculo: 'Tu usuario no está vinculado a un técnico activo', sinVinculoDetalle: 'Pide a un administrador que revise tu registro en Equipo y especialidades.',
    cargando: 'Cargando tareas...', justoAhora: 'Justo ahora',
    okTitulo: 'Tarea iniciada', okDetalle: 'El tiempo de trabajo ya está corriendo.',
    errTitulo: 'No se pudo iniciar la tarea',
    errPermisos: 'La tarea ya fue tomada por otra persona o cambió de estado. Revisa la lista.',
    errTiempo: 'El servidor no confirmó el cambio a tiempo. Revisa tu conexión.',
    errGenerico: 'La operación no se pudo completar. Inténtalo de nuevo.',
    pausaTitulo: 'Tarea pausada', pausaDetalle: 'Quedó registrada con la hora del servidor. Reanúdala cuando puedas continuar.',
    bloqueoTitulo: 'Bloqueo reportado', bloqueoDetalle: 'Los administradores pueden verlo en la tarea. Reanúdala cuando se resuelva.',
    reanudaTitulo: 'Tarea reanudada', reanudaDetalle: 'El trabajo continúa donde lo dejaste.',
    errSuspTitulo: 'No se pudo pausar o bloquear', errReanudaTitulo: 'No se pudo reanudar',
    errCambio: 'La tarea cambió en otro dispositivo o ya no está en curso. Revisa la lista.',
    enCaminoTitulo: 'En camino', enCaminoDetalle: 'Quedó registrado: vas en camino.',
    errEnCaminoTitulo: 'No se pudo marcar que vas en camino', errEnCaminoCambio: 'La tarea cambió en otro dispositivo, ya está marcada o ya la iniciaste. Revisa la lista.',
    cierreOkTitulo: 'Tarea cerrada', cierreOkDetalle: 'Quedó registrada con la foto y la hora del servidor.',
    cierreColaTitulo: 'Cierre guardado en tu dispositivo', cierreColaDetalle: 'Se enviará cuando haya conexión. Mantén la aplicación abierta hasta que se confirme.',
    errCierreTitulo: 'No se pudo cerrar la tarea',
    errCierreCambio: 'La tarea cambió en otro dispositivo o ya no está en curso. Revisa la lista.',
    porEnviar: (n) => `${n} ${n === 1 ? 'cierre por enviar' : 'cierres por enviar'}`,
    porEnviarSinRed: 'Se enviará al volver la red. Mantén la aplicación abierta.', porEnviarConRed: 'Enviando al servidor…',
  },
  en: {
    titulo: 'My tasks',
    descripcion: 'Your assigned work and the open inbox, in real time.',
    pestanas: { mias: 'My tasks', abierta: 'Open inbox' },
    columnas: { tarea: 'Task', impacto: 'Impact', estado: 'Status', especialidad: 'Specialty', tiempo: 'Time' },
    estados: { Abierto: 'Open', 'En Progreso': 'In progress' },
    enCampo: 'In the field', enCamino: 'On the way', sinProgramar: 'No scheduled time',
    impactos: { Bajo: 'Low', Medio: 'Medium', Alto: 'High', 'Crítico': 'Critical' },
    sinCategoria: 'No category', requiereFirma: 'OHS waiver required', suEspecialidad: 'Your specialty',
    vacioMias: 'You have no assigned tasks', vacioMiasDetalle: 'When a task is assigned to you, or you take one from the Open inbox, it will show here.',
    vacioAbierta: 'The Open inbox is empty', vacioAbiertaDetalle: 'There are no tickets without a technician right now.',
    sinVinculo: 'Your user is not linked to an active technician', sinVinculoDetalle: 'Ask an administrator to check your record in Team and specialties.',
    cargando: 'Loading tasks...', justoAhora: 'Just now',
    okTitulo: 'Task started', okDetalle: 'Work time is now running.',
    errTitulo: 'The task could not be started',
    errPermisos: 'The task was taken by someone else or changed state. Check the list.',
    errTiempo: 'The server did not confirm the change in time. Check your connection.',
    errGenerico: 'The operation could not be completed. Try again.',
    pausaTitulo: 'Task paused', pausaDetalle: 'It was recorded with the server time. Resume it when you can continue.',
    bloqueoTitulo: 'Blocker reported', bloqueoDetalle: 'Administrators can see it on the task. Resume it once it is solved.',
    reanudaTitulo: 'Task resumed', reanudaDetalle: 'Work continues where you left off.',
    errSuspTitulo: 'The task could not be paused or blocked', errReanudaTitulo: 'The task could not be resumed',
    errCambio: 'The task changed on another device or is no longer in progress. Check the list.',
    enCaminoTitulo: 'On the way', enCaminoDetalle: 'Recorded: you are on the way.',
    errEnCaminoTitulo: 'The task could not be marked as on the way', errEnCaminoCambio: 'The task changed on another device, is already marked or was already started. Check the list.',
    cierreOkTitulo: 'Task closed', cierreOkDetalle: 'It was recorded with the photo and the server time.',
    cierreColaTitulo: 'Closing saved on your device', cierreColaDetalle: 'It will be sent when you are back online. Keep the app open until it is confirmed.',
    errCierreTitulo: 'The task could not be closed',
    errCierreCambio: 'The task changed on another device or is no longer in progress. Check the list.',
    porEnviar: (n) => `${n} ${n === 1 ? 'closing waiting to be sent' : 'closings waiting to be sent'}`,
    porEnviarSinRed: 'It will be sent when the network is back. Keep the app open.', porEnviarConRed: 'Sending to the server…',
  },
};

const VACIO = 'flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 px-4 py-14 text-center';

// Bandejas de trabajo del técnico (Módulo 3): «Mis tareas» (asignadas a él, abiertas o en curso) y
// «Bandeja abierta» (sin técnico, que puede tomar). Iniciar una tarea fuera de su especialidad
// exige la firma SST (RN-302); la hora de inicio la fija el servidor (RN-401).
export default function SeccionMisTareas({ idioma, isOffline, cargando, tickets, ubicaciones, especialidades, personal, uid, cierresPendientes = 0, toleranciaMin = 15, onNotificar }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const ahora = useAhora();
  const fase = useEsqueleto(cargando); // esqueleto de carga (RD-066)
  const [pestana, setPestana] = useState('mias');
  const [idSeleccionado, setIdSeleccionado] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [guardandoEnCamino, setGuardandoEnCamino] = useState(false);

  const yo = tecnicoDeSesion(personal, uid);
  const activo = yo?.estado === 'Activo';
  // Primero las visitas de hoy o vencidas, por hora; después lo demás por urgencia (RD-084).
  const mias = yo ? ordenarMisTareas(tickets.filter((x) => x.ID_Tecnico === yo.id && estaAbierto(x)), ahora) : [];
  // Un servicio en campo sin técnico lo asigna solo la administración: no se ofrece para tomar (lo exigen también las reglas).
  const abiertas = tickets.filter((x) => x.Estado === 'Abierto' && !x.ID_Tecnico && !esServicioEnCampo(x)).sort(porUrgencia);
  const lista = pestana === 'mias' ? mias : abiertas;

  const ubicacionDe = (ticket) => ubicacionDeTicket(ticket, ubicaciones);
  const seleccionado = idSeleccionado ? tickets.find((x) => x.id === idSeleccionado) ?? null : null;

  const notificar = (tipo, titulo, mensaje) => onNotificar?.({
    tipo,
    titulo: { es: TEXTOS.es[titulo], en: TEXTOS.en[titulo] },
    mensaje: { es: TEXTOS.es[mensaje], en: TEXTOS.en[mensaje] },
    tiempo: { es: TEXTOS.es.justoAhora, en: TEXTOS.en.justoAhora },
  });

  const iniciar = async () => {
    if (!seleccionado || !yo || !activo || isOffline || guardando) return;
    setGuardando(true);
    try {
      await conLimiteDeTiempo(iniciarTarea({
        ticket: seleccionado, tecnico: yo, uid, firmaSST: !esDeSuEspecialidad(seleccionado, yo),
      }));
      notificar('sistema', 'okTitulo', 'okDetalle');
      setIdSeleccionado(null);
      setPestana('mias');
    } catch (error) {
      console.error(`[Fixent][${COLECCIONES.TICKETS}] No se pudo iniciar la tarea:`, error);
      const clave = error?.code === 'permission-denied' ? 'errPermisos' : error?.code === 'tiempo-agotado' ? 'errTiempo' : 'errGenerico';
      notificar('alerta', 'errTitulo', clave);
    } finally {
      setGuardando(false);
    }
  };

  // Pausa, bloqueo y reanudación comparten el mismo flujo: lote atómico (ticket + bitácora) y aviso.
  const ejecutar = async (operacion, claveOk, claveError, claveCambio = 'errCambio') => {
    if (!seleccionado || !yo || !activo || isOffline || guardando) return;
    setGuardando(true);
    try {
      await conLimiteDeTiempo(operacion());
      notificar('sistema', `${claveOk}Titulo`, `${claveOk}Detalle`);
      setIdSeleccionado(null);
    } catch (error) {
      console.error(`[Fixent][${COLECCIONES.TICKETS}] No se pudo actualizar la tarea:`, error);
      const clave = error?.code === 'permission-denied' ? claveCambio : error?.code === 'tiempo-agotado' ? 'errTiempo' : 'errGenerico';
      notificar('alerta', claveError, clave);
    } finally {
      setGuardando(false);
    }
  };

  const suspender = (tipo, motivo, detalle) => ejecutar(
    () => suspenderTarea({ ticket: seleccionado, tecnico: yo, uid, tipo, motivo, detalle }),
    tipo === 'BLOQUEO' ? 'bloqueo' : 'pausa',
    'errSuspTitulo',
  );
  // «En camino»: lote atómico (ticket + bitácora) solo con conexión; la hora de salida es la del servidor (RD-095).
  const enCamino = async () => {
    setGuardandoEnCamino(true);
    try {
      await ejecutar(() => marcarEnCamino({ ticket: seleccionado, tecnico: yo, uid }), 'enCamino', 'errEnCaminoTitulo', 'errEnCaminoCambio');
    } finally {
      setGuardandoEnCamino(false);
    }
  };
  const reanudar = () => ejecutar(() => reanudarTarea({ ticket: seleccionado, tecnico: yo, uid }), 'reanuda', 'errReanudaTitulo');

  // Cierre (RN-301): puede hacerse sin red. Firestore deja el lote en su cola local y lo envía al reconectar;
  // si el aviso de «tiempo agotado» sale antes, la escritura sigue viva, así que ese caso se trata como «en cola».
  const finalizar = async ({ causa, evidencia }) => {
    if (!seleccionado || !yo || !activo || guardando || !evidencia || motivoNoCerrable(seleccionado)) return;
    setGuardando(true);
    const escritura = cerrarTarea({
      ticket: seleccionado, tecnico: yo, uid, causa: causa || undefined, evidencia, declaradoEn: isOffline ? new Date() : undefined,
    });
    const avisarRechazo = (error) => {
      console.error(`[Fixent][${COLECCIONES.TICKETS}] No se pudo cerrar la tarea:`, error);
      notificar('alerta', 'errCierreTitulo', error?.code === 'permission-denied' ? 'errCierreCambio' : error?.code === 'tiempo-agotado' ? 'errTiempo' : 'errGenerico');
    };
    // En cola, el aviso de confirmación o rechazo lo da el Panel al ver cambiar el ticket (`useCierresPendientes`), que también
    // funciona si la aplicación se recarga; aquí solo se registra el error para no avisar dos veces.
    const dejarEnCola = () => {
      escritura.catch((error) => console.error(`[Fixent][${COLECCIONES.TICKETS}] El cierre en cola fue rechazado:`, error));
      notificar('sistema', 'cierreColaTitulo', 'cierreColaDetalle');
      setIdSeleccionado(null);
    };
    try {
      if (isOffline) {
        dejarEnCola();
      } else {
        await conLimiteDeTiempo(escritura);
        notificar('sistema', 'cierreOkTitulo', 'cierreOkDetalle');
        setIdSeleccionado(null);
      }
    } catch (error) {
      if (error?.code === 'tiempo-agotado') dejarEnCola();
      else avisarRechazo(error);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col space-y-4">
      <EncabezadoSeccion titulo={t.titulo} descripcion={t.descripcion}>
        {yo && activo && (
          <PestanasSeccion
            ariaLabel={t.titulo}
            activa={pestana}
            onCambiar={setPestana}
            pestanas={[
              { clave: 'mias', etiqueta: t.pestanas.mias, icono: ClipboardList, total: mias.length },
              { clave: 'abierta', etiqueta: t.pestanas.abierta, icono: Inbox, total: abiertas.length },
            ]}
          />
        )}
      </EncabezadoSeccion>

      {cierresPendientes > 0 && (
        <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-800">
          <CloudUpload className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="font-bold">{t.porEnviar(cierresPendientes)}</span>
          <span>{isOffline ? t.porEnviarSinRed : t.porEnviarConRed}</span>
        </p>
      )}

      <ConEsqueleto fase={fase} idioma={idioma} etiqueta={t.cargando} esqueleto={<EsqueletoTabla filas={5} />}>
        {!yo || !activo ? (
          <div className={VACIO}>
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100"><UserX className="h-7 w-7 text-slate-400" aria-hidden="true" /></div>
            <h3 className="mb-1 text-lg font-bold text-slate-900">{t.sinVinculo}</h3>
            <p className="max-w-md text-sm text-slate-500">{t.sinVinculoDetalle}</p>
          </div>
        ) : lista.length === 0 ? (
          <div className={VACIO}>
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100">{pestana === 'mias' ? <ClipboardList className="h-7 w-7 text-slate-400" aria-hidden="true" /> : <Inbox className="h-7 w-7 text-slate-400" aria-hidden="true" />}</div>
            <h3 className="mb-1 text-lg font-bold text-slate-900">{pestana === 'mias' ? t.vacioMias : t.vacioAbierta}</h3>
            <p className="max-w-md text-sm text-slate-500">{pestana === 'mias' ? t.vacioMiasDetalle : t.vacioAbiertaDetalle}</p>
          </div>
        ) : (
          <TablaLista
            columnas={[
              { clave: 'id', etiqueta: 'ID', className: 'hidden w-28 sm:table-cell' },
              { clave: 'tarea', etiqueta: t.columnas.tarea },
              { clave: 'impacto', etiqueta: t.columnas.impacto, className: 'hidden w-28 md:table-cell' },
              { clave: 'estado', etiqueta: t.columnas.estado, className: 'w-40' },
              { clave: 'especialidad', etiqueta: t.columnas.especialidad, className: 'hidden w-44 lg:table-cell' },
              { clave: 'tiempo', etiqueta: t.columnas.tiempo, className: 'hidden w-36 xl:table-cell' },
            ]}
          >
            {lista.map((ticket) => {
              const ubicacion = ubicacionDe(ticket);
              const propia = esDeSuEspecialidad(ticket, yo);
              // Corriendo desde que se inició; si no, desde que espera (un servicio agendado, desde su hora; si aún no llega, no hay espera).
              const desde = aMilisegundos(ticket.Iniciado_En) ?? (desdeCuandoEspera(ticket) || null);
              const suspension = ticket.Estado === 'En Progreso' ? suspensionDe(ticket) : null;
              return (
                <FilaLista key={ticket.id} onClick={() => setIdSeleccionado(ticket.id)}>
                  <CeldaId codigo={codigoTicket(ticket)} className="hidden sm:table-cell" />
                  <CeldaLista>
                    <button type="button" className={`block max-w-full fx-texto text-left text-sm font-bold text-slate-900 ${CLASE_TEXTO_TOCABLE}`}>{ubicacion?.Equipo ?? ticket.Titulo_Autogenerado}</button>
                    {esServicioEnCampo(ticket) ? (
                      <>
                        <p className="fx-texto text-xs font-medium text-slate-500">{ticket.Direccion}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="inline-flex items-center gap-1 rounded-full border border-cyan-200 bg-cyan-50 px-2 py-0.5 text-[11px] font-bold text-cyan-700"><Truck className="h-3 w-3" aria-hidden="true" /> {t.enCampo}</span>
                          <span className="text-[11px] font-bold text-slate-600">{formatearFecha(ticket.Programado_Para, idioma, t.sinProgramar)}</span>
                        </p>
                      </>
                    ) : (
                      <p className="fx-texto text-xs font-medium text-slate-500">{ubicacion ? `${ubicacion.Sede} · ${ubicacion.Piso} · ${ubicacion.Zona}` : ticket.Descripcion}</p>
                    )}
                    <span className={`mt-1 mr-1.5 inline-block rounded-full border px-2 py-0.5 text-[11px] font-bold md:hidden ${ESTILO_IMPACTO[ticket.Impacto] ?? ESTILO_IMPACTO.Medio}`}>{t.impactos[ticket.Impacto] ?? ticket.Impacto}</span>
                    {!propia && <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 lg:hidden"><ShieldAlert className="h-3 w-3" aria-hidden="true" /> {t.requiereFirma}</span>}
                  </CeldaLista>
                  <CeldaLista className="hidden md:table-cell">
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${ESTILO_IMPACTO[ticket.Impacto] ?? ESTILO_IMPACTO.Medio}`}>{t.impactos[ticket.Impacto] ?? ticket.Impacto}</span>
                  </CeldaLista>
                  <CeldaLista>
                    <span className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-bold ${ESTILO_ESTADO[ticket.Estado] ?? ESTILO_ESTADO.Abierto}`}>{estaEnCamino(ticket) ? t.enCamino : (t.estados[ticket.Estado] ?? ticket.Estado)}</span>
                    {suspension && <span className={`mt-1 block w-fit rounded-full border px-2.5 py-0.5 text-xs font-bold ${ESTILO_SUSPENSION[suspension.tipo]}`}>{TEXTOS_SUSPENSION[idioma]?.tipos[suspension.tipo] ?? TEXTOS_SUSPENSION.es.tipos[suspension.tipo]}</span>}
                  </CeldaLista>
                  <CeldaLista className="hidden lg:table-cell">
                    <span className="block fx-texto text-sm font-semibold text-slate-700">{ticket.Categoria_Nombre ?? t.sinCategoria}</span>
                    {propia
                      ? <span className="text-[11px] font-bold text-emerald-700">{t.suEspecialidad}</span>
                      : <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700"><ShieldAlert className="h-3 w-3" aria-hidden="true" /> {t.requiereFirma}</span>}
                  </CeldaLista>
                  <CeldaLista className="hidden xl:table-cell">
                    <span className="whitespace-nowrap text-xs font-semibold text-slate-500">{desde ? (desde > ahora ? '—' : antiguedad(ahora - desde, idioma)) : formatearFecha(ticket.Creado_En, idioma, t.justoAhora)}</span>
                  </CeldaLista>
                </FilaLista>
              );
            })}
          </TablaLista>
        )}
      </ConEsqueleto>

      {seleccionado && yo && (
        <ModalTarea
          key={seleccionado.id}
          idioma={idioma}
          ticket={seleccionado}
          ubicacion={ubicacionDe(seleccionado)}
          especialidad={especialidades.find((esp) => esp.id === seleccionado.ID_Categoria_Falla) ?? null}
          tecnico={yo}
          deSuEspecialidad={esDeSuEspecialidad(seleccionado, yo)}
          ahora={ahora}
          toleranciaMin={toleranciaMin}
          isOffline={isOffline}
          guardando={guardando}
          guardandoEnCamino={guardandoEnCamino}
          onIniciar={iniciar}
          onEnCamino={enCamino}
          onSuspender={suspender}
          onReanudar={reanudar}
          onFinalizar={finalizar}
          onCerrar={() => setIdSeleccionado(null)}
        />
      )}
    </div>
  );
}
