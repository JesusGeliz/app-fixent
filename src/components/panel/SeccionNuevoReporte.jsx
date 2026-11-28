import { useMemo, useState } from 'react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';
import { AlertTriangle, Building2, CheckCircle2, Clock, MapPin, QrCode, Send, Truck, WifiOff } from 'lucide-react';
import { db, COLECCIONES, conLimiteDeTiempo } from '../../firebase';
import EncabezadoSeccion from './EncabezadoSeccion';
import { TarjetaPanel } from './PiezasAnalitica';
import { CLASE_BOTON_PRIMARIO, CLASE_BOTON_SECUNDARIO } from './estilosBoton';
import SelectorImpacto from './SelectorImpacto';
import FormularioServicioCampo from './FormularioServicioCampo';
import { BuscadorLista, FiltroLista } from '../FiltrosLista';
import { FilaDato } from '../DatosDetalle';
import { codigoQR, codigoTicket, idCorto, textoBuscableQR } from '../../utils/idCorto';
import { estaAbierto } from '../../utils/metricasTickets';
import { LIMITES_UBICACION, sanearTexto } from '../../utils/ubicacionQR';
import { ubicacionDeTicket } from '../../utils/ubicacionTicket';

const MIN_DESCRIPCION = 10;
const MAX_DESCRIPCION = 500;
const MAX_NOMBRE = 80;
const IMPACTO_INICIAL = 'Medio';
const MAXIMO_SUGERENCIAS = 5;

const TEXTOS = {
  es: {
    titulo: 'Nuevo ticket',
    descripcion: 'Registra una falla que detectaste. Indica dónde está: no necesitas escanear ninguna etiqueta.',
    dondeTitulo: '¿Dónde es el trabajo?', enSedes: 'En tus sedes', enCliente: 'En un cliente',
    ubicacionComo: 'Cómo indicar la ubicación', modoManual: 'Indicar ubicación', modoEtiqueta: 'Elegir etiqueta registrada',
    sede: 'Sede', piso: 'Piso', zona: 'Zona', equipo: 'Equipo o referencia', equipoAyuda: 'Opcional',
    phSede: 'Ej. Sede Principal', phPiso: 'Ej. Piso 2', phZona: 'Ej. Pasillo central', phEquipo: 'Ej. Lámpara del pasillo',
    especialidad: 'Especialidad que se necesita', especialidadAyuda: 'Opcional',
    sinEspecialidadOpcion: 'No lo sé: que la administración decida',
    activo: 'Etiqueta / activo', buscar: 'Buscar por activo, zona, sede o código…', limpiarBusqueda: 'Limpiar búsqueda',
    elegir: 'Selecciona un activo', sinCoincidencias: 'Sin coincidencias',
    impacto: 'Impacto', impactoAyuda: 'Solo la administración fija el impacto; quien reporta no lo elige.',
    impactos: { Bajo: 'Bajo', Medio: 'Medio', Alto: 'Alto', 'Crítico': 'Crítico' },
    detalleTarjeta: 'Datos del ticket', detalle: 'Qué ocurre', detalleAyuda: `Entre ${MIN_DESCRIPCION} y ${MAX_DESCRIPCION} caracteres.`,
    detallePlaceholder: 'Describe la falla: qué se ve, desde cuándo y si hay riesgo para las personas.',
    reportante: 'Reportado por', reportanteAyuda: 'Opcional. Por defecto, tu nombre.',
    enviar: 'Registrar ticket', enviando: 'Registrando…',
    ubicacion: 'Ubicación del ticket', pisoZona: 'Piso · zona', codigo: 'Etiqueta', ruteo: 'Asignación', sinEtiqueta: 'Sin etiqueta',
    ruteoEsp: (n) => `Especialidad ${n}: se asigna al técnico activo con menos carga.`,
    ruteoSin: 'Sin especialidad: quedará en la Bandeja abierta hasta asignarlo.',
    sinActivo: 'Elige un activo para ver su ubicación y cómo se asignará.',
    sinUbicacion: 'Indica sede, piso y zona para ver cómo se asignará el ticket.',
    activoConReporte: (codigo) => `Este activo ya tiene un ticket activo (${codigo}). No se pueden duplicar tickets.`,
    similares: (n, codigos) => `Ya hay ${n === 1 ? '1 ticket abierto' : `${n} tickets abiertos`} en esta ubicación (${codigos}). Si es la misma falla, no la repitas.`,
    sinRed: 'Sin conexión: el ticket se guardará en este dispositivo y se enviará solo al volver la red.',
    okTitulo: 'Ticket registrado', okDetalle: (ref) => `Referencia ${ref}. Ya aparece en la bandeja de tickets.`,
    encoladoTitulo: 'Ticket en cola', encoladoDetalle: (ref) => `Referencia ${ref}. Se enviará al recuperar la conexión.`,
    errorTitulo: 'No se pudo registrar', errorDetalle: 'Revisa tu conexión e inténtalo de nuevo.',
    duplicadoTitulo: 'Ya existe un ticket activo', duplicadoDetalle: 'Otra persona reportó este activo antes. Revisa la bandeja de tickets.',
    permisoTitulo: 'No se pudo registrar el ticket', permisoDetalle: 'Revisa los datos indicados o inicia sesión de nuevo.',
    otro: 'Registrar otro ticket', verBandeja: 'Ver bandeja',
  },
  en: {
    titulo: 'New ticket',
    descripcion: 'Log a fault you spotted. Say where it is: you do not need to scan any label.',
    dondeTitulo: 'Where is the work?', enSedes: 'At your sites', enCliente: 'At a client',
    ubicacionComo: 'How to give the location', modoManual: 'Enter location', modoEtiqueta: 'Pick a registered label',
    sede: 'Site', piso: 'Floor', zona: 'Zone', equipo: 'Equipment or reference', equipoAyuda: 'Optional',
    phSede: 'E.g. Main Site', phPiso: 'E.g. Floor 2', phZona: 'E.g. Central hallway', phEquipo: 'E.g. Hallway light',
    especialidad: 'Specialty needed', especialidadAyuda: 'Optional',
    sinEspecialidadOpcion: 'I don’t know: let the administration decide',
    activo: 'Label / asset', buscar: 'Search by asset, zone, site or code…', limpiarBusqueda: 'Clear search',
    elegir: 'Select an asset', sinCoincidencias: 'No matches',
    impacto: 'Impact', impactoAyuda: 'Only the administration sets the impact; the reporter does not choose it.',
    impactos: { Bajo: 'Low', Medio: 'Medium', Alto: 'High', 'Crítico': 'Critical' },
    detalleTarjeta: 'Ticket details', detalle: 'What is happening', detalleAyuda: `Between ${MIN_DESCRIPCION} and ${MAX_DESCRIPCION} characters.`,
    detallePlaceholder: 'Describe the fault: what you see, since when, and whether people are at risk.',
    reportante: 'Reported by', reportanteAyuda: 'Optional. Defaults to your name.',
    enviar: 'Submit ticket', enviando: 'Submitting…',
    ubicacion: 'Ticket location', pisoZona: 'Floor · zone', codigo: 'Label', ruteo: 'Assignment', sinEtiqueta: 'No label',
    ruteoEsp: (n) => `Specialty ${n}: assigned to the active technician with the lightest load.`,
    ruteoSin: 'No specialty: it will wait in the Open inbox until assigned.',
    sinActivo: 'Pick an asset to see its location and how it will be assigned.',
    sinUbicacion: 'Enter site, floor and zone to see how the ticket will be assigned.',
    activoConReporte: (codigo) => `This asset already has an active ticket (${codigo}). Duplicates are not allowed.`,
    similares: (n, codigos) => `There ${n === 1 ? 'is 1 open ticket' : `are ${n} open tickets`} at this location (${codigos}). If it is the same fault, do not repeat it.`,
    sinRed: 'Offline: the ticket will be saved on this device and sent automatically when the network returns.',
    okTitulo: 'Ticket submitted', okDetalle: (ref) => `Reference ${ref}. It now shows in the ticket inbox.`,
    encoladoTitulo: 'Ticket queued', encoladoDetalle: (ref) => `Reference ${ref}. It will be sent when the connection returns.`,
    errorTitulo: 'Could not submit', errorDetalle: 'Check your connection and try again.',
    duplicadoTitulo: 'An active ticket already exists', duplicadoDetalle: 'Someone reported this asset first. Check the ticket inbox.',
    permisoTitulo: 'The ticket could not be submitted', permisoDetalle: 'Check the details entered or sign in again.',
    otro: 'Submit another ticket', verBandeja: 'View inbox',
  },
};

const normalizar = (texto) => String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Campo de texto con las ubicaciones ya conocidas como atajos (chips de Fixent, sin controles nativos).
function CampoUbicacion({ id, etiqueta, ayuda, valor, onChange, sugerencias, maximo, placeholder, deshabilitado }) {
  const actual = normalizar(valor);
  const visibles = sugerencias
    .filter((s) => normalizar(s) !== actual && (!actual || normalizar(s).includes(actual)))
    .slice(0, MAXIMO_SUGERENCIAS);
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
        {etiqueta}{ayuda && <span className="font-semibold normal-case tracking-normal text-slate-400"> · {ayuda}</span>}
      </label>
      <input
        id={id}
        type="text"
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        maxLength={maximo}
        placeholder={placeholder}
        disabled={deshabilitado}
        autoComplete="off"
        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500"
      />
      {visibles.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {visibles.map((sugerencia) => (
            <button
              key={sugerencia}
              type="button"
              onClick={() => onChange(sugerencia)}
              className="max-w-full fx-texto rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-600 transition-colors hover:border-cyan-300 hover:bg-cyan-50 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
            >
              {sugerencia}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const unicos = (lista) => [...new Set(lista.filter(Boolean))].sort((a, b) => a.localeCompare(b));

export default function SeccionNuevoReporte({
  idioma, isOffline, idCuenta, uid, nombreOperador, ubicaciones, tickets, especialidades = [], tecnicos = [], esAdmin = false,
  serviciosEnCampo = false, irASeccion, onNotificar,
}) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const [modo, setModo] = useState('manual'); // 'manual' | 'etiqueta'
  // Con «Servicios en campo» activado, la administración elige primero dónde es el trabajo (RD-085).
  const [donde, setDonde] = useState('sedes'); // 'sedes' | 'cliente'
  const puedeServicio = esAdmin && serviciosEnCampo;
  const enCliente = puedeServicio && donde === 'cliente';
  const [sede, setSede] = useState('');
  const [piso, setPiso] = useState('');
  const [zona, setZona] = useState('');
  const [equipo, setEquipo] = useState('');
  const [idEspecialidad, setIdEspecialidad] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [idQR, setIdQR] = useState('');
  const [impacto, setImpacto] = useState(IMPACTO_INICIAL);
  const [descripcion, setDescripcion] = useState('');
  const [reportante, setReportante] = useState(nombreOperador ?? '');
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(null); // { tipo: 'ok' | 'encolado' | 'error' | 'duplicado' | 'permiso', referencia }

  const manual = modo === 'manual';
  const especialidadesActivas = especialidades.filter((esp) => (esp.estado || 'Activa') === 'Activa');
  const especialidadElegida = especialidadesActivas.find((esp) => esp.id === idEspecialidad) ?? null;

  // Atajos: las ubicaciones ya conocidas (etiquetas registradas y tickets sin etiqueta anteriores).
  const conocidas = useMemo(() => [
    ...ubicaciones.map((u) => ({ Sede: u.Sede, Piso: u.Piso, Zona: u.Zona })),
    ...tickets.map((x) => x.Ubicacion_Manual).filter(Boolean),
  ], [ubicaciones, tickets]);
  const coincide = (valor, referencia) => !normalizar(valor) || normalizar(valor) === normalizar(referencia);
  const sugerenciasSede = useMemo(() => unicos(conocidas.map((u) => u.Sede)), [conocidas]);
  const sugerenciasPiso = unicos(conocidas.filter((u) => coincide(sede, u.Sede)).map((u) => u.Piso));
  const sugerenciasZona = unicos(conocidas.filter((u) => coincide(sede, u.Sede) && coincide(piso, u.Piso)).map((u) => u.Zona));

  const sedeLimpia = sanearTexto(sede, LIMITES_UBICACION.Sede);
  const pisoLimpio = sanearTexto(piso, LIMITES_UBICACION.Piso);
  const zonaLimpia = sanearTexto(zona, LIMITES_UBICACION.Zona);
  const equipoLimpio = sanearTexto(equipo, LIMITES_UBICACION.Equipo);
  const ubicacionManualCompleta = Boolean(sedeLimpia && pisoLimpio && zonaLimpia);

  // Aviso (no bloqueo) de posible duplicado: sin etiqueta no hay cerrojo, pero se evita repetir la falla.
  const similares = useMemo(() => {
    if (!manual || !ubicacionManualCompleta) return [];
    return tickets.filter((x) => {
      if (!estaAbierto(x)) return false;
      const u = ubicacionDeTicket(x, ubicaciones);
      return u && normalizar(u.Sede) === normalizar(sedeLimpia) && normalizar(u.Piso) === normalizar(pisoLimpio) && normalizar(u.Zona) === normalizar(zonaLimpia);
    });
  }, [manual, ubicacionManualCompleta, tickets, ubicaciones, sedeLimpia, pisoLimpio, zonaLimpia]);

  const termino = normalizar(busqueda);
  const filtradas = [...ubicaciones]
    .sort((a, b) => (a.Numero ?? Infinity) - (b.Numero ?? Infinity))
    .filter((u) => !termino || normalizar(`${u.Equipo} ${u.Zona} ${u.Piso} ${u.Sede} ${textoBuscableQR(u)}`).includes(termino));
  const elegida = ubicaciones.find((u) => u.id === idQR) ?? null;
  const reporteActivo = elegida ? tickets.find((x) => x.ID_QR === elegida.id && estaAbierto(x)) : null;
  const descripcionLimpia = descripcion.trim();
  const descripcionValida = descripcionLimpia.length >= MIN_DESCRIPCION && descripcionLimpia.length <= MAX_DESCRIPCION;
  const valido = descripcionValida && (manual ? ubicacionManualCompleta : Boolean(elegida) && !reporteActivo);

  const reiniciar = () => {
    setSede(''); setPiso(''); setZona(''); setEquipo(''); setIdEspecialidad('');
    setIdQR(''); setDescripcion(''); setImpacto(IMPACTO_INICIAL); setBusqueda(''); setResultado(null);
  };

  const enviar = async (evento) => {
    evento.preventDefault();
    if (!valido || enviando || !idCuenta) return;
    setEnviando(true);

    // RN-102: UUID en el cliente. El impacto lo fija solo la administración; el resto de roles reporta «Medio»
    // (las reglas del servidor lo exigen igual).
    const idTicket = uuidv4();
    const nombreLimpio = reportante.trim().slice(0, MAX_NOMBRE);
    const base = {
      ID_Ticket: idTicket,
      Estado: 'Abierto',
      Impacto: esAdmin ? impacto : IMPACTO_INICIAL,
      Descripcion: descripcionLimpia,
      Origen: 'MANUAL',
      idCuenta,
      Creado_En: serverTimestamp(),
      ...(nombreLimpio ? { Reportante_Nombre: nombreLimpio } : {}),
    };
    const lote = writeBatch(db);
    if (manual) {
      // Sin etiqueta no hay cerrojo RN-101: la ubicación queda en el propio ticket.
      lote.set(doc(db, COLECCIONES.TICKETS, idTicket), {
        ...base,
        Titulo_Autogenerado: `${equipoLimpio ? `${equipoLimpio} · ` : ''}${zonaLimpia} · ${sedeLimpia}`.slice(0, 200),
        Ubicacion_Manual: { Sede: sedeLimpia, Piso: pisoLimpio, Zona: zonaLimpia, ...(equipoLimpio ? { Equipo: equipoLimpio } : {}) },
        ...(especialidadElegida ? { ID_Categoria_Falla: especialidadElegida.id, Categoria_Nombre: especialidadElegida.nombre } : {}),
      });
    } else {
      // RN-101: ticket y cerrojo del activo en el mismo lote atómico; las reglas rechazan el lote
      // si ya hay un ticket activo para esa etiqueta.
      lote.set(doc(db, COLECCIONES.TICKETS, idTicket), {
        ...base,
        Titulo_Autogenerado: `${elegida.Equipo} · ${elegida.Zona} · ${elegida.Sede}`.slice(0, 200),
        ID_QR: elegida.id,
        ...(elegida.ID_Especialidad ? { ID_Categoria_Falla: elegida.ID_Especialidad, Categoria_Nombre: elegida.Especialidad_Nombre } : {}),
      });
      lote.set(doc(db, COLECCIONES.TICKETS_ACTIVOS, elegida.id), { ID_QR: elegida.id, ID_Ticket: idTicket, idCuenta, Creado_En: serverTimestamp() });
    }

    const referencia = idCorto('TK', idTicket);
    const confirmacion = lote.commit();
    try {
      if (isOffline) {
        confirmacion.catch((error) => console.error('[Fixent][Nuevo ticket] Falló la sincronización diferida:', error));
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
      console.error('[Fixent][Nuevo ticket] No se pudo registrar:', error);
      if (error.code === 'permission-denied') setResultado({ tipo: manual ? 'permiso' : 'duplicado' });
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
      duplicado: { icono: AlertTriangle, clase: 'border-amber-200 bg-amber-50 text-amber-800', titulo: t.duplicadoTitulo, detalle: t.duplicadoDetalle },
      permiso: { icono: AlertTriangle, clase: 'border-rose-200 bg-rose-50 text-rose-800', titulo: t.permisoTitulo, detalle: t.permisoDetalle },
    }[resultado.tipo]
  );
  const terminado = resultado && (resultado.tipo === 'ok' || resultado.tipo === 'encolado');

  const resumenEspecialidad = manual ? especialidadElegida?.nombre : elegida?.Especialidad_Nombre;
  const claseModo = (activo) => `flex flex-1 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-bold transition-colors ${activo ? 'border-cyan-500 bg-cyan-50 text-cyan-700' : 'border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-300'}`;

  return (
    <div className="flex flex-1 flex-col space-y-4">
      <EncabezadoSeccion titulo={t.titulo} descripcion={t.descripcion} />

      {puedeServicio && (
        <TarjetaPanel titulo={t.dondeTitulo}>
          <div role="group" aria-label={t.dondeTitulo} className="flex gap-2">
            <button type="button" onClick={() => setDonde('sedes')} aria-pressed={!enCliente} className={claseModo(!enCliente)}>
              <Building2 className="h-4 w-4" aria-hidden="true" /> {t.enSedes}
            </button>
            <button type="button" onClick={() => setDonde('cliente')} aria-pressed={enCliente} className={claseModo(enCliente)}>
              <Truck className="h-4 w-4" aria-hidden="true" /> {t.enCliente}
            </button>
          </div>
        </TarjetaPanel>
      )}

      {enCliente ? (
        <FormularioServicioCampo
          idioma={idioma}
          isOffline={isOffline}
          idCuenta={idCuenta}
          uid={uid}
          nombreOperador={nombreOperador}
          especialidades={especialidades}
          tecnicos={tecnicos}
          irASeccion={irASeccion}
          onNotificar={onNotificar}
        />
      ) : (
      <form onSubmit={enviar} className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <TarjetaPanel titulo={t.detalleTarjeta} className="lg:col-span-2">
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
                <div role="group" aria-label={t.ubicacionComo} className="flex gap-2">
                  <button type="button" onClick={() => setModo('manual')} aria-pressed={manual} className={claseModo(manual)}>
                    <MapPin className="h-4 w-4" aria-hidden="true" /> {t.modoManual}
                  </button>
                  <button type="button" onClick={() => setModo('etiqueta')} aria-pressed={!manual} disabled={ubicaciones.length === 0} className={`${claseModo(!manual)} disabled:pointer-events-none disabled:opacity-50`}>
                    <QrCode className="h-4 w-4" aria-hidden="true" /> {t.modoEtiqueta}
                  </button>
                </div>

                {manual ? (
                  <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <CampoUbicacion id="nuevo-sede" etiqueta={t.sede} valor={sede} onChange={setSede} sugerencias={sugerenciasSede} maximo={LIMITES_UBICACION.Sede} placeholder={t.phSede} />
                      <CampoUbicacion id="nuevo-piso" etiqueta={t.piso} valor={piso} onChange={setPiso} sugerencias={sugerenciasPiso} maximo={LIMITES_UBICACION.Piso} placeholder={t.phPiso} />
                      <CampoUbicacion id="nuevo-zona" etiqueta={t.zona} valor={zona} onChange={setZona} sugerencias={sugerenciasZona} maximo={LIMITES_UBICACION.Zona} placeholder={t.phZona} />
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <CampoUbicacion id="nuevo-equipo" etiqueta={t.equipo} ayuda={t.equipoAyuda} valor={equipo} onChange={setEquipo} sugerencias={[]} maximo={LIMITES_UBICACION.Equipo} placeholder={t.phEquipo} />
                      <FiltroLista
                        etiqueta={`${t.especialidad} · ${t.especialidadAyuda}`}
                        valor={idEspecialidad}
                        onChange={setIdEspecialidad}
                        opciones={[{ valor: '', etiqueta: t.sinEspecialidadOpcion }, ...especialidadesActivas.map((esp) => ({ valor: esp.id, etiqueta: esp.nombre }))]}
                      />
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    <BuscadorLista valor={busqueda} onChange={setBusqueda} placeholder={t.buscar} textoLimpiar={t.limpiarBusqueda} />
                    <FiltroLista
                      etiqueta={t.activo}
                      valor={idQR}
                      onChange={setIdQR}
                      opciones={[
                        { valor: '', etiqueta: filtradas.length === 0 ? t.sinCoincidencias : t.elegir },
                        ...filtradas.map((u) => ({ valor: u.id, etiqueta: `${codigoQR(u)} · ${u.Equipo} · ${u.Piso}` })),
                      ]}
                    />
                  </div>
                )}

                {esAdmin && (
                  <SelectorImpacto valor={impacto} onChange={setImpacto} titulo={t.impacto} ayuda={t.impactoAyuda} etiquetas={t.impactos} />
                )}

                <div>
                  <div className="mb-1 flex items-baseline justify-between px-1">
                    <label htmlFor="nuevo-detalle" className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.detalle} <span className="font-semibold normal-case tracking-normal text-slate-400">· {t.detalleAyuda}</span></label>
                    <span className={`text-xs font-semibold tabular-nums ${descripcionLimpia.length > MAX_DESCRIPCION ? 'text-rose-600' : 'text-slate-500'}`}>{descripcionLimpia.length}/{MAX_DESCRIPCION}</span>
                  </div>
                  <textarea
                    id="nuevo-detalle"
                    rows={2}
                    value={descripcion}
                    onChange={(e) => setDescripcion(e.target.value)}
                    maxLength={MAX_DESCRIPCION + 50}
                    placeholder={t.detallePlaceholder}
                    className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label htmlFor="nuevo-reportante" className="mb-1 block px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.reportante} <span className="font-semibold normal-case tracking-normal text-slate-400">· {t.reportanteAyuda}</span></label>
                  <input
                    id="nuevo-reportante"
                    type="text"
                    value={reportante}
                    onChange={(e) => setReportante(e.target.value)}
                    maxLength={MAX_NOMBRE}
                    autoComplete="off"
                    className="w-full rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500/50"
                  />
                </div>

                {similares.length > 0 && (
                  <p role="status" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {t.similares(similares.length, similares.slice(0, 3).map(codigoTicket).join(', '))}
                  </p>
                )}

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

        <TarjetaPanel titulo={t.ubicacion} className="self-start">
          {manual ? (
            !ubicacionManualCompleta ? (
              <div className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
                <MapPin className="h-5 w-5 text-slate-400" aria-hidden="true" />
                <p className="max-w-xs text-sm font-medium text-slate-500">{t.sinUbicacion}</p>
              </div>
            ) : (
              <div className="space-y-3">
                <dl className="divide-y divide-slate-100 rounded-xl border border-slate-100 px-4">
                  {equipoLimpio && <FilaDato etiqueta={t.equipo}>{equipoLimpio}</FilaDato>}
                  <FilaDato etiqueta={t.sede}>{sedeLimpia}</FilaDato>
                  <FilaDato etiqueta={t.pisoZona}>{`${pisoLimpio} · ${zonaLimpia}`}</FilaDato>
                  <FilaDato etiqueta={t.codigo}>{t.sinEtiqueta}</FilaDato>
                </dl>
                <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold leading-relaxed text-slate-600">
                  <span className="font-bold uppercase tracking-wider text-cyan-700">{t.ruteo}: </span>
                  {resumenEspecialidad ? t.ruteoEsp(resumenEspecialidad) : t.ruteoSin}
                </p>
              </div>
            )
          ) : !elegida ? (
            <div className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
              <MapPin className="h-5 w-5 text-slate-400" aria-hidden="true" />
              <p className="max-w-xs text-sm font-medium text-slate-500">{t.sinActivo}</p>
            </div>
          ) : (
            <div className="space-y-3">
              <dl className="divide-y divide-slate-100 rounded-xl border border-slate-100 px-4">
                <FilaDato etiqueta={t.activo}>{elegida.Equipo}</FilaDato>
                <FilaDato etiqueta={t.sede}>{elegida.Sede}</FilaDato>
                <FilaDato etiqueta={t.pisoZona}>{`${elegida.Piso} · ${elegida.Zona}`}</FilaDato>
                <FilaDato etiqueta={t.codigo}>{codigoQR(elegida)}</FilaDato>
              </dl>
              <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold leading-relaxed text-slate-600">
                <span className="font-bold uppercase tracking-wider text-cyan-700">{t.ruteo}: </span>
                {resumenEspecialidad ? t.ruteoEsp(resumenEspecialidad) : t.ruteoSin}
              </p>
              {reporteActivo && !terminado && (
                <p role="alert" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {t.activoConReporte(codigoTicket(reporteActivo))}
                </p>
              )}
            </div>
          )}
        </TarjetaPanel>
      </form>
      )}
    </div>
  );
}
