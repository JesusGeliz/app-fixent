import { useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { AlertTriangle, CheckCircle2, Clock, MapPin, Send, WifiOff } from 'lucide-react';
import { conLimiteDeTiempo, crearServicioEnCampo } from '../../firebase';
import { TarjetaPanel } from './PiezasAnalitica';
import { CLASE_BOTON_PRIMARIO, CLASE_BOTON_SECUNDARIO } from './estilosBoton';
import SelectorImpacto from './SelectorImpacto';
import { FiltroLista } from '../FiltrosLista';
import { FilaDato } from '../DatosDetalle';
import { idCorto } from '../../utils/idCorto';
import { nombresDeEspecialidad } from '../../utils/especialidadesTecnico';
import {
  IMPACTO_SERVICIO_INICIAL, LIMITES_SERVICIO, leerProgramado, tecnicosParaServicio, validarServicio,
} from '../../utils/servicioCampo';
import { sanearTexto } from '../../utils/ubicacionQR';

// Formulario de «Nuevo ticket» cuando el trabajo es en un cliente (servicio en campo, RD-083 a RD-085). Solo lo ve la
// administración y solo si la empresa activó «Servicios en campo». Se parece al de las sedes a propósito: mismas piezas,
// mismo orden (qué, dónde, quién) y la misma tarjeta de resumen a la derecha.

const TEXTOS = {
  es: {
    datos: 'Datos del servicio',
    cliente: 'Cliente', phCliente: 'Ej. Clínica del Norte',
    direccion: 'Dirección', phDireccion: 'Ej. Calle 10 # 20-30, Medellín',
    programado: 'Fecha y hora programadas', programadoAyuda: 'Opcional',
    fecha: 'Fecha', hora: 'Hora',
    sinHora: 'Indica también la hora.', sinFecha: 'Indica también la fecha.',
    fechaInvalida: 'Esa fecha no existe. Elígela de nuevo.',
    fueraDeRango: 'Elige una fecha entre hace 23 horas y dentro de 364 días.',
    especialidad: 'Especialidad que se necesita', opcional: 'Opcional',
    sinEspecialidad: 'No lo sé: decide la administración',
    tecnico: 'Técnico', sinTecnico: 'Sin asignar por ahora',
    impacto: 'Impacto',
    impactos: { Bajo: 'Bajo', Medio: 'Medio', Alto: 'Alto', 'Crítico': 'Crítico' },
    detalle: 'Qué hay que hacer', detalleAyuda: `Entre ${LIMITES_SERVICIO.descripcionMin} y ${LIMITES_SERVICIO.descripcionMax} caracteres.`,
    detallePlaceholder: 'Describe el trabajo: qué falla, qué debe llevar el técnico y con quién hablar al llegar.',
    enviar: 'Registrar servicio', enviando: 'Registrando…',
    resumen: 'Resumen del servicio',
    sinDatos: 'Indica el cliente y la dirección para ver el resumen.',
    sinProgramar: 'Sin hora programada',
    asignacion: 'Asignación',
    conTecnico: (nombre) => `Se asigna a ${nombre}. Lo verá en Mis tareas.`,
    fueraDeEspecialidad: (nombre) => `${nombre} no trabaja esa especialidad. Para iniciar el servicio tendrá que firmar el descargo SST.`,
    sinTecnicoNota: 'Sin técnico: queda sin asignar hasta que lo asignes desde la bandeja de tickets. La asignación automática no toma servicios en campo.',
    sinRed: 'Sin conexión: el servicio se guardará en este dispositivo y se enviará solo al volver la red.',
    okTitulo: 'Servicio registrado', okDetalle: (ref) => `Referencia ${ref}. Ya aparece en la bandeja de tickets.`,
    encoladoTitulo: 'Servicio en cola', encoladoDetalle: (ref) => `Referencia ${ref}. Se enviará al recuperar la conexión.`,
    errorTitulo: 'No se pudo registrar', errorDetalle: 'Revisa tu conexión e inténtalo de nuevo.',
    permisoTitulo: 'No se pudo registrar el servicio',
    permisoDetalle: 'Revisa que «Servicios en campo» siga activado en Configuración y que el técnico elegido siga activo.',
    otro: 'Registrar otro servicio', verBandeja: 'Ver bandeja',
  },
  en: {
    datos: 'Service details',
    cliente: 'Client', phCliente: 'E.g. Northside Clinic',
    direccion: 'Address', phDireccion: 'E.g. 10 Main St, Medellín',
    programado: 'Scheduled date and time', programadoAyuda: 'Optional',
    fecha: 'Date', hora: 'Time',
    sinHora: 'Enter the time as well.', sinFecha: 'Enter the date as well.',
    fechaInvalida: 'That date does not exist. Pick it again.',
    fueraDeRango: 'Pick a date from 23 hours ago to 364 days ahead.',
    especialidad: 'Specialty needed', opcional: 'Optional',
    sinEspecialidad: 'I don’t know: let the administration decide',
    tecnico: 'Technician', sinTecnico: 'Unassigned for now',
    impacto: 'Impact',
    impactos: { Bajo: 'Low', Medio: 'Medium', Alto: 'High', 'Crítico': 'Critical' },
    detalle: 'What needs to be done', detalleAyuda: `Between ${LIMITES_SERVICIO.descripcionMin} and ${LIMITES_SERVICIO.descripcionMax} characters.`,
    detallePlaceholder: 'Describe the job: what is failing, what the technician should bring and who to talk to on arrival.',
    enviar: 'Submit service', enviando: 'Submitting…',
    resumen: 'Service summary',
    sinDatos: 'Enter the client and the address to see the summary.',
    sinProgramar: 'No scheduled time',
    asignacion: 'Assignment',
    conTecnico: (nombre) => `Assigned to ${nombre}. They will see it in My tasks.`,
    fueraDeEspecialidad: (nombre) => `${nombre} does not work this specialty. To start the service they will have to sign the SST waiver.`,
    sinTecnicoNota: 'No technician: it stays unassigned until you assign it from the ticket inbox. Automatic assignment does not take field services.',
    sinRed: 'Offline: the service will be saved on this device and sent automatically when the network returns.',
    okTitulo: 'Service submitted', okDetalle: (ref) => `Reference ${ref}. It now shows in the ticket inbox.`,
    encoladoTitulo: 'Service queued', encoladoDetalle: (ref) => `Reference ${ref}. It will be sent when the connection returns.`,
    errorTitulo: 'Could not submit', errorDetalle: 'Check your connection and try again.',
    permisoTitulo: 'The service could not be submitted',
    permisoDetalle: 'Check that “Field services” is still turned on in Settings and that the chosen technician is still active.',
    otro: 'Submit another service', verBandeja: 'View inbox',
  },
};

const CLASE_ETIQUETA = 'mb-1 block px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500';
const CLASE_AYUDA = 'font-semibold normal-case tracking-normal text-slate-400';
const CLASE_CAMPO = 'w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-60';

// Campo de texto de una línea con su etiqueta (mismo estilo que los de «Nuevo ticket» en las sedes).
function CampoTexto({ id, etiqueta, valor, onChange, maximo, placeholder, autoComplete = 'off' }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={CLASE_ETIQUETA}>{etiqueta}</label>
      <input
        id={id}
        type="text"
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        maxLength={maximo}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className={CLASE_CAMPO}
      />
    </div>
  );
}

export default function FormularioServicioCampo({
  idioma, isOffline, idCuenta, uid, nombreOperador, especialidades = [], tecnicos = [], irASeccion, onNotificar,
}) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const [cliente, setCliente] = useState('');
  const [direccion, setDireccion] = useState('');
  const [fecha, setFecha] = useState('');
  const [hora, setHora] = useState('');
  const [idEspecialidad, setIdEspecialidad] = useState('');
  const [idTecnico, setIdTecnico] = useState('');
  const [impacto, setImpacto] = useState(IMPACTO_SERVICIO_INICIAL);
  const [descripcion, setDescripcion] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(null); // { tipo: 'ok' | 'encolado' | 'error' | 'permiso', referencia }

  const especialidadesActivas = especialidades.filter((esp) => (esp.estado || 'Activa') === 'Activa');
  const especialidadElegida = especialidadesActivas.find((esp) => esp.id === idEspecialidad) ?? null;
  const { propios, otros } = tecnicosParaServicio(tecnicos, especialidadElegida);
  const tecnicoElegido = [...propios, ...otros].find((p) => p.id === idTecnico) ?? null;
  const tecnicoFueraDeEspecialidad = Boolean(tecnicoElegido) && otros.some((p) => p.id === tecnicoElegido.id);

  const clienteLimpio = sanearTexto(cliente, LIMITES_SERVICIO.cliente);
  const direccionLimpia = sanearTexto(direccion, LIMITES_SERVICIO.direccion);
  const descripcionLimpia = descripcion.trim();
  const programado = leerProgramado(fecha, hora);
  const programadoPara = programado.estado === 'ok' ? programado.fecha : null;

  const errores = validarServicio({ cliente, direccion, descripcion, programadoPara });
  const errorDeFecha = programado.estado === 'sinHora' ? t.sinHora
    : programado.estado === 'sinFecha' ? t.sinFecha
      : programado.estado === 'invalido' ? t.fechaInvalida
        : errores.includes('fechaFueraDeRango') ? t.fueraDeRango : '';
  const valido = errores.length === 0
    && descripcionLimpia.length <= LIMITES_SERVICIO.descripcionMax
    && (programado.estado === 'vacio' || programado.estado === 'ok');

  const formatoProgramado = new Intl.DateTimeFormat(idioma === 'es' ? 'es-CO' : 'en-US', {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
  });

  const reiniciar = () => {
    setCliente(''); setDireccion(''); setFecha(''); setHora(''); setIdEspecialidad(''); setIdTecnico('');
    setImpacto(IMPACTO_SERVICIO_INICIAL); setDescripcion(''); setResultado(null);
  };

  const enviar = async (evento) => {
    evento.preventDefault();
    if (!valido || enviando || !idCuenta || !uid) return;
    setEnviando(true);
    // RN-102: UUID en el cliente, como cualquier otro ticket.
    const idTicket = uuidv4();
    const referencia = idCorto('TK', idTicket);
    try {
      const confirmacion = crearServicioEnCampo({
        idTicket,
        idCuenta,
        uid,
        cliente: clienteLimpio,
        direccion: direccionLimpia,
        descripcion: descripcionLimpia,
        programadoPara,
        impacto,
        categoria: especialidadElegida ? { id: especialidadElegida.id, nombre: especialidadElegida.nombre } : null,
        tecnico: tecnicoElegido ? { id: tecnicoElegido.id, nombre: tecnicoElegido.nombre } : null,
        reportante: nombreOperador,
      });
      if (isOffline) {
        // Sin red la escritura queda en la cola local de Firestore y se envía sola al volver.
        confirmacion.catch((error) => console.error('[Fixent][Servicio en campo] Falló la sincronización diferida:', error));
        setResultado({ tipo: 'encolado', referencia });
        return;
      }
      await conLimiteDeTiempo(confirmacion);
      setResultado({ tipo: 'ok', referencia });
      onNotificar?.({
        tipo: 'sistema',
        titulo: { es: TEXTOS.es.okTitulo, en: TEXTOS.en.okTitulo },
        mensaje: { es: TEXTOS.es.okDetalle(referencia), en: TEXTOS.en.okDetalle(referencia) },
        tiempo: { es: 'Justo ahora', en: 'Just now' },
      });
    } catch (error) {
      console.error('[Fixent][Servicio en campo] No se pudo registrar:', error);
      if (error.code === 'permission-denied') setResultado({ tipo: 'permiso' });
      else if (error.code === 'tiempo-agotado') setResultado({ tipo: 'encolado', referencia });
      else setResultado({ tipo: 'error' });
    } finally {
      setEnviando(false);
    }
  };

  const aviso = resultado && (
    {
      ok: { icono: CheckCircle2, clase: 'border-emerald-200 bg-emerald-50 text-emerald-800', titulo: t.okTitulo, detalle: t.okDetalle(resultado.referencia) },
      encolado: { icono: Clock, clase: 'border-cyan-200 bg-cyan-50 text-cyan-900', titulo: t.encoladoTitulo, detalle: t.encoladoDetalle(resultado.referencia) },
      error: { icono: AlertTriangle, clase: 'border-rose-200 bg-rose-50 text-rose-800', titulo: t.errorTitulo, detalle: t.errorDetalle },
      permiso: { icono: AlertTriangle, clase: 'border-rose-200 bg-rose-50 text-rose-800', titulo: t.permisoTitulo, detalle: t.permisoDetalle },
    }[resultado.tipo]
  );
  const terminado = resultado && (resultado.tipo === 'ok' || resultado.tipo === 'encolado');

  const opcionesTecnico = [
    { valor: '', etiqueta: t.sinTecnico },
    ...propios.map((p) => ({ valor: p.id, etiqueta: especialidadElegida ? p.nombre : `${p.nombre}${nombresDeEspecialidad(p, especialidades) ? ` · ${nombresDeEspecialidad(p, especialidades)}` : ''}` })),
    ...otros.map((p) => ({ valor: p.id, etiqueta: `${p.nombre} · ${nombresDeEspecialidad(p, especialidades) || '—'}` })),
  ];
  const hayResumen = Boolean(clienteLimpio && direccionLimpia);

  return (
    <form onSubmit={enviar} className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <TarjetaPanel titulo={t.datos} className="lg:col-span-2">
        <div className="space-y-3">
          {aviso && (
            <div role="status" className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${aviso.clase}`}>
              <aviso.icono className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{aviso.titulo}</p>
                <p className="text-sm font-medium">{aviso.detalle}</p>
                {terminado && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={reiniciar} className={CLASE_BOTON_SECUNDARIO}>{t.otro}</button>
                    <button type="button" onClick={() => irASeccion('tickets')} className={CLASE_BOTON_SECUNDARIO}>{t.verBandeja}</button>
                  </div>
                )}
              </div>
            </div>
          )}

          {!terminado && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <CampoTexto id="servicio-cliente" etiqueta={t.cliente} valor={cliente} onChange={setCliente} maximo={LIMITES_SERVICIO.cliente} placeholder={t.phCliente} />
                <CampoTexto id="servicio-direccion" etiqueta={t.direccion} valor={direccion} onChange={setDireccion} maximo={LIMITES_SERVICIO.direccion} placeholder={t.phDireccion} autoComplete="street-address" />
              </div>

              <fieldset>
                <legend className={CLASE_ETIQUETA}>{t.programado} <span className={CLASE_AYUDA}>· {t.programadoAyuda}</span></legend>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label htmlFor="servicio-fecha" className="sr-only">{t.fecha}</label>
                    <input id="servicio-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} aria-invalid={Boolean(errorDeFecha)} className={CLASE_CAMPO} />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="servicio-hora" className="sr-only">{t.hora}</label>
                    <input id="servicio-hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} aria-invalid={Boolean(errorDeFecha)} className={CLASE_CAMPO} />
                  </div>
                </div>
                {errorDeFecha && <p role="alert" className="mt-1.5 px-1 text-xs font-semibold text-rose-700">{errorDeFecha}</p>}
              </fieldset>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FiltroLista
                  etiqueta={`${t.especialidad} · ${t.opcional}`}
                  valor={idEspecialidad}
                  onChange={setIdEspecialidad}
                  opciones={[{ valor: '', etiqueta: t.sinEspecialidad }, ...especialidadesActivas.map((esp) => ({ valor: esp.id, etiqueta: esp.nombre }))]}
                />
                <FiltroLista
                  etiqueta={`${t.tecnico} · ${t.opcional}`}
                  valor={idTecnico}
                  onChange={setIdTecnico}
                  opciones={opcionesTecnico}
                />
              </div>

              <SelectorImpacto valor={impacto} onChange={setImpacto} titulo={t.impacto} etiquetas={t.impactos} nombre="impacto-servicio" />

              <div>
                <div className="mb-1 flex items-baseline justify-between px-1">
                  <label htmlFor="servicio-detalle" className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.detalle} <span className={CLASE_AYUDA}>· {t.detalleAyuda}</span></label>
                  <span className={`text-xs font-semibold tabular-nums ${descripcionLimpia.length > LIMITES_SERVICIO.descripcionMax ? 'text-rose-600' : 'text-slate-500'}`}>{descripcionLimpia.length}/{LIMITES_SERVICIO.descripcionMax}</span>
                </div>
                <textarea
                  id="servicio-detalle"
                  rows={3}
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  maxLength={LIMITES_SERVICIO.descripcionMax + 50}
                  placeholder={t.detallePlaceholder}
                  className={`${CLASE_CAMPO} resize-none`}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-orange-700">
                  {isOffline && <><WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" /> <span>{t.sinRed}</span></>}
                </p>
                <button type="submit" disabled={!valido || enviando} className={CLASE_BOTON_PRIMARIO}>
                  <Send className="h-4 w-4" aria-hidden="true" /> {enviando ? t.enviando : t.enviar}
                </button>
              </div>
            </>
          )}
        </div>
      </TarjetaPanel>

      <TarjetaPanel titulo={t.resumen} className="self-start">
        {!hayResumen ? (
          <div className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
            <MapPin className="h-5 w-5 text-slate-400" aria-hidden="true" />
            <p className="max-w-xs text-sm font-medium text-slate-500">{t.sinDatos}</p>
          </div>
        ) : (
          <div className="space-y-3">
            <dl className="divide-y divide-slate-100 rounded-xl border border-slate-100 px-4">
              <FilaDato etiqueta={t.cliente}>{clienteLimpio}</FilaDato>
              <FilaDato etiqueta={t.direccion}>{direccionLimpia}</FilaDato>
              <FilaDato etiqueta={t.programado}>{programadoPara ? formatoProgramado.format(programadoPara) : t.sinProgramar}</FilaDato>
              {especialidadElegida && <FilaDato etiqueta={t.especialidad}>{especialidadElegida.nombre}</FilaDato>}
            </dl>
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold leading-relaxed text-slate-600">
              <span className="font-bold uppercase tracking-wider text-cyan-700">{t.asignacion}: </span>
              {tecnicoElegido ? t.conTecnico(tecnicoElegido.nombre) : t.sinTecnicoNota}
            </p>
            {tecnicoFueraDeEspecialidad && (
              <p role="status" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {t.fueraDeEspecialidad(tecnicoElegido.nombre)}
              </p>
            )}
          </div>
        )}
      </TarjetaPanel>
    </form>
  );
}
