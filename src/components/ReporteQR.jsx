import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';
import { AlertTriangle, CheckCircle2, Clock, Loader2, MapPin, SearchX, WifiOff } from 'lucide-react';
import { db, COLECCIONES, conLimiteDeTiempo } from '../firebase';
import MarcaFixent from './MarcaFixent';
import { useEstadoRed } from '../hooks/useEstadoRed';
import { idCorto } from '../utils/idCorto';

const MIN_DESCRIPCION = 10;
const MAX_DESCRIPCION = 500;
const MAX_NOMBRE = 80;
const MAX_ID_QR = 36;

// El impacto no lo elige quien reporta (si no, todo sería «Crítico»): la administración lo ajusta después.
const IMPACTO_INICIAL = 'Medio';

const TEXTOS = {
  es: {
    titulo: 'Reportar una incidencia',
    ubicacion: 'Ubicación escaneada',
    descripcion: 'Describe la falla',
    descripcionAyuda: `Mínimo ${MIN_DESCRIPCION} caracteres. Indica qué ocurre y desde cuándo.`,
    nombre: 'Tu nombre (opcional)',
    enviar: 'Enviar reporte',
    enviando: 'Enviando...',
    cargando: 'Resolviendo etiqueta...',
    noEncontrado: 'Etiqueta no reconocida',
    noEncontradoDetalle: 'Este código QR no está registrado o fue desactivado. Informa a tu administrador.',
    errorCarga: 'No se pudo leer la etiqueta',
    errorCargaDetalle: 'Revisa tu conexión. La primera lectura de una etiqueta requiere red.',
    duplicadoTitulo: 'Este daño ya fue reportado',
    duplicadoDetalle: 'Este daño ya fue reportado y está siendo atendido.',
    enviadoTitulo: 'Reporte recibido',
    enviadoDetalle: 'El equipo de mantenimiento fue notificado. Referencia:',
    encoladoTitulo: 'Reporte guardado en el dispositivo',
    encoladoDetalle: 'Se enviará automáticamente al recuperar la conexión. Mantén esta página abierta hasta ver la confirmación. Referencia:',
    sinRed: 'Sin conexión: el reporte se guardará y se enviará al recuperar la red.',
    errorEnvio: 'No se pudo enviar el reporte. Inténtalo de nuevo.',
    holding: 'Nexus Dynamics · Fixent',
  },
  en: {
    titulo: 'Report an incident',
    ubicacion: 'Scanned location',
    descripcion: 'Describe the failure',
    descripcionAyuda: `Minimum ${MIN_DESCRIPCION} characters. Say what is happening and since when.`,
    nombre: 'Your name (optional)',
    enviar: 'Submit report',
    enviando: 'Submitting...',
    cargando: 'Resolving label...',
    noEncontrado: 'Unrecognized label',
    noEncontradoDetalle: 'This QR code is not registered or was deactivated. Tell your administrator.',
    errorCarga: 'The label could not be read',
    errorCargaDetalle: 'Check your connection. The first read of a label requires network access.',
    duplicadoTitulo: 'This damage was already reported',
    duplicadoDetalle: 'This damage has already been reported and is being handled.',
    enviadoTitulo: 'Report received',
    enviadoDetalle: 'The maintenance team has been notified. Reference:',
    encoladoTitulo: 'Report saved on this device',
    encoladoDetalle: 'It will be sent automatically when the connection returns. Keep this page open until you see the confirmation. Reference:',
    sinRed: 'Offline: the report will be saved and sent when the network returns.',
    errorEnvio: 'The report could not be sent. Try again.',
    holding: 'Nexus Dynamics · Fixent',
  },
};

const idiomaGuardado = () => {
  try {
    return localStorage.getItem('fixent_idioma') === 'en' ? 'en' : 'es';
  } catch (error) {
    console.error('[Fixent][Reporte] No se pudo leer el idioma guardado:', error);
    return 'es';
  }
};

const Tarjeta = ({ icono: Icono, tono, titulo, detalle, children }) => (
  <div className="flex flex-col items-center text-center gap-3 py-6">
    <div className={`h-14 w-14 rounded-full flex items-center justify-center ${tono}`}>
      <Icono className="h-7 w-7" />
    </div>
    <h2 className="text-xl font-bold text-slate-900">{titulo}</h2>
    <p className="text-sm font-medium text-slate-600 max-w-xs">{detalle}</p>
    {children}
  </div>
);

export default function ReporteQR() {
  const { idQR = '' } = useParams();
  const { isOffline } = useEstadoRed();
  const idioma = idiomaGuardado();
  const t = TEXTOS[idioma];

  // fase: cargando | listo | noEncontrado | errorCarga | duplicado | enviado | encolado
  const [fase, setFase] = useState('cargando');
  const [ubicacion, setUbicacion] = useState(null);
  const [referencia, setReferencia] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [nombre, setNombre] = useState('');

  // Evita actualizar el estado si la persona cierra la página mientras el reporte sincroniza.
  const montadoRef = useRef(true);
  useEffect(() => {
    montadoRef.current = true;
    return () => { montadoRef.current = false; };
  }, []);

  useEffect(() => {
    let cancelado = false;

    const resolverEtiqueta = async () => {
      if (!idQR || idQR.length > MAX_ID_QR) {
        setFase('noEncontrado');
        return;
      }

      try {
        const snap = await getDoc(doc(db, COLECCIONES.UBICACIONES_QR, idQR));
        if (cancelado) return;

        if (!snap.exists() || snap.data().Estado_Configuracion !== true) {
          setFase('noEncontrado');
          return;
        }
        setUbicacion(snap.data());

        // RN-101: si ya hay un ticket activo para esta etiqueta, se bloquea el reporte.
        // Si no se puede consultar (sin caché y sin red), las reglas del servidor deciden.
        try {
          const bloqueo = await getDoc(doc(db, COLECCIONES.TICKETS_ACTIVOS, idQR));
          if (!cancelado) setFase(bloqueo.exists() ? 'duplicado' : 'listo');
        } catch (error) {
          console.error('[Fixent][Reporte] No se pudo verificar el ticket activo:', error);
          if (!cancelado) setFase('listo');
        }
      } catch (error) {
        console.error('[Fixent][Reporte] No se pudo resolver la etiqueta:', error);
        if (!cancelado) setFase('errorCarga');
      }
    };

    resolverEtiqueta();
    return () => { cancelado = true; };
  }, [idQR]);

  const descripcionLimpia = descripcion.trim();
  const formularioValido = descripcionLimpia.length >= MIN_DESCRIPCION && descripcionLimpia.length <= MAX_DESCRIPCION;

  const seguirSincronizacion = (confirmacion) => {
    confirmacion.then(() => {
      if (montadoRef.current) setFase('enviado');
    }).catch((error) => {
      console.error('[Fixent][Reporte] Falló la sincronización diferida del reporte:', error);
      if (!montadoRef.current) return;
      if (error.code === 'permission-denied') {
        setFase('duplicado');
      } else {
        setErrorEnvio(t.errorEnvio);
        setFase('listo');
      }
    });
  };

  const enviarReporte = async (evento) => {
    evento.preventDefault();
    if (!formularioValido || enviando || !ubicacion) return;

    setEnviando(true);
    setErrorEnvio('');

    // RN-102: UUID generado en el cliente para sincronizar sin colisiones tras operar offline.
    const idTicket = uuidv4();
    const nombreLimpio = nombre.trim().slice(0, MAX_NOMBRE);

    const ticket = {
      ID_Ticket: idTicket,
      Titulo_Autogenerado: `${ubicacion.Equipo} · ${ubicacion.Zona} · ${ubicacion.Sede}`.slice(0, 200),
      Estado: 'Abierto',
      // El impacto lo decide la administración, no quien reporta: todo reporte nace «Medio».
      Impacto: IMPACTO_INICIAL,
      ID_QR: idQR,
      Descripcion: descripcionLimpia,
      Origen: 'QR_PUBLICO',
      idCuenta: ubicacion.idCuenta,
      // RN-201: el ticket nace clasificado con la especialidad de la etiqueta (si la tiene);
      // las reglas del servidor exigen que coincida exactamente con la de la etiqueta.
      ...(ubicacion.ID_Especialidad
        ? { ID_Categoria_Falla: ubicacion.ID_Especialidad, Categoria_Nombre: ubicacion.Especialidad_Nombre }
        : {}),
      // RN-401: la marca de tiempo la fija el servidor, no el reloj del dispositivo.
      Creado_En: serverTimestamp(),
      ...(nombreLimpio ? { Reportante_Nombre: nombreLimpio } : {}),
    };

    // El ticket y su cerrojo se escriben juntos: las reglas rechazan el lote si ya existe un
    // ticket activo para la etiqueta (RN-101), incluso ante dos reportes simultáneos.
    const lote = writeBatch(db);
    lote.set(doc(db, COLECCIONES.TICKETS, idTicket), ticket);
    lote.set(doc(db, COLECCIONES.TICKETS_ACTIVOS, idQR), {
      ID_QR: idQR,
      ID_Ticket: idTicket,
      idCuenta: ubicacion.idCuenta,
      Creado_En: serverTimestamp(),
    });

    const referenciaCorta = idCorto('TK', idTicket);
    const confirmacion = lote.commit();

    try {
      if (isOffline) {
        // Offline-First: la escritura queda en la caché local y se sincroniza sola.
        // Al sincronizar, el servidor decide: confirma el envío o, si otra persona reportó
        // antes el mismo daño (RN-101), lo rechaza y se informa a quien reportó.
        seguirSincronizacion(confirmacion);
        setReferencia(referenciaCorta);
        setFase('encolado');
        return;
      }

      await conLimiteDeTiempo(confirmacion);
      setReferencia(referenciaCorta);
      setFase('enviado');
    } catch (error) {
      console.error('[Fixent][Reporte] Envío de reporte fallido:', error);
      if (error.code === 'permission-denied') {
        setFase('duplicado');
      } else if (error.code === 'tiempo-agotado') {
        // Conexión inestable: el SDK conserva la escritura y la reintenta por su cuenta.
        seguirSincronizacion(confirmacion);
        setReferencia(referenciaCorta);
        setFase('encolado');
      } else {
        setErrorEnvio(t.errorEnvio);
      }
    } finally {
      setEnviando(false);
    }
  };

  const claseCampo = 'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-medium text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-600/30';

  return (
    <main className="min-h-screen bg-[#F8FAFC] px-4 py-6 sm:py-10 font-sans">
      <div className="mx-auto w-full max-w-md">
        <header className="flex items-center justify-center mb-6">
          <MarcaFixent tono="claro" tamano="grande" />
        </header>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/40">
          {fase === 'cargando' && (
            <Tarjeta icono={Loader2} tono="bg-cyan-50 text-cyan-600" titulo={t.cargando} detalle="" />
          )}
          {fase === 'noEncontrado' && (
            <Tarjeta icono={SearchX} tono="bg-slate-100 text-slate-500" titulo={t.noEncontrado} detalle={t.noEncontradoDetalle} />
          )}
          {fase === 'errorCarga' && (
            <Tarjeta icono={WifiOff} tono="bg-amber-50 text-amber-600" titulo={t.errorCarga} detalle={t.errorCargaDetalle} />
          )}
          {fase === 'duplicado' && (
            <div role="alertdialog" aria-label={t.duplicadoTitulo}>
              <Tarjeta icono={AlertTriangle} tono="bg-amber-50 text-amber-600" titulo={t.duplicadoTitulo} detalle={t.duplicadoDetalle} />
            </div>
          )}
          {fase === 'enviado' && (
            <Tarjeta icono={CheckCircle2} tono="bg-emerald-50 text-emerald-600" titulo={t.enviadoTitulo} detalle={`${t.enviadoDetalle} ${referencia}`} />
          )}
          {fase === 'encolado' && (
            <Tarjeta icono={Clock} tono="bg-cyan-50 text-cyan-600" titulo={t.encoladoTitulo} detalle={`${t.encoladoDetalle} ${referencia}`} />
          )}

          {fase === 'listo' && ubicacion && (
            <form onSubmit={enviarReporte} className="space-y-5">
              <div>
                <h1 className="text-xl font-bold text-slate-900">{t.titulo}</h1>
                <div className="mt-3 flex gap-3 rounded-xl border border-cyan-100 bg-cyan-50 p-3 text-cyan-900">
                  <MapPin className="h-5 w-5 shrink-0 mt-0.5" />
                  <div className="text-sm font-semibold leading-snug">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-700">{t.ubicacion}</p>
                    <p>{ubicacion.Equipo}</p>
                    <p className="font-medium text-cyan-800">{ubicacion.Sede} · {ubicacion.Piso} · {ubicacion.Zona}</p>
                  </div>
                </div>
              </div>

              {isOffline && (
                <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-800">
                  <WifiOff className="h-4 w-4 shrink-0 mt-0.5" />
                  <p className="text-xs font-semibold leading-relaxed">{t.sinRed}</p>
                </div>
              )}

              <div>
                <label htmlFor="descripcion" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">{t.descripcion}</label>
                <textarea
                  id="descripcion"
                  rows={4}
                  maxLength={MAX_DESCRIPCION}
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  disabled={enviando}
                  className={claseCampo}
                />
                <p className="mt-1 flex justify-between text-xs font-medium text-slate-500">
                  <span>{t.descripcionAyuda}</span>
                  <span>{descripcionLimpia.length}/{MAX_DESCRIPCION}</span>
                </p>
              </div>

              <div>
                <label htmlFor="nombre" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">{t.nombre}</label>
                <input
                  id="nombre"
                  type="text"
                  maxLength={MAX_NOMBRE}
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  disabled={enviando}
                  className={claseCampo}
                />
              </div>

              {errorEnvio && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-700">{errorEnvio}</p>
              )}

              <button
                type="submit"
                disabled={!formularioValido || enviando}
                className="w-full rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 py-4 text-base font-bold text-white shadow-md transition-all active:scale-[0.98] disabled:opacity-50 disabled:grayscale"
              >
                {enviando ? t.enviando : t.enviar}
              </button>
            </form>
          )}
        </section>

        <p className="mt-6 text-center text-xs font-medium text-slate-400">{t.holding}</p>
      </div>
    </main>
  );
}
