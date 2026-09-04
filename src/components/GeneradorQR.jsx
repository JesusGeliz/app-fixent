import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { QrCode, Printer, PlusCircle, Building2, Layers, MapPin, Wrench, WifiOff, ShieldCheck, Clock, RotateCcw } from 'lucide-react';
import { db } from '../firebase';
import { doc, runTransaction } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';

// Límite de espera de la confirmación del servidor. Una escritura de Firestore no
// resuelve hasta que el servidor la reconoce, así que sin este techo el operario
// podría quedar ante un indicador de carga indefinido si la red se degrada.
const MS_LIMITE_ESCRITURA = 12000;

// RFC 4122 versión 4. Se valida antes de escribir porque la etiqueta se imprime en
// soporte físico: un identificador con entropía degradada sería irreversible.
const REGEX_UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// La presencia de caracteres de control es intencional: esta expresión es el
// saneador que los elimina de la entrada del operario.
// eslint-disable-next-line no-control-regex
const CARACTERES_CONTROL = /[\u0000-\u001F\u007F]/g;
const CARACTERES_INVALIDOS_ARCHIVO = /[<>:"/\\|?*]/g;

const MAX_HISTORIAL_SESION = 12;

// Metadatos de los campos de la jerarquía física. El icono y el límite viven junto
// a la clave de Firestore para que añadir un nivel sea una sola entrada.
const CAMPOS = {
  Sede: { icono: Building2, limite: 40 },
  Piso: { icono: Layers, limite: 40 },
  Zona: { icono: MapPin, limite: 60 },
  Equipo: { icono: Wrench, limite: 80 },
};

const CLAVES_JERARQUIA = Object.keys(CAMPOS);
const ESTADO_INICIAL = { Sede: '', Piso: '', Zona: '', Equipo: '' };

// Diccionario del módulo. Centralizarlo evita ternarios de idioma repartidos por el
// JSX y permite añadir locales sin tocar la maquetación.
const TEXTOS = {
  es: {
    titulo: 'Aprovisionamiento de Códigos QR',
    subtitulo: 'Registre los datos de la ubicación o activo para generar su etiqueta de identificación física.',
    formulario: 'Jerarquía de la Ubicación',
    formularioAyuda: 'Los cuatro niveles son obligatorios: definen el ruteo del ticket.',
    campos: {
      Sede: { etiqueta: 'Sede', placeholder: 'Ej. Sede Principal' },
      Piso: { etiqueta: 'Piso', placeholder: 'Ej. Piso 1' },
      Zona: { etiqueta: 'Zona', placeholder: 'Ej. Cuarto de Máquinas' },
      Equipo: { etiqueta: 'Activo / Ubicación', placeholder: 'Ej. Bomba de Agua 1, Pasillo Principal, Pared Norte' },
    },
    generar: 'Guardar y Generar QR',
    generando: 'Confirmando registro en la nube...',
    sinRedTitulo: 'Modo Lectura activo',
    sinRedDetalle: 'El aprovisionamiento requiere conexión: la etiqueta debe quedar registrada en la nube antes de imprimirse.',
    sinRedBoton: 'Esperando conexión...',
    loteAyuda: 'Se conserva Sede, Piso y Zona para aprovisionar varias etiquetas de la misma área.',
    previaVacia: 'Complete la jerarquía para generar la etiqueta imprimible.',
    previaTitulo: 'Etiqueta Física',
    imprimir: 'Imprimir Etiqueta',
    nuevo: 'Nuevo Código',
    registrado: 'Registrado en la nube',
    historialTitulo: 'Aprovisionados en esta sesión',
    historialAyuda: 'Seleccione una etiqueta para volver a imprimirla sin registrar un duplicado.',
    reimprimir: 'Reimprimir',
    okTitulo: 'QR Aprovisionado',
    okMensaje: (id) => `La ubicación quedó confirmada en la nube con el identificador ${id}.`,
    errorTitulo: 'Fallo de Aprovisionamiento',
    errores: {
      entropia: 'No se pudo generar un identificador seguro en este dispositivo. La etiqueta no fue registrada.',
      colision: 'El identificador generado ya existe en la base de datos. No se registró nada; vuelva a intentarlo.',
      tiempo: 'El servidor no confirmó el registro. La etiqueta no se imprimió para evitar un código sin respaldo.',
      permisos: 'Su cuenta no tiene permisos para aprovisionar ubicaciones.',
      red: 'Sin comunicación con la base de datos. Verifique su conexión e intente de nuevo.',
      generico: 'No se pudo completar el aprovisionamiento. La etiqueta no fue registrada.',
    },
  },
  en: {
    titulo: 'QR Code Provisioning',
    subtitulo: 'Register the location or asset details to generate its physical identification label.',
    formulario: 'Location Hierarchy',
    formularioAyuda: 'All four levels are mandatory: they define the ticket routing.',
    campos: {
      Sede: { etiqueta: 'Site', placeholder: 'E.g. Main Site' },
      Piso: { etiqueta: 'Floor', placeholder: 'E.g. Floor 1' },
      Zona: { etiqueta: 'Zone', placeholder: 'E.g. Machine Room' },
      Equipo: { etiqueta: 'Asset / Location', placeholder: 'E.g. Water Pump 1, Main Hallway, North Wall' },
    },
    generar: 'Save and Generate QR',
    generando: 'Confirming cloud registration...',
    sinRedTitulo: 'Read-only Mode active',
    sinRedDetalle: 'Provisioning requires a connection: the label must be registered in the cloud before printing.',
    sinRedBoton: 'Waiting for connection...',
    loteAyuda: 'Site, Floor and Zone are kept so you can provision several labels for the same area.',
    previaVacia: 'Complete the hierarchy to generate the printable label.',
    previaTitulo: 'Physical Label',
    imprimir: 'Print Label',
    nuevo: 'New Code',
    registrado: 'Registered in the cloud',
    historialTitulo: 'Provisioned in this session',
    historialAyuda: 'Select a label to print it again without registering a duplicate.',
    reimprimir: 'Reprint',
    okTitulo: 'QR Provisioned',
    okMensaje: (id) => `The location was confirmed in the cloud with identifier ${id}.`,
    errorTitulo: 'Provisioning Failure',
    errores: {
      entropia: 'A secure identifier could not be generated on this device. The label was not registered.',
      colision: 'The generated identifier already exists in the database. Nothing was saved; please retry.',
      tiempo: 'The server did not confirm the registration. The label was not printed to avoid an unbacked code.',
      permisos: 'Your account is not allowed to provision locations.',
      red: 'No communication with the database. Check your connection and try again.',
      generico: 'The provisioning could not be completed. The label was not registered.',
    },
  },
};

const CLASE_ETIQUETA = 'block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2';

// Normaliza la entrada del operario: elimina caracteres de control, colapsa espacios
// internos y acota la longitud para no desbordar la etiqueta impresa.
const sanearTexto = (valor, limite) =>
  valor.replace(CARACTERES_CONTROL, '').replace(/\s+/g, ' ').trim().slice(0, limite);

const construirNombreArchivo = (etiqueta) =>
  `QR_Fixent_${etiqueta.Sede}_${etiqueta.Piso}_${etiqueta.Zona}_${etiqueta.Equipo}`
    .replace(CARACTERES_CONTROL, '')
    .replace(CARACTERES_INVALIDOS_ARCHIVO, '')
    .replace(/\s+/g, '_')
    .slice(0, 120);

const conLimiteDeTiempo = (promesa, ms) => {
  let temporizador;
  const limite = new Promise((_, rechazar) => {
    temporizador = setTimeout(() => rechazar(new Error('TIEMPO_AGOTADO')), ms);
  });
  return Promise.race([promesa, limite]).finally(() => clearTimeout(temporizador));
};

// Escritura de creación estricta: la transacción verifica que el identificador esté
// libre antes de escribir, de modo que un `set` nunca pueda sobrescribir una
// ubicación cuya etiqueta ya esté instalada físicamente.
const registrarUbicacion = (idQR, datos) =>
  runTransaction(db, async (transaccion) => {
    const referencia = doc(db, 'Ubicaciones_QR', idQR);
    const existente = await transaccion.get(referencia);

    if (existente.exists()) throw new Error('COLISION_ID');

    transaccion.set(referencia, datos);
  });

const claveDeError = (error) => {
  if (error.message === 'COLISION_ID') return 'colision';
  if (error.message === 'TIEMPO_AGOTADO') return 'tiempo';
  if (error.code === 'permission-denied') return 'permisos';
  if (error.code === 'unavailable' || error.code === 'failed-precondition') return 'red';
  return 'generico';
};

const CampoJerarquia = ({ clave, textos, valor, onChange, deshabilitado }) => {
  const { icono: Icono, limite } = CAMPOS[clave];

  return (
    <div>
      <label className={CLASE_ETIQUETA} htmlFor={`qr-${clave}`}>{textos.etiqueta}</label>
      <div className="group relative">
        <Icono className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-cyan-600" />
        <input
          id={`qr-${clave}`}
          type="text"
          required
          maxLength={limite}
          autoComplete="off"
          placeholder={textos.placeholder}
          value={valor}
          onChange={(e) => onChange(clave, e.target.value)}
          disabled={deshabilitado}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-11 pr-4 text-sm font-medium text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-60"
        />
      </div>
    </div>
  );
};

export default function GeneradorQR({ idioma = 'es', isOffline = false, onNotificar }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;

  const [ubicacion, setUbicacion] = useState(ESTADO_INICIAL);
  const [qrActual, setQrActual] = useState(null);
  const [historialSesion, setHistorialSesion] = useState([]);
  const [guardando, setGuardando] = useState(false);

  // Cerrojo sincrónico: `guardando` solo se refleja tras el siguiente render, por lo
  // que no protege de un doble envío disparado con la tecla Enter.
  const envioEnCursoRef = useRef(false);
  const montadoRef = useRef(true);
  const limpiarImpresionRef = useRef(null);

  useEffect(() => () => {
    montadoRef.current = false;
    // Si el operario abandona la sección con un diálogo de impresión abierto, el
    // listener de `afterprint` quedaría huérfano y el título del documento alterado.
    limpiarImpresionRef.current?.();
  }, []);

  const actualizarCampo = (clave, valor) =>
    setUbicacion((previo) => ({ ...previo, [clave]: valor.replace(CARACTERES_CONTROL, '') }));

  const jerarquiaSaneada = CLAVES_JERARQUIA.reduce((acumulado, clave) => {
    acumulado[clave] = sanearTexto(ubicacion[clave], CAMPOS[clave].limite);
    return acumulado;
  }, {});

  const jerarquiaCompleta = CLAVES_JERARQUIA.every((clave) => jerarquiaSaneada[clave].length > 0);

  const notificarError = (clave) =>
    onNotificar?.({
      tipo: 'alerta',
      titulo: { es: TEXTOS.es.errorTitulo, en: TEXTOS.en.errorTitulo },
      mensaje: { es: TEXTOS.es.errores[clave], en: TEXTOS.en.errores[clave] },
      tiempo: { es: 'Justo ahora', en: 'Just now' },
    });

  const handleGenerarQR = async (e) => {
    e.preventDefault();

    // Modo Lectura: sin red no se aprovisiona, para no imprimir etiquetas sin respaldo.
    if (isOffline || envioEnCursoRef.current || !jerarquiaCompleta) return;

    const idQR = uuidv4();

    // Integridad del identificador antes de tocar la base de datos.
    if (!REGEX_UUID_V4.test(idQR)) {
      notificarError('entropia');
      return;
    }

    envioEnCursoRef.current = true;
    setGuardando(true);

    try {
      await conLimiteDeTiempo(
        registrarUbicacion(idQR, { ID_QR: idQR, ...jerarquiaSaneada, Estado_Configuracion: true }),
        MS_LIMITE_ESCRITURA,
      );

      if (!montadoRef.current) return;

      const etiqueta = {
        id: idQR,
        url: `${window.location.origin}/reportar/${idQR}`,
        ...jerarquiaSaneada,
      };

      setQrActual(etiqueta);
      setHistorialSesion((previo) => [etiqueta, ...previo].slice(0, MAX_HISTORIAL_SESION));

      // Aprovisionamiento en lote: se conserva el área y solo se libera el último
      // nivel, que es el único que cambia entre etiquetas contiguas.
      setUbicacion({ ...jerarquiaSaneada, Equipo: '' });

      onNotificar?.({
        tipo: 'sistema',
        titulo: { es: TEXTOS.es.okTitulo, en: TEXTOS.en.okTitulo },
        mensaje: { es: TEXTOS.es.okMensaje(idQR), en: TEXTOS.en.okMensaje(idQR) },
        tiempo: { es: 'Justo ahora', en: 'Just now' },
      });
    } catch (error) {
      if (montadoRef.current) notificarError(claveDeError(error));
    } finally {
      envioEnCursoRef.current = false;
      if (montadoRef.current) setGuardando(false);
    }
  };

  const handleImprimir = () => {
    if (!qrActual) return;

    // El título del documento define el nombre sugerido del archivo al imprimir a PDF.
    const tituloOriginal = document.title;
    const restaurarTitulo = () => {
      document.title = tituloOriginal;
      window.removeEventListener('afterprint', restaurarTitulo);
      limpiarImpresionRef.current = null;
    };

    limpiarImpresionRef.current = restaurarTitulo;
    document.title = construirNombreArchivo(qrActual);
    window.addEventListener('afterprint', restaurarTitulo);
    window.print();
  };

  const camposDeshabilitados = isOffline || guardando;

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">

      {/* Aislamiento de impresión: solo la etiqueta física llega al papel. */}
      <style>
        {`
          @media print {
            @page { size: auto; margin: 0mm; }
            body { margin: 0; padding: 0; }
            body * { visibility: hidden; }
            #zona-impresion {
              position: fixed !important;
              top: 0 !important;
              left: 0 !important;
              width: 100vw !important;
              height: 100vh !important;
              visibility: visible;
              display: flex !important;
              flex-direction: column !important;
              align-items: center !important;
              justify-content: center !important;
              text-align: center !important;
              margin: 0 !important;
              padding: 0 !important;
              border: 0 !important;
            }
            #zona-impresion * { visibility: visible; }
            #zona-impresion svg { width: 350px !important; height: 350px !important; margin: 15px 0 !important; }
            #zona-impresion .etiqueta-sede { font-size: 35px !important; margin: 0 !important; }
            #zona-impresion .etiqueta-ubicacion { font-size: 25px !important; font-weight: bold !important; margin: 10px 0 0 0 !important; }
            #zona-impresion .etiqueta-equipo { font-size: 20px !important; font-weight: normal !important; margin: 5px 0 0 0 !important; }
            #zona-impresion .etiqueta-id {
              font-size: 13px !important;
              font-weight: normal !important;
              margin-top: 12px !important;
              max-width: 420px !important;
              word-break: break-all !important;
            }
          }
        `}
      </style>

      <div>
        <h1 className="text-3xl lg:text-4xl font-bold tracking-tight text-slate-900">{t.titulo}</h1>
        <p className="mt-2 text-base text-slate-500">{t.subtitulo}</p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">

        {/* ===== FORMULARIO DE JERARQUÍA ===== */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 lg:p-8">
          <div className="flex items-center gap-4 pb-5 mb-6 border-b border-slate-100">
            <div className="h-10 w-10 rounded-lg bg-cyan-50 border border-cyan-100 flex items-center justify-center shrink-0">
              <QrCode className="h-5 w-5 text-cyan-600" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 tracking-tight">{t.formulario}</h2>
              <p className="text-xs font-medium text-slate-500 mt-0.5">{t.formularioAyuda}</p>
            </div>
          </div>

          {isOffline && (
            <div className="mb-6 flex gap-3 rounded-xl border border-orange-200 bg-orange-50 p-4 text-orange-700 animate-in fade-in slide-in-from-top-2">
              <WifiOff className="h-5 w-5 shrink-0" />
              <div className="flex flex-col gap-1">
                <p className="text-sm font-bold">{t.sinRedTitulo}</p>
                <p className="text-xs font-medium leading-relaxed">{t.sinRedDetalle}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleGenerarQR} aria-busy={guardando} className="space-y-5">
            <CampoJerarquia
              clave="Sede"
              textos={t.campos.Sede}
              valor={ubicacion.Sede}
              onChange={actualizarCampo}
              deshabilitado={camposDeshabilitados}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <CampoJerarquia
                clave="Piso"
                textos={t.campos.Piso}
                valor={ubicacion.Piso}
                onChange={actualizarCampo}
                deshabilitado={camposDeshabilitados}
              />
              <CampoJerarquia
                clave="Zona"
                textos={t.campos.Zona}
                valor={ubicacion.Zona}
                onChange={actualizarCampo}
                deshabilitado={camposDeshabilitados}
              />
            </div>

            <CampoJerarquia
              clave="Equipo"
              textos={t.campos.Equipo}
              valor={ubicacion.Equipo}
              onChange={actualizarCampo}
              deshabilitado={camposDeshabilitados}
            />

            <div className="pt-2">
              <button
                type="submit"
                disabled={isOffline || guardando || !jerarquiaCompleta}
                className="group relative inline-flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-6 py-3 text-sm font-bold text-white shadow-md shadow-cyan-500/10 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-cyan-500/20 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 disabled:grayscale disabled:shadow-none"
              >
                {!isOffline && !guardando && (
                  <div className="absolute inset-0 translate-x-[-100%] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-[100%] group-active:translate-x-[100%]" />
                )}
                <span className="relative z-10 flex items-center gap-2">
                  {isOffline ? <WifiOff className="h-4.5 w-4.5" /> : guardando ? <Clock className="h-4.5 w-4.5 animate-spin" /> : <QrCode className="h-4.5 w-4.5" />}
                  {isOffline ? t.sinRedBoton : guardando ? t.generando : t.generar}
                </span>
              </button>

              {!isOffline && <p className="mt-3 text-center text-xs font-medium text-slate-400">{t.loteAyuda}</p>}
            </div>
          </form>
        </div>

        {/* ===== PREVISUALIZACIÓN E IMPRESIÓN ===== */}
        {qrActual ? (
          <div className="flex flex-col items-center gap-6 rounded-2xl border border-slate-200 bg-white p-6 lg:p-8 shadow-sm animate-in fade-in zoom-in-95 duration-300">
            <div className="self-start" role="status" aria-live="polite">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                <ShieldCheck className="h-3 w-3" /> {t.registrado}
              </span>
            </div>

            <div
              id="zona-impresion"
              className="flex flex-col items-center rounded-xl border border-slate-200 bg-white px-8 py-6 text-center text-slate-900"
            >
              <h4 className="etiqueta-sede m-0 text-lg font-bold tracking-tight">Fixent — {qrActual.Sede}</h4>
              <QRCodeSVG value={qrActual.url} size={200} level="M" className="my-4" />
              <p className="etiqueta-ubicacion m-0 text-base font-bold leading-snug">
                {qrActual.Piso}<br />{qrActual.Zona}
              </p>
              <p className="etiqueta-equipo mt-1 mb-0 text-sm font-medium text-slate-700">{qrActual.Equipo}</p>
              <p className="etiqueta-id mt-2 mb-0 max-w-[220px] break-all font-mono text-[9px] font-medium leading-relaxed text-slate-400">ID: {qrActual.id}</p>
            </div>

            <div className="flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
              <button
                onClick={handleImprimir}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-6 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-200 active:scale-[0.98]"
              >
                <Printer className="h-4.5 w-4.5" /> {t.imprimir}
              </button>
              <button
                onClick={() => setQrActual(null)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-100 bg-cyan-50 px-6 py-2.5 text-sm font-bold text-cyan-700 transition-colors hover:bg-cyan-100 active:scale-[0.98]"
              >
                <PlusCircle className="h-4.5 w-4.5" /> {t.nuevo}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 px-4 py-20 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 shadow-inner">
              <QrCode className="h-8 w-8 text-slate-400" />
            </div>
            <h3 className="mb-2 text-lg font-bold text-slate-900">{t.previaTitulo}</h3>
            <p className="max-w-xs text-sm text-slate-500">{t.previaVacia}</p>
          </div>
        )}
      </div>

      {/* ===== TRAZA DE LA SESIÓN (REIMPRESIÓN SIN DUPLICAR REGISTROS) ===== */}
      {historialSesion.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex flex-col gap-1 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold tracking-tight text-slate-900">
                <Clock className="h-4 w-4 text-slate-400" /> {t.historialTitulo}
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">{historialSesion.length}</span>
              </h2>
              <p className="mt-0.5 text-xs font-medium text-slate-500">{t.historialAyuda}</p>
            </div>
          </div>

          <ul className="divide-y divide-slate-100">
            {historialSesion.map((etiqueta) => {
              const seleccionada = qrActual?.id === etiqueta.id;

              return (
                <li key={etiqueta.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{etiqueta.Equipo}</p>
                    <p className="truncate text-xs font-medium text-slate-500">
                      {etiqueta.Sede} · {etiqueta.Piso} · {etiqueta.Zona}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[10px] text-slate-400">{etiqueta.id}</p>
                  </div>
                  <button
                    onClick={() => setQrActual(etiqueta)}
                    disabled={seleccionada}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-600 transition-colors hover:bg-slate-100 hover:text-cyan-700 active:scale-[0.98] disabled:pointer-events-none disabled:border-cyan-100 disabled:bg-cyan-50 disabled:text-cyan-700"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> {t.reimprimir}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
