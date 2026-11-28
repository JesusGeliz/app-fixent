import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  QrCode, Printer, PlusCircle, Archive, Building2, Layers, MapPin, Wrench,
  WifiOff, ShieldCheck, Clock, FileDown,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { registrarUbicacionQR, actualizarUbicacionQR, eliminarUbicacionQR, COLECCIONES } from '../firebase';
import { useColeccionDeCuenta } from '../hooks/useColeccionDeCuenta';
import EtiquetaQR from './EtiquetaQR';
import HistorialQR from './HistorialQR';
import EncabezadoSeccion from './panel/EncabezadoSeccion';
import PestanasSeccion from './PestanasSeccion';
import Desplegable from './Desplegable';
import ModalEdicionQR from './ModalEdicionQR';
import ModalDetalleQR from './ModalDetalleQR';
import { codigoConNumero } from '../utils/idCorto';
import ModalConfirmacion from './ModalConfirmacion';
import { CARACTERES_CONTROL, LIMITES_UBICACION, sanearTexto } from '../utils/ubicacionQR';
import { exportarPNG, exportarSVG } from '../utils/exportarEtiqueta';

const REGEX_UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const CARACTERES_INVALIDOS_ARCHIVO = /[<>:"/\\|?*]/g;

const CAMPOS = {
  Sede: { icono: Building2, limite: LIMITES_UBICACION.Sede },
  Piso: { icono: Layers, limite: LIMITES_UBICACION.Piso },
  Zona: { icono: MapPin, limite: LIMITES_UBICACION.Zona },
  Equipo: { icono: Wrench, limite: LIMITES_UBICACION.Equipo },
};

const CLAVES = Object.keys(CAMPOS);
const ESTADO_INICIAL = { Sede: '', Piso: '', Zona: '', Equipo: '' };

const TEXTOS = {
  es: {
    titulo: 'Aprovisionamiento de Códigos QR',
    subtitulo: 'Registra los datos de la ubicación o del activo para generar la etiqueta de identificación física.',
    formulario: 'Datos de la ubicación',
    formularioAyuda: 'Sede, piso, zona y activo son obligatorios. La especialidad enruta el ticket al técnico.',
    especialidad: { etiqueta: 'Especialidad (opcional)', ninguna: 'Sin especialidad' },
    campos: {
      Sede: { etiqueta: 'Sede', placeholder: 'Ej. Principal' },
      Piso: { etiqueta: 'Piso', placeholder: 'Ej. Piso 1' },
      Zona: { etiqueta: 'Zona', placeholder: 'Ej. Cuarto' },
      Equipo: { etiqueta: 'Activo / Ubicación', placeholder: 'Ej. Bomba de Agua 1' },
    },
    generar: 'Guardar y generar etiqueta',
    generando: 'Confirmando registro en la nube...',
    sinRedTitulo: 'Modo Lectura activo',
    sinRedDetalle: 'El registro requiere conexión: la etiqueta debe quedar en la nube antes de imprimirse.',
    sinRedBoton: 'Esperando conexión...',
    loteAyuda: 'Se conservan Sede, Piso y Zona para registrar varias etiquetas de la misma área.',
    previaVacia: 'Completa los datos de la ubicación para generar la etiqueta imprimible.',
    previaTitulo: 'Etiqueta física',
    imprimir: 'Imprimir etiqueta',
    exportarPng: 'Exportar PNG',
    exportarSvg: 'Exportar SVG',
    nuevo: 'Nueva etiqueta',
    editadoTitulo: 'Etiqueta actualizada',
    editadoMensaje: (equipo) => `Los datos de «${equipo}» se actualizaron.`,
    eliminadoTitulo: 'Etiqueta eliminada',
    eliminadoMensaje: (equipo) => `La etiqueta «${equipo}» fue eliminada.`,
    eliminarTitulo: 'Eliminar etiqueta',
    eliminarSubtitulo: 'Acción irreversible',
    eliminarMensaje: (equipo) => `Se eliminará permanentemente la etiqueta «${equipo}». El código impreso dejará de funcionar. Esta acción no se puede deshacer.`,
    eliminarConfirmar: 'Eliminar',
    eliminarCancelar: 'Cancelar',
    pestanaGenerar: 'Generar etiqueta',
    pestanaRegistro: 'Etiquetas registradas',
    verEnRegistro: 'Ver en el registro',
    guardadaAyuda: 'Esta etiqueta ya quedó guardada en «Etiquetas registradas».',
    registrado: 'Registrado en la nube',
    okTitulo: 'QR registrado',
    okMensaje: (id) => `La ubicación quedó confirmada en la nube con el código ${id}.`,
    errorTitulo: 'Fallo de registro',
    errores: {
      entropia: 'No se pudo generar un identificador seguro en este dispositivo. La etiqueta no fue registrada. Actualiza el navegador e inténtalo de nuevo.',
      tiempo: 'El servidor no confirmó el registro a tiempo. La etiqueta no se imprimió para evitar un código sin respaldo.',
      permisos: 'Tu cuenta no tiene permisos para registrar ubicaciones.',
      reporteActivo: 'Esta etiqueta tiene un ticket activo. Cierra o cancela ese ticket antes de eliminarla.',
      red: 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
      generico: 'No se pudo completar el registro. La etiqueta no fue guardada. Inténtalo de nuevo.',
    },
  },
  en: {
    titulo: 'QR Code Provisioning',
    subtitulo: 'Register the location or asset details to generate its physical identification label.',
    formulario: 'Location details',
    formularioAyuda: 'Site, floor, zone and asset are required. The specialty routes the ticket to a technician.',
    especialidad: { etiqueta: 'Specialty (optional)', ninguna: 'No specialty' },
    campos: {
      Sede: { etiqueta: 'Site', placeholder: 'E.g. Main' },
      Piso: { etiqueta: 'Floor', placeholder: 'E.g. Floor 1' },
      Zona: { etiqueta: 'Zone', placeholder: 'E.g. Room' },
      Equipo: { etiqueta: 'Asset / Location', placeholder: 'E.g. Water Pump 1' },
    },
    generar: 'Save and generate label',
    generando: 'Confirming cloud registration...',
    sinRedTitulo: 'Read-only Mode active',
    sinRedDetalle: 'Registration requires a connection: the label must be stored in the cloud before printing.',
    sinRedBoton: 'Waiting for connection...',
    loteAyuda: 'Site, Floor and Zone are kept so you can register several labels for the same area.',
    previaVacia: 'Complete the location details to generate the printable label.',
    previaTitulo: 'Physical label',
    imprimir: 'Print label',
    exportarPng: 'Export PNG',
    exportarSvg: 'Export SVG',
    nuevo: 'New label',
    editadoTitulo: 'Label updated',
    editadoMensaje: (equipo) => `The details of “${equipo}” were updated.`,
    eliminadoTitulo: 'Label deleted',
    eliminadoMensaje: (equipo) => `The label “${equipo}” was deleted.`,
    eliminarTitulo: 'Delete label',
    eliminarSubtitulo: 'Irreversible action',
    eliminarMensaje: (equipo) => `The label “${equipo}” will be permanently deleted. The printed code will stop working. This cannot be undone.`,
    eliminarConfirmar: 'Delete',
    eliminarCancelar: 'Cancel',
    pestanaGenerar: 'Generate label',
    pestanaRegistro: 'Registered labels',
    verEnRegistro: 'View in registry',
    guardadaAyuda: 'This label is now saved under “Registered labels”.',
    registrado: 'Registered in the cloud',
    okTitulo: 'QR registered',
    okMensaje: (id) => `The location was confirmed in the cloud with code ${id}.`,
    errorTitulo: 'Registration failure',
    errores: {
      entropia: 'A secure identifier could not be generated on this device. The label was not registered. Update your browser and try again.',
      tiempo: 'The server did not confirm the registration in time. The label was not printed to avoid an unbacked code.',
      permisos: 'Your account is not allowed to register locations.',
      reporteActivo: 'This label has an active ticket. Close or cancel that ticket before deleting it.',
      red: 'Could not connect to the server. Check your connection and try again.',
      generico: 'The registration could not be completed. The label was not saved. Try again.',
    },
  },
};

// En pantallas bajas (portátiles de 720-800 px) el formulario se compacta para no forzar scroll.
const CLASE_ETIQUETA = 'block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 [@media(max-height:800px)]:mb-1';

const construirNombreArchivo = (etiqueta) =>
  `Fixent_QR_${etiqueta.Sede}_${etiqueta.Piso}_${etiqueta.Zona}_${etiqueta.Equipo}`
    .replace(CARACTERES_CONTROL, '')
    .replace(CARACTERES_INVALIDOS_ARCHIVO, '')
    .replace(/\s+/g, '_')
    .slice(0, 120);

const claveDeError = (error) => {
  if (error.message === 'TIEMPO_AGOTADO' || error.code === 'tiempo-agotado') return 'tiempo';
  if (error.code === 'permission-denied') return 'permisos';
  if (error.code === 'unavailable' || error.code === 'failed-precondition') return 'red';
  return 'generico';
};

const CampoUbicacion = ({ clave, textos, valor, onChange, deshabilitado }) => {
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
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 [@media(max-height:800px)]:py-2 pl-11 pr-4 text-sm font-medium text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-60"
        />
      </div>
    </div>
  );
};

export default function GeneradorQR({ idioma = 'es', isOffline = false, nombreEmpresa = '', idCuenta = '', especialidades = [], identidad = null, onNotificar }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;

  const [ubicacion, setUbicacion] = useState(ESTADO_INICIAL);
  const [idEspecialidad, setIdEspecialidad] = useState('');
  const [qrActual, setQrActual] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [etiquetaDetalle, setEtiquetaDetalle] = useState(null);
  const [etiquetaEnEdicion, setEtiquetaEnEdicion] = useState(null);
  const [etiquetaPorEliminar, setEtiquetaPorEliminar] = useState(null);
  const [operandoEtiqueta, setOperandoEtiqueta] = useState(false);

  const envioEnCursoRef = useRef(false);
  const montadoRef = useRef(true);
  const limpiarImpresionRef = useRef(null);
  const etiquetaRef = useRef(null);

  // La pestaña activa vive en la URL (?vista=registro): sobrevive a F5 y a "Atrás".
  const [parametrosUrl, setParametrosUrl] = useSearchParams();
  const pestana = parametrosUrl.get('vista') === 'registro' ? 'registro' : 'generar';
  const cambiarPestana = (destino) =>
    setParametrosUrl((previo) => {
      const siguiente = new URLSearchParams(previo);
      if (destino === 'registro') siguiente.set('vista', 'registro');
      else siguiente.delete('vista');
      return siguiente;
    });

  // Registro persistente de la cuenta: sobrevive a recargas y a otros dispositivos.
  const { datos: ubicacionesRegistradas, cargando: cargandoRegistro } = useColeccionDeCuenta({
    coleccion: COLECCIONES.UBICACIONES_QR,
    idCuenta: idCuenta || null,
  });

  const etiquetasRegistradas = useMemo(() => {
    const aEtiqueta = (u) => ({
      id: u.ID_QR ?? u.id,
      url: `${window.location.origin}/reportar/${u.ID_QR ?? u.id}`,
      Sede: u.Sede ?? '',
      Piso: u.Piso ?? '',
      Zona: u.Zona ?? '',
      Equipo: u.Equipo ?? '',
      ID_Especialidad: u.ID_Especialidad ?? null,
      // Nombre vigente de la especialidad (si se renombró o eliminó, prevalece la matriz actual).
      Especialidad_Nombre: u.ID_Especialidad ? (especialidades.find((e) => e.id === u.ID_Especialidad)?.nombre ?? null) : null,
      _creado: typeof u.Creado_En?.toMillis === 'function' ? u.Creado_En.toMillis() : Infinity,
    });
    // Una escritura recién hecha aún no tiene sello del servidor: se trata como la más reciente.
    return ubicacionesRegistradas.map(aEtiqueta).sort((a, b) => b._creado - a._creado);
  }, [ubicacionesRegistradas, especialidades]);

  // Seleccionar una etiqueta del registro abre su detalle (vista previa y acciones).
  const abrirDetalle = (etiqueta) => setEtiquetaDetalle(etiqueta);
  const cerrarDetalle = () => setEtiquetaDetalle(null);

  // React StrictMode (desarrollo) monta, desmonta y vuelve a montar el componente:
  // la marca debe restablecerse a true en cada montaje, o el éxito de la escritura
  // se descarta y el botón queda en "Confirmando registro..." para siempre.
  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
      limpiarImpresionRef.current?.();
    };
  }, []);

  const actualizarCampo = (clave, valor) =>
    setUbicacion((previo) => ({ ...previo, [clave]: valor.replace(CARACTERES_CONTROL, '') }));

  const ubicacionSaneada = CLAVES.reduce((acumulado, clave) => {
    acumulado[clave] = sanearTexto(ubicacion[clave], CAMPOS[clave].limite);
    return acumulado;
  }, {});

  // Si la especialidad elegida se eliminó mientras tanto, se ignora (no se envía un ID huérfano).
  const especialidadElegida = especialidades.find((e) => e.id === idEspecialidad) ?? null;

  const datosCompletos = CLAVES.every((clave) => ubicacionSaneada[clave].length > 0);

  const notificarError = (clave) =>
    onNotificar?.({
      tipo: 'alerta',
      titulo: { es: TEXTOS.es.errorTitulo, en: TEXTOS.en.errorTitulo },
      mensaje: { es: TEXTOS.es.errores[clave], en: TEXTOS.en.errores[clave] },
      tiempo: { es: 'Justo ahora', en: 'Just now' },
    });

  const handleGenerarQR = async (e) => {
    e.preventDefault();

    if (isOffline || envioEnCursoRef.current || !datosCompletos || !idCuenta) return;

    const idQR = uuidv4();

    if (!REGEX_UUID_V4.test(idQR)) {
      notificarError('entropia');
      return;
    }

    envioEnCursoRef.current = true;
    setGuardando(true);

    try {
      const numeroQR = await registrarUbicacionQR(idQR, {
        ...ubicacionSaneada,
        ...(especialidadElegida ? { ID_Especialidad: especialidadElegida.id, Especialidad_Nombre: especialidadElegida.nombre } : {}),
        Estado_Configuracion: true,
        idCuenta,
        nombreEmpresa,
      });

      if (!montadoRef.current) return;

      const etiqueta = {
        id: idQR,
        url: `${window.location.origin}/reportar/${idQR}`,
        ...ubicacionSaneada,
        ID_Especialidad: especialidadElegida?.id ?? null,
        Especialidad_Nombre: especialidadElegida?.nombre ?? null,
        Numero: numeroQR,
      };

      setQrActual(etiqueta);
      setUbicacion({ ...ubicacionSaneada, Equipo: '' });

      onNotificar?.({
        tipo: 'sistema',
        titulo: { es: TEXTOS.es.okTitulo, en: TEXTOS.en.okTitulo },
        mensaje: { es: TEXTOS.es.okMensaje(codigoConNumero('QR', numeroQR, idQR)), en: TEXTOS.en.okMensaje(codigoConNumero('QR', numeroQR, idQR)) },
        tiempo: { es: 'Justo ahora', en: 'Just now' },
      });
    } catch (error) {
      if (montadoRef.current) notificarError(claveDeError(error));
    } finally {
      envioEnCursoRef.current = false;
      if (montadoRef.current) setGuardando(false);
    }
  };

  const notificarExito = (titulo, mensaje) =>
    onNotificar?.({
      tipo: 'sistema',
      titulo: { es: TEXTOS.es[titulo], en: TEXTOS.en[titulo] },
      mensaje: { es: TEXTOS.es[mensaje.clave](mensaje.equipo), en: TEXTOS.en[mensaje.clave](mensaje.equipo) },
      tiempo: { es: 'Justo ahora', en: 'Just now' },
    });

  const handleGuardarEdicion = async (datos) => {
    if (!etiquetaEnEdicion || operandoEtiqueta || isOffline) return;
    setOperandoEtiqueta(true);
    try {
      await actualizarUbicacionQR(etiquetaEnEdicion.id, datos);
      // Si la etiqueta editada está en la vista previa, se actualiza para reimprimirla correcta.
      setQrActual((actual) => (actual?.id === etiquetaEnEdicion.id ? { ...actual, ...datos } : actual));
      notificarExito('editadoTitulo', { clave: 'editadoMensaje', equipo: datos.Equipo });
      setEtiquetaEnEdicion(null);
    } catch (error) {
      notificarError(claveDeError(error));
    } finally {
      if (montadoRef.current) setOperandoEtiqueta(false);
    }
  };

  const handleConfirmarEliminacion = async () => {
    if (!etiquetaPorEliminar || operandoEtiqueta || isOffline) return;
    const objetivo = etiquetaPorEliminar;
    setOperandoEtiqueta(true);
    try {
      await eliminarUbicacionQR(objetivo.id);
      setQrActual((actual) => (actual?.id === objetivo.id ? null : actual));
      notificarExito('eliminadoTitulo', { clave: 'eliminadoMensaje', equipo: objetivo.Equipo });
      setEtiquetaPorEliminar(null);
    } catch (error) {
      // Las reglas niegan la baja cuando hay un ticket activo (RN-101).
      notificarError(error.code === 'permission-denied' ? 'reporteActivo' : claveDeError(error));
      setEtiquetaPorEliminar(null);
    } finally {
      if (montadoRef.current) setOperandoEtiqueta(false);
    }
  };

  const handleImprimir = () => {
    if (!qrActual) return;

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
    <div className="flex flex-1 flex-col space-y-5">

      <style>
        {`
          @media print {
            @page { size: auto; margin: 8mm; }
            body { margin: 0; }
            body * { visibility: hidden !important; }
            #zona-impresion, #zona-impresion * { visibility: visible !important; }
            #zona-impresion {
              position: fixed !important;
              inset: 0 !important;
              display: flex !important;
              align-items: center !important;
              justify-content: center !important;
              padding: 0 !important;
              border: 0 !important;
              background: #fff !important;
            }
            #zona-impresion svg {
              width: auto !important;
              height: 96vh !important;
              max-width: 96vw !important;
            }
          }
        `}
      </style>

      <EncabezadoSeccion titulo={t.titulo} descripcion={t.subtitulo}>
        <PestanasSeccion
          ariaLabel={t.titulo}
          activa={pestana}
          onCambiar={cambiarPestana}
          pestanas={[
            { clave: 'generar', etiqueta: t.pestanaGenerar, icono: QrCode },
            { clave: 'registro', etiqueta: t.pestanaRegistro, icono: Archive, total: etiquetasRegistradas.length },
          ]}
        />
      </EncabezadoSeccion>

      {pestana === 'generar' && (
      <div className="grid flex-1 grid-cols-1 gap-6 xl:grid-cols-2">

        <div className="flex flex-col bg-white border border-slate-200 rounded-2xl shadow-sm p-5 lg:p-6 [@media(max-height:800px)]:py-4!">
          <div className="flex items-center gap-4 pb-4 mb-4 border-b border-slate-100 [@media(max-height:760px)]:hidden">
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

          <form onSubmit={handleGenerarQR} aria-busy={guardando} className="flex flex-1 flex-col space-y-4 [@media(max-height:800px)]:space-y-3">
            <CampoUbicacion clave="Sede" textos={t.campos.Sede} valor={ubicacion.Sede} onChange={actualizarCampo} deshabilitado={camposDeshabilitados} />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <CampoUbicacion clave="Piso" textos={t.campos.Piso} valor={ubicacion.Piso} onChange={actualizarCampo} deshabilitado={camposDeshabilitados} />
              <CampoUbicacion clave="Zona" textos={t.campos.Zona} valor={ubicacion.Zona} onChange={actualizarCampo} deshabilitado={camposDeshabilitados} />
            </div>

            <CampoUbicacion clave="Equipo" textos={t.campos.Equipo} valor={ubicacion.Equipo} onChange={actualizarCampo} deshabilitado={camposDeshabilitados} />

            <div className="[@media(max-height:800px)]:[&_button]:py-2">
              <label className={CLASE_ETIQUETA} htmlFor="qr-Especialidad">{t.especialidad.etiqueta}</label>
              <Desplegable
                id="qr-Especialidad"
                valor={especialidadElegida?.id ?? ''}
                onChange={setIdEspecialidad}
                deshabilitado={camposDeshabilitados}
                opciones={[{ valor: '', etiqueta: t.especialidad.ninguna }, ...especialidades.map((e) => ({ valor: e.id, etiqueta: e.nombre }))]}
              />
            </div>

            <div className="mt-auto pt-1">
              <button
                type="submit"
                disabled={isOffline || guardando || !datosCompletos}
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

              {!isOffline && <p className="mt-2 text-center text-xs font-medium text-slate-400 [@media(max-height:800px)]:hidden">{t.loteAyuda}</p>}
            </div>
          </form>
        </div>

        {qrActual ? (
          <div className="flex flex-col items-center gap-5 rounded-2xl border border-slate-200 bg-white p-5 lg:p-6 shadow-sm fx-cambio sm:flex-row sm:items-center">
            <div id="zona-impresion" className="flex shrink-0 justify-center rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <EtiquetaQR ref={etiquetaRef} etiqueta={qrActual} idioma={idioma} identidad={identidad} className="h-auto w-full max-w-[200px] sm:h-[270px] sm:w-auto sm:max-w-none [@media(max-height:760px)]:sm:h-[240px]" />
            </div>

            <div className="flex w-full min-w-0 flex-1 flex-col gap-2.5">
              <div role="status" aria-live="polite">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  <ShieldCheck className="h-3 w-3" /> {t.registrado}
                </span>
              </div>
              <p className="text-xs font-medium text-slate-500">{t.guardadaAyuda}</p>

              <button
                onClick={handleImprimir}
                className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-slate-900 px-3 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800 active:scale-[0.98]"
              >
                <Printer className="h-4.5 w-4.5" /> {t.imprimir}
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => exportarPNG(etiquetaRef.current, qrActual)}
                 
                  aria-label={t.exportarPng}
                  className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 active:scale-[0.98]"
                >
                  <FileDown className="h-4.5 w-4.5" /> PNG
                </button>
                <button
                  onClick={() => exportarSVG(etiquetaRef.current, qrActual)}
                 
                  aria-label={t.exportarSvg}
                  className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 active:scale-[0.98]"
                >
                  <FileDown className="h-4.5 w-4.5" /> SVG
                </button>
              </div>
              <button
                onClick={() => cambiarPestana('registro')}
                className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 active:scale-[0.98]"
              >
                <Archive className="h-4.5 w-4.5" /> {t.verEnRegistro}
              </button>
              <button
                onClick={() => setQrActual(null)}
                className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-cyan-100 bg-cyan-50 px-3 py-2.5 text-sm font-bold text-cyan-700 transition-colors hover:bg-cyan-100 active:scale-[0.98]"
              >
                <PlusCircle className="h-4.5 w-4.5" /> {t.nuevo}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 px-4 py-10 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-xl border border-slate-200 bg-slate-100">
              <QrCode className="h-8 w-8 text-slate-500" />
            </div>
            <h3 className="mb-2 text-lg font-bold text-slate-900">{t.previaTitulo}</h3>
            <p className="max-w-xs text-sm text-slate-500">{t.previaVacia}</p>
          </div>
        )}
      </div>
      )}

      {pestana === 'registro' && (
        <HistorialQR
          etiquetas={etiquetasRegistradas}
          cargando={cargandoRegistro && Boolean(idCuenta)}
          idioma={idioma}
          resaltadoId={qrActual?.id ?? null}
          isOffline={isOffline}
          onSeleccionar={abrirDetalle}
          onEditar={setEtiquetaEnEdicion}
          onEliminar={setEtiquetaPorEliminar}
        />
      )}

      <ModalDetalleQR
        etiqueta={etiquetaDetalle ? (etiquetasRegistradas.find((e) => e.id === etiquetaDetalle.id) ?? etiquetaDetalle) : null}
        idioma={idioma}
        identidad={identidad}
        isOffline={isOffline}
        onCerrar={cerrarDetalle}
        onEditar={(etiqueta) => { cerrarDetalle(); setEtiquetaEnEdicion(etiqueta); }}
        onEliminar={(etiqueta) => { cerrarDetalle(); setEtiquetaPorEliminar(etiqueta); }}
      />

      <ModalEdicionQR
        etiqueta={etiquetaEnEdicion}
        idioma={idioma}
        especialidades={especialidades}
        guardando={operandoEtiqueta}
        isOffline={isOffline}
        onGuardar={handleGuardarEdicion}
        onCerrar={() => { if (!operandoEtiqueta) setEtiquetaEnEdicion(null); }}
      />

      <ModalConfirmacion
        abierto={etiquetaPorEliminar !== null}
        tono="peligro"
        titulo={t.eliminarTitulo}
        subtitulo={t.eliminarSubtitulo}
        mensaje={etiquetaPorEliminar ? t.eliminarMensaje(etiquetaPorEliminar.Equipo) : ''}
        textoCancelar={t.eliminarCancelar}
        textoConfirmar={t.eliminarConfirmar}
        cargando={operandoEtiqueta}
        onCancelar={() => { if (!operandoEtiqueta) setEtiquetaPorEliminar(null); }}
        onConfirmar={handleConfirmarEliminacion}
      />
    </div>
  );
}
