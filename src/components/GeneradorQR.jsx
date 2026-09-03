import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { QrCode, Printer, PlusCircle, Building2, Layers, MapPin, Wrench, WifiOff, ShieldCheck } from 'lucide-react';
import { db } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';

// Diccionario del módulo. Centralizarlo evita ternarios de idioma repartidos por el
// JSX y permite añadir locales sin tocar la maquetación.
const TEXTOS = {
  es: {
    titulo: 'Aprovisionamiento de Códigos QR',
    subtitulo: 'Registre los datos de la ubicación o activo para generar su etiqueta de identificación física.',
    formulario: 'Jerarquía de la Ubicación',
    formularioAyuda: 'Los cuatro niveles son obligatorios: definen el ruteo del ticket.',
    sede: 'Sede',
    sedePlaceholder: 'Ej. Sede Principal',
    piso: 'Piso',
    pisoPlaceholder: 'Ej. Piso 1',
    zona: 'Zona',
    zonaPlaceholder: 'Ej. Cuarto de Máquinas',
    equipo: 'Activo / Ubicación',
    equipoPlaceholder: 'Ej. Bomba de Agua 1, Pasillo Principal, Pared Norte',
    generar: 'Guardar y Generar QR',
    generando: 'Aprovisionando en la base de datos...',
    sinRedTitulo: 'Modo Lectura activo',
    sinRedDetalle: 'El aprovisionamiento requiere conexión: la etiqueta debe quedar registrada en la nube antes de imprimirse.',
    sinRedBoton: 'Esperando conexión...',
    previaVacia: 'Complete la jerarquía para generar la etiqueta imprimible.',
    previaTitulo: 'Etiqueta Física',
    imprimir: 'Imprimir Etiqueta',
    nuevo: 'Nuevo Código',
    registrado: 'Registrado y listo para impresión',
    okTitulo: 'QR Aprovisionado',
    okMensaje: (id) => `La ubicación quedó registrada con el identificador ${id}.`,
    errorTitulo: 'Fallo de Aprovisionamiento',
  },
  en: {
    titulo: 'QR Code Provisioning',
    subtitulo: 'Register the location or asset details to generate its physical identification label.',
    formulario: 'Location Hierarchy',
    formularioAyuda: 'All four levels are mandatory: they define the ticket routing.',
    sede: 'Site',
    sedePlaceholder: 'E.g. Main Site',
    piso: 'Floor',
    pisoPlaceholder: 'E.g. Floor 1',
    zona: 'Zone',
    zonaPlaceholder: 'E.g. Machine Room',
    equipo: 'Asset / Location',
    equipoPlaceholder: 'E.g. Water Pump 1, Main Hallway, North Wall',
    generar: 'Save and Generate QR',
    generando: 'Provisioning in the database...',
    sinRedTitulo: 'Read-only Mode active',
    sinRedDetalle: 'Provisioning requires a connection: the label must be registered in the cloud before printing.',
    sinRedBoton: 'Waiting for connection...',
    previaVacia: 'Complete the hierarchy to generate the printable label.',
    previaTitulo: 'Physical Label',
    imprimir: 'Print Label',
    nuevo: 'New Code',
    registrado: 'Registered and ready to print',
    okTitulo: 'QR Provisioned',
    okMensaje: (id) => `The location was registered with identifier ${id}.`,
    errorTitulo: 'Provisioning Failure',
  },
};

const CLASE_CAMPO =
  'w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500 disabled:opacity-60 disabled:cursor-not-allowed';
const CLASE_ETIQUETA = 'block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2';

const ESTADO_INICIAL = { Sede: '', Piso: '', Zona: '', Equipo: '' };

export default function GeneradorQR({ idioma = 'es', isOffline = false, onNotificar }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;

  const [ubicacion, setUbicacion] = useState(ESTADO_INICIAL);
  const [qrActual, setQrActual] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const actualizarCampo = (campo, valor) => setUbicacion((previo) => ({ ...previo, [campo]: valor }));

  const jerarquiaCompleta = Object.values(ubicacion).every((valor) => valor.trim().length > 0);

  const handleGenerarQR = async (e) => {
    e.preventDefault();

    // Modo Lectura: sin red no se aprovisiona, para no imprimir etiquetas sin respaldo en la nube.
    if (isOffline || guardando || !jerarquiaCompleta) return;

    setGuardando(true);

    // RN-102: UUID estándar completo, sin truncar. La etiqueta se imprime en
    // soporte físico y una colisión de identificadores sería irreversible en campo.
    const idQR = uuidv4();
    const urlCaptura = `${window.location.origin}/reportar/${idQR}`;

    try {
      await setDoc(doc(db, 'Ubicaciones_QR', idQR), {
        ID_QR: idQR,
        Sede: ubicacion.Sede.trim(),
        Piso: ubicacion.Piso.trim(),
        Zona: ubicacion.Zona.trim(),
        Equipo: ubicacion.Equipo.trim(),
        Estado_Configuracion: true,
      });

      setQrActual({ id: idQR, url: urlCaptura, ...ubicacion });
      setUbicacion(ESTADO_INICIAL);

      onNotificar?.({
        tipo: 'sistema',
        titulo: { es: TEXTOS.es.okTitulo, en: TEXTOS.en.okTitulo },
        mensaje: { es: TEXTOS.es.okMensaje(idQR), en: TEXTOS.en.okMensaje(idQR) },
        tiempo: { es: 'Justo ahora', en: 'Just now' },
      });
    } catch (error) {
      onNotificar?.({
        tipo: 'alerta',
        titulo: { es: TEXTOS.es.errorTitulo, en: TEXTOS.en.errorTitulo },
        mensaje: { es: error.message, en: error.message },
        tiempo: { es: 'Justo ahora', en: 'Just now' },
      });
    } finally {
      setGuardando(false);
    }
  };

  const handleImprimir = () => {
    // El título del documento define el nombre sugerido del archivo al imprimir a PDF.
    const tituloOriginal = document.title;
    const restaurarTitulo = () => {
      document.title = tituloOriginal;
      window.removeEventListener('afterprint', restaurarTitulo);
    };

    document.title = `QR_Fixent_${qrActual.Sede}_${qrActual.Piso}_${qrActual.Zona}_${qrActual.Equipo}`.replace(/\s+/g, '_');
    window.addEventListener('afterprint', restaurarTitulo);
    window.print();
  };

  const campos = [
    { clave: 'Sede', etiqueta: t.sede, placeholder: t.sedePlaceholder, icono: Building2 },
    { clave: 'Piso', etiqueta: t.piso, placeholder: t.pisoPlaceholder, icono: Layers },
    { clave: 'Zona', etiqueta: t.zona, placeholder: t.zonaPlaceholder, icono: MapPin },
    { clave: 'Equipo', etiqueta: t.equipo, placeholder: t.equipoPlaceholder, icono: Wrench },
  ];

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

          <form onSubmit={handleGenerarQR} className="space-y-5">
            <div>
              <label className={CLASE_ETIQUETA} htmlFor="qr-sede">{t.sede}</label>
              <input
                id="qr-sede"
                type="text"
                required
                placeholder={t.sedePlaceholder}
                value={ubicacion.Sede}
                onChange={(e) => actualizarCampo('Sede', e.target.value)}
                disabled={isOffline || guardando}
                className={CLASE_CAMPO}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {campos.slice(1, 3).map((campo) => (
                <div key={campo.clave}>
                  <label className={CLASE_ETIQUETA} htmlFor={`qr-${campo.clave}`}>{campo.etiqueta}</label>
                  <input
                    id={`qr-${campo.clave}`}
                    type="text"
                    required
                    placeholder={campo.placeholder}
                    value={ubicacion[campo.clave]}
                    onChange={(e) => actualizarCampo(campo.clave, e.target.value)}
                    disabled={isOffline || guardando}
                    className={CLASE_CAMPO}
                  />
                </div>
              ))}
            </div>

            <div>
              <label className={CLASE_ETIQUETA} htmlFor="qr-Equipo">{t.equipo}</label>
              <input
                id="qr-Equipo"
                type="text"
                required
                placeholder={t.equipoPlaceholder}
                value={ubicacion.Equipo}
                onChange={(e) => actualizarCampo('Equipo', e.target.value)}
                disabled={isOffline || guardando}
                className={CLASE_CAMPO}
              />
            </div>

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
                  {isOffline ? <WifiOff className="h-4.5 w-4.5" /> : <QrCode className="h-4.5 w-4.5" />}
                  {isOffline ? t.sinRedBoton : guardando ? t.generando : t.generar}
                </span>
              </button>
            </div>
          </form>
        </div>

        {/* ===== PREVISUALIZACIÓN E IMPRESIÓN ===== */}
        {qrActual ? (
          <div className="flex flex-col items-center justify-center gap-6 rounded-2xl border border-slate-200 bg-white p-6 lg:p-8 shadow-sm animate-in fade-in zoom-in-95 duration-300">
            <div className="flex items-center gap-2 self-start">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                <ShieldCheck className="h-3 w-3" /> {t.registrado}
              </span>
            </div>

            <div
              id="zona-impresion"
              className="flex flex-col items-center rounded-xl border border-slate-200 bg-white px-8 py-6 text-center text-slate-900"
            >
              <h4 className="etiqueta-sede m-0 text-lg font-bold tracking-tight">Fixent — {qrActual.Sede}</h4>
              <QRCodeSVG value={qrActual.url} size={200} className="my-4" />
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
                disabled={isOffline}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-100 bg-cyan-50 px-6 py-2.5 text-sm font-bold text-cyan-700 transition-colors hover:bg-cyan-100 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 disabled:grayscale"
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
    </div>
  );
}
