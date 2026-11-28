import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowRight, Building2, CheckCircle2, Circle, Globe, ImagePlus, KeyRound, LogOut, Rocket,
  Activity, Save, ShieldCheck, Timer, Trash2, Truck, UserRound, Workflow,
} from 'lucide-react';
import {
  COLECCIONES, actualizarConfiguracionCuenta, actualizarNombrePerfil, cerrarSesionSegura, solicitarCambioDeClave,
} from '../../firebase';
import { useColeccionDeCuenta } from '../../hooks/useColeccionDeCuenta';
import Desplegable from '../Desplegable';
import ModalConfirmacion from '../ModalConfirmacion';
import EtiquetaQR from '../EtiquetaQR';
import EncabezadoSeccion from './EncabezadoSeccion';
import PestanasSeccion from '../PestanasSeccion';
import CambioSuave from './CambioSuave';
import { Bloque } from './Esqueletos';
import { useEsqueleto } from '../../hooks/useEsqueleto';
import {
  leerConfiguracion, procesarLogo, SLA_OPCIONES, NOMBRE_EMPRESA_MAX, SALUD_SIN_ASIGNAR_OPCIONES, TOLERANCIA_PUNTUALIDAD_OPCIONES,
  LIMITE_CARGA_OPCIONES, PASO_SEDE_BASE,
} from '../../utils/configuracionCuenta';
import { estadoPasoSedeBase } from '../../utils/asignacionPorSede';
import { duracionCorta } from '../../utils/saludEmpresa';
import { esPrincipal, esRolGerencial } from '../../utils/permisosRol';
import { idsDeEspecialidad } from '../../utils/especialidadesTecnico';
import { CARACTERES_CONTROL, sanearTexto } from '../../utils/ubicacionQR';

const TEXTOS = {
  es: {
    titulo: 'Configuración',
    subtitulo: 'Ajustes de la empresa y de tu cuenta para que Fixent opere bien.',
    pestanas: { inicio: 'Puesta en marcha', empresa: 'Empresa', operacion: 'Operación', cuenta: 'Mi cuenta' },
    soloLectura: 'Solo el Administrador principal puede cambiar la configuración de la empresa.',
    sinRed: 'Sin conexión: los cambios requieren red.',
    guardar: 'Guardar cambios',
    guardando: 'Guardando...',
    guardadoTitulo: 'Configuración guardada',
    guardadoMensaje: 'Los cambios ya están activos para toda la empresa.',
    errorTitulo: 'No se pudo guardar',
    errorMensaje: 'Revisa tu conexión y tus permisos, e inténtalo de nuevo.',

    inicio: {
      titulo: 'Lista para operar',
      avance: (hechos, total) => `${hechos} de ${total} pasos listos`,
      completo: 'Todo listo: Fixent ya puede recibir y rutear tickets.',
      pendiente: 'Completa los pasos pendientes para que cada ticket llegue al técnico correcto.',
      ir: 'Ir',
      pasos: {
        especialidades: {
          titulo: 'Crear las especialidades',
          ok: (n) => `${n} ${n === 1 ? 'especialidad creada' : 'especialidades creadas'}.`,
          falta: 'Define las áreas de trabajo (Eléctrico, Hidráulico...). Con ellas se rutean los tickets.',
          accion: 'Equipo y especialidades',
        },
        tecnicos: {
          titulo: 'Registrar técnicos con su especialidad',
          ok: (enlazados, activos) => `${enlazados} de ${activos} técnicos activos tienen especialidad y recibirán auto-asignación.`,
          falta: 'Registra técnicos activos y asígnales una especialidad de la matriz.',
          parcial: (sinEsp) => `${sinEsp} ${sinEsp === 1 ? 'técnico activo no tiene' : 'técnicos activos no tienen'} especialidad de la matriz: edítalos y guarda para enlazarlos.`,
          accion: 'Equipo y especialidades',
        },
        qrs: {
          titulo: 'Generar las etiquetas QR',
          ok: (n) => `${n} ${n === 1 ? 'etiqueta registrada' : 'etiquetas registradas'}.`,
          falta: 'Crea la etiqueta de cada equipo o zona e imprímela para pegarla en sitio.',
          accion: 'Configuración y QR',
        },
        qrEspecialidad: {
          titulo: 'Asignar especialidad a las etiquetas',
          ok: (con, total) => `${con} de ${total} etiquetas tienen especialidad: sus tickets nacen clasificados.`,
          falta: 'Elige la especialidad de cada etiqueta para que el ticket llegue clasificado al técnico.',
          accion: 'Etiquetas registradas',
        },
        // Paso opcional (RD-106): solo aparece con más de una sede y la administración lo puede descartar.
        sedeBase: {
          titulo: 'Asigna según la sede de cada técnico',
          opcional: 'Opcional',
          ayuda: 'Asigna primero a quien trabaja en la misma sede del ticket.',
          conteo: (n, total) => `${n} de ${total} ${total === 1 ? 'técnico' : 'técnicos'} con sede base.`,
          sinTecnicos: 'Aún no hay técnicos activos.',
          ninguno: 'La asignación por sede no está activa.',
          algunos: 'Solo se aplica a esos técnicos.',
          uno: 'Esa persona recibirá primero los tickets de su sede.',
          accion: 'Equipo y especialidades',
          descartar: 'Descartar paso',
          restablecer: 'Restablecer paso',
          descartado: 'Paso descartado',
          descartadoTitulo: 'Paso descartado',
          descartadoMensaje: 'Ya no cuenta como pendiente. Puedes restablecerlo cuando quieras.',
          restablecidoTitulo: 'Paso restablecido',
          restablecidoMensaje: 'Vuelve a contar entre los pasos de la puesta en marcha.',
        },
      },
    },

    empresa: {
      identidad: 'Identidad de la empresa',
      identidadAyuda: 'Así se presenta tu empresa en Fixent.',
      nombre: 'Nombre de la empresa',
      etiquetas: 'Etiquetas QR',
      etiquetasAyuda: 'Tu nombre y tu logo pueden reemplazar la marca Fixent en el encabezado de las etiquetas que imprimes.',
      mostrar: 'Mostrar mi empresa en las etiquetas',
      mostrarAyuda: 'Desactivado: la etiqueta lleva la marca Fixent.',
      mostrarAyudaActivo: 'Activado: la etiqueta lleva tu nombre y tu logo.',
      logo: 'Logo',
      logoAyuda: 'PNG, JPG, WEBP o SVG de hasta 2 MB. Se reduce automáticamente.',
      elegirLogo: 'Elegir logo',
      cambiarLogo: 'Cambiar logo',
      quitarLogo: 'Quitar logo',
      procesando: 'Procesando imagen...',
      logoErrores: {
        LOGO_TIPO: 'Formato no permitido. Usa PNG, JPG, WEBP o SVG.',
        LOGO_PESO: 'La imagen pesa más de 2 MB.',
        LOGO_ILEGIBLE: 'No se pudo leer la imagen. Elige otra.',
        LOGO_GRANDE: 'La imagen es demasiado compleja. Usa un logo más simple.',
      },
      vistaPrevia: 'Vista previa',
      vistaPreviaAyuda: 'Ejemplo de etiqueta con los datos de tu empresa.',
      ejemplo: { Sede: 'Sede Principal', Piso: 'Piso 1', Zona: 'Zona A', Equipo: 'Equipo de ejemplo' },
    },

    operacion: {
      sla: 'SLA base para nuevas especialidades',
      slaAyuda: 'Horas máximas de atención que se proponen al crear una especialidad. Cada especialidad puede ajustar su propio SLA.',
      slaEtiqueta: 'SLA máximo (horas)',
      auto: 'Asignación automática de tickets',
      autoAyuda: 'Cada ticket se asigna a un técnico activo de su especialidad. Va primero quien trabaja en la misma sede del ticket y, entre ellos, quien tiene menos tareas abiertas. Se ejecuta mientras un administrador tiene el panel abierto.',
      autoActiva: 'Activa: los tickets con especialidad se asignan solos.',
      autoInactiva: 'Desactivada: todos los tickets se asignan manualmente.',
      limiteCarga: 'Máximo de tareas abiertas por técnico',
      limiteCargaAyuda: 'Al llegar a este número, el sistema asigna al siguiente técnico disponible. Si todos lo alcanzan, el ticket queda en la Bandeja abierta.',
      limiteCargaOpcion: (n) => `${n} tareas`,
      campo: 'Servicios en campo',
      campoAyuda: 'Trabajos en las instalaciones de un cliente, sin etiqueta QR. Solo la administración los crea y los asigna.',
      campoActivo: 'Activado: puedes crear servicios en campo desde Nuevo ticket.',
      campoInactivo: 'Desactivado: no se pueden crear servicios en campo.',
      tolerancia: 'Tolerancia de puntualidad',
      toleranciaAyuda: 'Un técnico llega a tiempo si inicia la tarea hasta este plazo después de la hora programada. Llegar antes no cuenta como tarde.',
      toleranciaOpcion: (min) => `${min} minutos`,
      campoApagarTitulo: '¿Desactivar servicios en campo?',
      campoApagarMensaje: (n) => `Dejarás de poder crear servicios en campo. ${n === 0
        ? 'Puedes volver a activarlos cuando quieras.'
        : n === 1 ? 'El servicio abierto sigue su curso hasta cerrarse.' : `Los ${n} servicios abiertos siguen su curso hasta cerrarse.`}`,
      campoApagarConfirmar: 'Desactivar',
      cancelar: 'Cancelar',
      horas: (h) => `${h} horas`,
      salud: 'Salud de la empresa en Inicio',
      saludAyuda: 'La frase junto al saludo de Inicio resume el estado de la operación. Aquí decides cuánto puede esperar un ticket sin técnico antes de marcarlo como un problema.',
      saludSinAsignar: 'Ticket sin técnico: avisar tras',
      saludSinAsignarOpcion: (min) => duracionCorta(Number(min)),
    },

    cuenta: {
      perfil: 'Perfil',
      perfilAyuda: 'Tu nombre aparece en el encabezado y en el historial de acciones.',
      nombre: 'Nombre',
      correo: 'Correo corporativo',
      rol: 'Rol',
      roles: { administrador: 'Administrador', socio: 'Administrador principal', tecnico: 'Técnico', empleado: 'Empleado base' },
      idioma: 'Idioma de la plataforma',
      idiomaAyuda: 'Se recuerda en este dispositivo.',
      seguridad: 'Seguridad',
      claveTitulo: 'Cambiar contraseña',
      claveAyuda: (correo) => `Se enviará un enlace a ${correo} para elegir una contraseña nueva.`,
      claveBoton: 'Enviar enlace',
      claveOk: 'Enlace enviado',
      claveOkMensaje: (correo) => `Revisa la bandeja de ${correo} (y la carpeta de spam).`,
      cerrarSesion: 'Cerrar sesión',
      cerrarSesionAyuda: 'Termina la sesión y limpia los datos guardados en este dispositivo.',
      nombreOk: 'Perfil actualizado',
      nombreOkMensaje: 'Tu nombre se actualizó.',
    },
  },
  en: {
    titulo: 'Settings',
    subtitulo: 'Company and account settings so Fixent runs smoothly.',
    pestanas: { inicio: 'Getting started', empresa: 'Company', operacion: 'Operations', cuenta: 'My account' },
    soloLectura: 'Only the Principal administrator can change company settings.',
    sinRed: 'No connection: changes require a network.',
    guardar: 'Save changes',
    guardando: 'Saving...',
    guardadoTitulo: 'Settings saved',
    guardadoMensaje: 'The changes are now active for the whole company.',
    errorTitulo: 'Could not save',
    errorMensaje: 'Check your connection and permissions, then try again.',

    inicio: {
      titulo: 'Ready to operate',
      avance: (hechos, total) => `${hechos} of ${total} steps ready`,
      completo: 'All set: Fixent can now receive and route tickets.',
      pendiente: 'Complete the pending steps so every ticket reaches the right technician.',
      ir: 'Go',
      pasos: {
        especialidades: {
          titulo: 'Create specialties',
          ok: (n) => `${n} ${n === 1 ? 'specialty created' : 'specialties created'}.`,
          falta: 'Define the work areas (Electrical, Plumbing...). Tickets are routed with them.',
          accion: 'Team and specialties',
        },
        tecnicos: {
          titulo: 'Register technicians with a specialty',
          ok: (enlazados, activos) => `${enlazados} of ${activos} active technicians have a specialty and will receive auto-assignment.`,
          falta: 'Register active technicians and give them a specialty from the matrix.',
          parcial: (sinEsp) => `${sinEsp} active ${sinEsp === 1 ? 'technician has' : 'technicians have'} no matrix specialty: edit and save them to link it.`,
          accion: 'Team and specialties',
        },
        qrs: {
          titulo: 'Generate QR labels',
          ok: (n) => `${n} ${n === 1 ? 'label registered' : 'labels registered'}.`,
          falta: 'Create the label for each asset or zone and print it to stick on site.',
          accion: 'Settings and QR codes',
        },
        qrEspecialidad: {
          titulo: 'Assign a specialty to labels',
          ok: (con, total) => `${con} of ${total} labels have a specialty: their tickets arrive classified.`,
          falta: 'Pick the specialty of each label so tickets arrive classified for the technician.',
          accion: 'Registered labels',
        },
        // Optional step (RD-106): it only shows with more than one site and administration can dismiss it.
        sedeBase: {
          titulo: 'Assign by each technician\u2019s site',
          opcional: 'Optional',
          ayuda: 'Assigns first to the person who works at the ticket\u2019s site.',
          conteo: (n, total) => `${n} of ${total} ${total === 1 ? 'technician' : 'technicians'} with a home site.`,
          sinTecnicos: 'There are no active technicians yet.',
          ninguno: 'Assignment by site is not active.',
          algunos: 'It only applies to those technicians.',
          uno: 'That person will receive their site\u2019s tickets first.',
          accion: 'Team and specialties',
          descartar: 'Dismiss step',
          restablecer: 'Restore step',
          descartado: 'Dismissed step',
          descartadoTitulo: 'Step dismissed',
          descartadoMensaje: 'It no longer counts as pending. You can restore it any time.',
          restablecidoTitulo: 'Step restored',
          restablecidoMensaje: 'It counts again among the getting started steps.',
        },
      },
    },

    empresa: {
      identidad: 'Company identity',
      identidadAyuda: 'How your company is presented in Fixent.',
      nombre: 'Company name',
      etiquetas: 'QR labels',
      etiquetasAyuda: 'Your name and logo can replace the Fixent brand in the header of the labels you print.',
      mostrar: 'Show my company on labels',
      mostrarAyuda: 'Off: the label carries the Fixent brand.',
      mostrarAyudaActivo: 'On: the label carries your name and logo.',
      logo: 'Logo',
      logoAyuda: 'PNG, JPG, WEBP or SVG up to 2 MB. It is resized automatically.',
      elegirLogo: 'Choose logo',
      cambiarLogo: 'Change logo',
      quitarLogo: 'Remove logo',
      procesando: 'Processing image...',
      logoErrores: {
        LOGO_TIPO: 'Format not allowed. Use PNG, JPG, WEBP or SVG.',
        LOGO_PESO: 'The image is larger than 2 MB.',
        LOGO_ILEGIBLE: 'The image could not be read. Choose another one.',
        LOGO_GRANDE: 'The image is too complex. Use a simpler logo.',
      },
      vistaPrevia: 'Preview',
      vistaPreviaAyuda: 'Sample label with your identity.',
      ejemplo: { Sede: 'Main Site', Piso: 'Floor 1', Zona: 'Zone A', Equipo: 'Sample asset' },
    },

    operacion: {
      sla: 'Base SLA for new specialties',
      slaAyuda: 'Maximum response hours suggested when creating a specialty. Each specialty can adjust its own SLA.',
      slaEtiqueta: 'Max SLA (hours)',
      auto: 'Automatic ticket assignment',
      autoAyuda: 'Each ticket goes to an active technician of its specialty. Whoever works at the ticket\u2019s site goes first and, among them, whoever has the fewest open tasks. It runs while an administrator has the panel open.',
      autoActiva: 'On: tickets with a specialty are assigned automatically.',
      autoInactiva: 'Off: every ticket is assigned manually.',
      limiteCarga: 'Maximum open tasks per technician',
      limiteCargaAyuda: 'When a technician reaches this number, the system assigns the next available technician. If everyone reaches it, the ticket stays in the Open inbox.',
      limiteCargaOpcion: (n) => `${n} tasks`,
      campo: 'Field services',
      campoAyuda: 'Work at a client\'s site, with no QR label. Only administration creates and assigns them.',
      campoActivo: 'On: you can create field services from New ticket.',
      campoInactivo: 'Off: field services cannot be created.',
      tolerancia: 'Punctuality tolerance',
      toleranciaAyuda: 'A technician arrives on time if they start the task within this period after the scheduled time. Arriving early is never counted as late.',
      toleranciaOpcion: (min) => `${min} minutes`,
      campoApagarTitulo: 'Turn off field services?',
      campoApagarMensaje: (n) => `You will no longer be able to create field services. ${n === 0
        ? 'You can turn them back on at any time.'
        : n === 1 ? 'The open service continues until it is closed.' : `The ${n} open services continue until they are closed.`}`,
      campoApagarConfirmar: 'Turn off',
      cancelar: 'Cancel',
      horas: (h) => `${h} hours`,
      salud: 'Company health on Home',
      saludAyuda: 'The phrase next to the Home greeting sums up how operations are doing. Here you decide how long a ticket can wait without a technician before it is flagged.',
      saludSinAsignar: 'Ticket without a technician: warn after',
      saludSinAsignarOpcion: (min) => duracionCorta(Number(min)),
    },

    cuenta: {
      perfil: 'Profile',
      perfilAyuda: 'Your name appears in the header and in the action history.',
      nombre: 'Name',
      correo: 'Corporate email',
      rol: 'Role',
      roles: { administrador: 'Administrator', socio: 'Principal administrator', tecnico: 'Technician', empleado: 'Base employee' },
      idioma: 'Platform language',
      idiomaAyuda: 'Remembered on this device.',
      seguridad: 'Security',
      claveTitulo: 'Change password',
      claveAyuda: (correo) => `A link will be sent to ${correo} to choose a new password.`,
      claveBoton: 'Send link',
      claveOk: 'Link sent',
      claveOkMensaje: (correo) => `Check the inbox of ${correo} (and the spam folder).`,
      cerrarSesion: 'Sign out',
      cerrarSesionAyuda: 'Ends the session and clears the data stored on this device.',
      nombreOk: 'Profile updated',
      nombreOkMensaje: 'Your name was updated.',
    },
  },
};

const CLASE_ETIQUETA = 'mb-2 block text-xs font-bold uppercase tracking-wider text-slate-700';
const CLASE_CAMPO = 'w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-60';
const CLASE_BOTON_PRIMARIO = 'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-cyan-500/10 transition-all hover:-translate-y-0.5 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 disabled:grayscale disabled:shadow-none';
const CLASE_ENLACE_TEXTO = 'mt-2 block text-sm font-bold text-slate-500 underline-offset-2 transition-colors hover:text-slate-800 hover:underline disabled:pointer-events-none disabled:opacity-50';
const CLASE_BOTON_SECUNDARIO = 'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50';

const PESTANAS = ['inicio', 'empresa', 'operacion', 'cuenta'];
const ICONOS_PESTANA = { inicio: Rocket, empresa: Building2, operacion: Timer, cuenta: UserRound };

const Tarjeta = ({ icono: Icono, titulo, ayuda, children, className = '' }) => (
  <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:p-6 ${className}`}>
    <div className="mb-5 flex items-start gap-3">
      {Icono && (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-cyan-100 bg-cyan-50">
          <Icono className="h-5 w-5 text-cyan-600" />
        </div>
      )}
      <div className="min-w-0">
        <h2 className="text-base font-bold tracking-tight text-slate-900">{titulo}</h2>
        {ayuda && <p className="mt-0.5 text-sm font-medium text-slate-600">{ayuda}</p>}
      </div>
    </div>
    {children}
  </section>
);

const Interruptor = ({ activo, onChange, deshabilitado, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={activo}
    aria-label={ariaLabel}
    onClick={() => onChange(!activo)}
    disabled={deshabilitado}
    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/50 disabled:cursor-not-allowed disabled:opacity-50 ${activo ? 'bg-cyan-500' : 'bg-slate-300'}`}
  >
    <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${activo ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
  </button>
);

const AvisoSoloLectura = ({ texto }) => (
  <p className="mb-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-600">
    <ShieldCheck className="h-4 w-4 shrink-0 text-slate-500" /> {texto}
  </p>
);

/* ------------------------------------------------------------------ Puesta en marcha */
function PuestaEnMarcha({
  t, esAdmin, puedeConfigurar, isOffline, idCuenta, omitidos, especialidades, tecnicos, etiquetas, cargandoEtiquetas, irASeccion, irAPestanaQR, onNotificar,
}) {
  const ti = t.inicio;
  const faseEtiquetas = useEsqueleto(cargandoEtiquetas); // esqueleto de carga (RD-066)
  const [guardandoPaso, setGuardandoPaso] = useState(false);
  const idsEspecialidad = new Set(especialidades.map((e) => e.id));
  const tecnicosActivos = tecnicos.filter((p) => p.estado === 'Activo');
  const enlazados = tecnicosActivos.filter((p) => idsDeEspecialidad(p).some((id) => idsEspecialidad.has(id)));
  const etiquetasConEspecialidad = etiquetas.filter((e) => idsEspecialidad.has(e.ID_Especialidad));
  // Paso opcional de la sede base (RD-106): se decide cuando ya se sabe cuántas sedes hay, es decir, con las etiquetas cargadas.
  const sede = estadoPasoSedeBase({ ubicaciones: etiquetas, personal: tecnicos, omitidos });
  const etiquetasListas = faseEtiquetas === 'listo';
  const ts = ti.pasos.sedeBase;

  const cambiarOmision = async (omitir) => {
    if (!puedeConfigurar || isOffline || guardandoPaso || !idCuenta) return;
    setGuardandoPaso(true);
    const nuevos = omitir ? [...new Set([...omitidos, PASO_SEDE_BASE])] : omitidos.filter((paso) => paso !== PASO_SEDE_BASE);
    try {
      await actualizarConfiguracionCuenta(idCuenta, { pasosOmitidos: nuevos });
      onNotificar({
        tipo: 'sistema',
        titulo: { es: TEXTOS.es.inicio.pasos.sedeBase[omitir ? 'descartadoTitulo' : 'restablecidoTitulo'], en: TEXTOS.en.inicio.pasos.sedeBase[omitir ? 'descartadoTitulo' : 'restablecidoTitulo'] },
        mensaje: { es: TEXTOS.es.inicio.pasos.sedeBase[omitir ? 'descartadoMensaje' : 'restablecidoMensaje'], en: TEXTOS.en.inicio.pasos.sedeBase[omitir ? 'descartadoMensaje' : 'restablecidoMensaje'] },
        tiempo: { es: 'Justo ahora', en: 'Just now' },
      });
    } catch (error) {
      console.error('[Fixent][Configuración] No se pudo cambiar el paso de la puesta en marcha:', error);
      onNotificar({
        tipo: 'alerta',
        titulo: { es: TEXTOS.es.errorTitulo, en: TEXTOS.en.errorTitulo },
        mensaje: { es: TEXTOS.es.errorMensaje, en: TEXTOS.en.errorMensaje },
        tiempo: { es: 'Justo ahora', en: 'Just now' },
      });
    } finally {
      setGuardandoPaso(false);
    }
  };

  const pasos = [
    {
      clave: 'especialidades',
      listo: especialidades.length > 0,
      detalle: especialidades.length > 0 ? ti.pasos.especialidades.ok(especialidades.length) : ti.pasos.especialidades.falta,
      ir: () => irASeccion('equipo'),
    },
    {
      clave: 'tecnicos',
      listo: enlazados.length > 0,
      detalle: enlazados.length > 0
        ? ti.pasos.tecnicos.ok(enlazados.length, tecnicosActivos.length)
        : ti.pasos.tecnicos.falta,
      aviso: enlazados.length > 0 && enlazados.length < tecnicosActivos.length
        ? ti.pasos.tecnicos.parcial(tecnicosActivos.length - enlazados.length)
        : null,
      ir: () => irASeccion('equipo'),
    },
    {
      clave: 'qrs',
      listo: etiquetas.length > 0,
      detalle: etiquetas.length > 0 ? ti.pasos.qrs.ok(etiquetas.length) : ti.pasos.qrs.falta,
      ir: () => irASeccion('qrs'),
    },
    {
      clave: 'qrEspecialidad',
      listo: etiquetas.length > 0 && etiquetasConEspecialidad.length === etiquetas.length,
      detalle: etiquetas.length > 0 && etiquetasConEspecialidad.length > 0
        ? ti.pasos.qrEspecialidad.ok(etiquetasConEspecialidad.length, etiquetas.length)
        : ti.pasos.qrEspecialidad.falta,
      ir: () => irAPestanaQR(),
    },
    ...(etiquetasListas && sede.visible ? [{
      clave: 'sedeBase',
      opcional: true,
      listo: sede.listo,
      ayuda: ts.ayuda,
      detalle: sede.total === 0 ? ts.sinTecnicos : ts.conteo(sede.conSede, sede.total),
      aviso: { ninguno: sede.total > 0 ? ts.ninguno : null, algunos: ts.algunos, uno: ts.uno }[sede.estado] ?? null,
      ir: () => irASeccion('equipo'),
    }] : []),
  ];

  const hechos = pasos.filter((p) => p.listo).length;
  const porcentaje = Math.round((hechos / pasos.length) * 100);

  return (
    <Tarjeta icono={Rocket} titulo={ti.titulo} ayuda={hechos === pasos.length ? ti.completo : ti.pendiente}>
      <div className="mb-5">
        <div className="mb-2 flex items-center justify-between text-sm font-bold text-slate-700">
          <span>{ti.avance(hechos, pasos.length)}</span>
          <span className="text-cyan-700">{porcentaje}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={porcentaje} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-gradient-to-r from-cyan-600 to-cyan-400 transition-all duration-500" style={{ width: `${porcentaje}%` }} />
        </div>
      </div>

      <ul className="divide-y divide-slate-100">
        {pasos.map((paso) => {
          const textos = ti.pasos[paso.clave];
          const Icono = paso.listo ? CheckCircle2 : Circle;
          return (
            <li key={paso.clave} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <Icono className={`mt-0.5 h-5 w-5 shrink-0 ${paso.listo ? 'text-emerald-500' : 'text-slate-300'}`} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold text-slate-900">
                    {textos.titulo}
                    {paso.opcional && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500">{textos.opcional}</span>}
                  </p>
                  {paso.ayuda && <p className="text-sm font-medium text-slate-600">{paso.ayuda}</p>}
                  {faseEtiquetas !== 'listo' && paso.clave.startsWith('qr')
                    ? <div className="flex h-5 items-center">{faseEtiquetas === 'esqueleto' && <Bloque className="h-3.5 w-48 max-w-full" />}</div>
                    : <p className="text-sm font-medium text-slate-600">{paso.detalle}</p>}
                  {paso.aviso && <p className="mt-1 text-sm font-semibold text-orange-700">{paso.aviso}</p>}
                  {paso.opcional && puedeConfigurar && (
                    <button type="button" onClick={() => cambiarOmision(true)} disabled={isOffline || guardandoPaso} className={CLASE_ENLACE_TEXTO}>
                      {textos.descartar}
                    </button>
                  )}
                </div>
              </div>
              {esAdmin && (
                <button type="button" onClick={paso.ir} className={`${CLASE_BOTON_SECUNDARIO} self-start sm:self-auto`}>
                  {textos.accion} <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {etiquetasListas && sede.aplica && sede.omitido && (
        <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 text-sm font-medium text-slate-500">
            <span className="font-bold">{ts.descartado}:</span> {ts.titulo}
          </p>
          {puedeConfigurar && (
            <button type="button" onClick={() => cambiarOmision(false)} disabled={isOffline || guardandoPaso} className={`${CLASE_BOTON_SECUNDARIO} self-start sm:self-auto`}>
              {ts.restablecer}
            </button>
          )}
        </div>
      )}
    </Tarjeta>
  );
}

/* ------------------------------------------------------------------ Empresa */
function PestanaEmpresa({ t, idioma, config, puedeConfigurar, isOffline, idCuenta, onNotificar }) {
  const te = t.empresa;
  const [nombre, setNombre] = useState(config.nombreEmpresa);
  const [mostrar, setMostrar] = useState(config.etiquetaMostrarEmpresa);
  const [logo, setLogo] = useState(config.etiquetaLogo);
  const [errorLogo, setErrorLogo] = useState('');
  const [procesando, setProcesando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const entradaArchivoRef = useRef(null);

  const nombreLimpio = sanearTexto(nombre, NOMBRE_EMPRESA_MAX);
  const hayCambios = nombreLimpio !== config.nombreEmpresa || mostrar !== config.etiquetaMostrarEmpresa || logo !== config.etiquetaLogo;
  const puedeEditar = puedeConfigurar && !isOffline;

  const elegirLogo = async (evento) => {
    const archivo = evento.target.files?.[0];
    evento.target.value = '';
    if (!archivo) return;
    setErrorLogo('');
    setProcesando(true);
    try {
      setLogo(await procesarLogo(archivo));
    } catch (error) {
      setErrorLogo(te.logoErrores[error.message] ?? te.logoErrores.LOGO_ILEGIBLE);
    } finally {
      setProcesando(false);
    }
  };

  const guardar = async (evento) => {
    evento.preventDefault();
    if (!puedeEditar || !hayCambios || guardando || !nombreLimpio || !idCuenta) return;
    setGuardando(true);
    try {
      await actualizarConfiguracionCuenta(idCuenta, { nombreEmpresa: nombreLimpio, etiquetaMostrarEmpresa: mostrar, etiquetaLogo: logo });
      onNotificar({
        tipo: 'sistema',
        titulo: { es: TEXTOS.es.guardadoTitulo, en: TEXTOS.en.guardadoTitulo },
        mensaje: { es: TEXTOS.es.guardadoMensaje, en: TEXTOS.en.guardadoMensaje },
        tiempo: { es: 'Justo ahora', en: 'Just now' },
      });
    } catch (error) {
      console.error('[Fixent][Configuración] No se pudo guardar la empresa:', error);
      onNotificar({
        tipo: 'alerta',
        titulo: { es: TEXTOS.es.errorTitulo, en: TEXTOS.en.errorTitulo },
        mensaje: { es: TEXTOS.es.errorMensaje, en: TEXTOS.en.errorMensaje },
        tiempo: { es: 'Justo ahora', en: 'Just now' },
      });
    } finally {
      setGuardando(false);
    }
  };

  const etiquetaEjemplo = {
    id: 'ejemplo',
    url: `${window.location.origin}/reportar/ejemplo`,
    ...te.ejemplo,
  };
  const identidadVista = mostrar && (nombreLimpio || logo) ? { nombre: nombreLimpio, logo: logo || null } : null;

  return (
    <form onSubmit={guardar} className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-6">
        {!puedeConfigurar && <AvisoSoloLectura texto={t.soloLectura} />}
        <Tarjeta icono={Building2} titulo={te.identidad} ayuda={te.identidadAyuda}>
          <label htmlFor="config-empresa-nombre" className={CLASE_ETIQUETA}>{te.nombre}</label>
          <input
            id="config-empresa-nombre"
            type="text"
            required
            maxLength={NOMBRE_EMPRESA_MAX}
            autoComplete="organization"
            value={nombre}
            onChange={(e) => setNombre(e.target.value.replace(CARACTERES_CONTROL, ''))}
            disabled={!puedeEditar || guardando}
            className={CLASE_CAMPO}
          />
        </Tarjeta>

        <Tarjeta icono={ImagePlus} titulo={te.etiquetas} ayuda={te.etiquetasAyuda}>
          <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900">{te.mostrar}</p>
              <p className="text-sm font-medium text-slate-600">{mostrar ? te.mostrarAyudaActivo : te.mostrarAyuda}</p>
            </div>
            <Interruptor activo={mostrar} onChange={setMostrar} deshabilitado={!puedeEditar || guardando} ariaLabel={te.mostrar} />
          </div>

          <div className="mt-5">
            <p className={CLASE_ETIQUETA}>{te.logo}</p>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                {logo
                  ? <img src={logo} alt={te.logo} className="max-h-full max-w-full object-contain" />
                  : <ImagePlus className="h-7 w-7 text-slate-300" aria-hidden="true" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="mb-3 text-sm font-medium text-slate-600">{procesando ? te.procesando : te.logoAyuda}</p>
                <div className="flex flex-wrap gap-2">
                  <input ref={entradaArchivoRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={elegirLogo} className="sr-only" tabIndex={-1} aria-hidden="true" />
                  <button type="button" onClick={() => entradaArchivoRef.current?.click()} disabled={!puedeEditar || guardando || procesando} className={CLASE_BOTON_SECUNDARIO}>
                    <ImagePlus className="h-4 w-4" /> {logo ? te.cambiarLogo : te.elegirLogo}
                  </button>
                  {logo && (
                    <button type="button" onClick={() => setLogo('')} disabled={!puedeEditar || guardando} className={CLASE_BOTON_SECUNDARIO}>
                      <Trash2 className="h-4 w-4" /> {te.quitarLogo}
                    </button>
                  )}
                </div>
                {errorLogo && <p role="alert" className="mt-3 text-sm font-semibold text-red-600">{errorLogo}</p>}
              </div>
            </div>
          </div>
        </Tarjeta>

        {puedeConfigurar && (
          <div className="flex flex-wrap items-center gap-4">
            <button type="submit" disabled={!puedeEditar || !hayCambios || guardando || procesando || !nombreLimpio} className={CLASE_BOTON_PRIMARIO}>
              <Save className="h-4 w-4" /> {guardando ? t.guardando : t.guardar}
            </button>
            {isOffline && <p className="text-sm font-semibold text-orange-700">{t.sinRed}</p>}
          </div>
        )}
      </div>

      <Tarjeta titulo={te.vistaPrevia} ayuda={te.vistaPreviaAyuda} className="self-start">
        <div className="flex justify-center rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          <EtiquetaQR etiqueta={etiquetaEjemplo} idioma={idioma} identidad={identidadVista} className="h-[360px] w-auto" />
        </div>
      </Tarjeta>
    </form>
  );
}

/* ------------------------------------------------------------------ Operación */
function PestanaOperacion({ t, config, puedeConfigurar, isOffline, idCuenta, serviciosAbiertos, onNotificar }) {
  const to = t.operacion;
  const [sla, setSla] = useState(config.slaBaseHoras);
  const [guardando, setGuardando] = useState(false);
  const puedeEditar = puedeConfigurar && !isOffline;
  const [auto, setAuto] = useState(config.autoAsignacion);
  const [saludSinAsignar, setSaludSinAsignar] = useState(config.saludSinAsignarMin);
  const [campo, setCampo] = useState(config.serviciosEnCampo);
  const [tolerancia, setTolerancia] = useState(config.toleranciaPuntualidadMin);
  const [limiteCarga, setLimiteCarga] = useState(config.limiteCargaTecnico);
  const [confirmandoApagar, setConfirmandoApagar] = useState(false);
  const hayCambios = sla !== config.slaBaseHoras || auto !== config.autoAsignacion
    || saludSinAsignar !== config.saludSinAsignarMin || campo !== config.serviciosEnCampo
    || tolerancia !== config.toleranciaPuntualidadMin || limiteCarga !== config.limiteCargaTecnico;

  const persistir = async () => {
    setGuardando(true);
    try {
      // Solo viaja lo que cambió (RD-108): así cambiar un ajuste no depende de que las reglas conozcan los demás campos.
      await actualizarConfiguracionCuenta(idCuenta, {
        ...(sla !== config.slaBaseHoras ? { slaBaseHoras: sla } : {}),
        ...(auto !== config.autoAsignacion ? { autoAsignacion: auto } : {}),
        ...(saludSinAsignar !== config.saludSinAsignarMin ? { saludSinAsignarMin: saludSinAsignar } : {}),
        ...(campo !== config.serviciosEnCampo ? { serviciosEnCampo: campo } : {}),
        ...(tolerancia !== config.toleranciaPuntualidadMin ? { toleranciaPuntualidadMin: tolerancia } : {}),
        ...(limiteCarga !== config.limiteCargaTecnico ? { limiteCargaTecnico: limiteCarga } : {}),
      });
      onNotificar({
        tipo: 'sistema',
        titulo: { es: TEXTOS.es.guardadoTitulo, en: TEXTOS.en.guardadoTitulo },
        mensaje: { es: TEXTOS.es.guardadoMensaje, en: TEXTOS.en.guardadoMensaje },
        tiempo: { es: 'Justo ahora', en: 'Just now' },
      });
    } catch (error) {
      console.error('[Fixent][Configuración] No se pudo guardar la operación:', error);
      onNotificar({
        tipo: 'alerta',
        titulo: { es: TEXTOS.es.errorTitulo, en: TEXTOS.en.errorTitulo },
        mensaje: { es: TEXTOS.es.errorMensaje, en: TEXTOS.en.errorMensaje },
        tiempo: { es: 'Justo ahora', en: 'Just now' },
      });
    } finally {
      setGuardando(false);
    }
  };

  const guardar = (evento) => {
    evento.preventDefault();
    if (!puedeEditar || !hayCambios || guardando || !idCuenta) return;
    // Apagar los servicios en campo pide confirmar: deja de poder crearse uno nuevo (los abiertos siguen).
    if (config.serviciosEnCampo && !campo) {
      setConfirmandoApagar(true);
      return;
    }
    persistir();
  };

  return (
    <form onSubmit={guardar} className="max-w-3xl space-y-6">
      {!puedeConfigurar && <AvisoSoloLectura texto={t.soloLectura} />}
      <Tarjeta icono={Timer} titulo={to.sla} ayuda={to.slaAyuda}>
        <label htmlFor="config-sla" className={CLASE_ETIQUETA}>{to.slaEtiqueta}</label>
        <div className="max-w-xs">
          <Desplegable
            id="config-sla"
            valor={sla}
            onChange={setSla}
            deshabilitado={!puedeEditar || guardando}
            opciones={SLA_OPCIONES.map((h) => ({ valor: h, etiqueta: to.horas(h) }))}
          />
        </div>
      </Tarjeta>
      <Tarjeta icono={Workflow} titulo={to.auto} ayuda={to.autoAyuda}>
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="min-w-0 text-sm font-medium text-slate-600">{auto ? to.autoActiva : to.autoInactiva}</p>
          <Interruptor activo={auto} onChange={setAuto} deshabilitado={!puedeEditar || guardando} ariaLabel={to.auto} />
        </div>
        {auto && (
          <div className="mt-4 sm:max-w-sm">
            <label htmlFor="config-limite-carga" className={CLASE_ETIQUETA}>{to.limiteCarga}</label>
            <Desplegable
              id="config-limite-carga"
              valor={limiteCarga}
              onChange={setLimiteCarga}
              deshabilitado={!puedeEditar || guardando}
              opciones={LIMITE_CARGA_OPCIONES.map((n) => ({ valor: n, etiqueta: to.limiteCargaOpcion(n) }))}
            />
            <p className="mt-1.5 text-xs font-medium text-slate-500">{to.limiteCargaAyuda}</p>
          </div>
        )}
      </Tarjeta>
      <Tarjeta icono={Truck} titulo={to.campo} ayuda={to.campoAyuda}>
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="min-w-0 text-sm font-medium text-slate-600">{campo ? to.campoActivo : to.campoInactivo}</p>
          <Interruptor activo={campo} onChange={setCampo} deshabilitado={!puedeEditar || guardando} ariaLabel={to.campo} />
        </div>
        {campo && (
          <div className="mt-4 sm:max-w-sm">
            <label htmlFor="config-tolerancia" className={CLASE_ETIQUETA}>{to.tolerancia}</label>
            <Desplegable
              id="config-tolerancia"
              valor={tolerancia}
              onChange={setTolerancia}
              deshabilitado={!puedeEditar || guardando}
              opciones={TOLERANCIA_PUNTUALIDAD_OPCIONES.map((min) => ({ valor: min, etiqueta: to.toleranciaOpcion(min) }))}
            />
            <p className="mt-1.5 text-xs font-medium text-slate-500">{to.toleranciaAyuda}</p>
          </div>
        )}
      </Tarjeta>
      <Tarjeta icono={Activity} titulo={to.salud} ayuda={to.saludAyuda}>
        <div className="grid grid-cols-1 gap-4 sm:max-w-sm">
          <div>
            <label htmlFor="config-salud-sin-asignar" className={CLASE_ETIQUETA}>{to.saludSinAsignar}</label>
            <Desplegable
              id="config-salud-sin-asignar"
              valor={saludSinAsignar}
              onChange={setSaludSinAsignar}
              deshabilitado={!puedeEditar || guardando}
              opciones={SALUD_SIN_ASIGNAR_OPCIONES.map((min) => ({ valor: min, etiqueta: to.saludSinAsignarOpcion(min) }))}
            />
          </div>
        </div>
      </Tarjeta>
      {puedeConfigurar && (
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" disabled={!puedeEditar || !hayCambios || guardando} className={CLASE_BOTON_PRIMARIO}>
            <Save className="h-4 w-4" /> {guardando ? t.guardando : t.guardar}
          </button>
          {isOffline && <p className="text-sm font-semibold text-orange-700">{t.sinRed}</p>}
        </div>
      )}
      <ModalConfirmacion
        abierto={confirmandoApagar}
        tono="informativo"
        titulo={to.campoApagarTitulo}
        mensaje={to.campoApagarMensaje(serviciosAbiertos)}
        textoConfirmar={to.campoApagarConfirmar}
        textoCancelar={to.cancelar}
        onCancelar={() => setConfirmandoApagar(false)}
        onConfirmar={() => {
          setConfirmandoApagar(false);
          persistir();
        }}
      />
    </form>
  );
}

/* ------------------------------------------------------------------ Mi cuenta */
function PestanaCuenta({ t, idioma, setIdioma, perfil, usuario, isOffline, onNotificar }) {
  const tc = t.cuenta;
  const nombreActual = perfil?.nombre || usuario?.displayName || '';
  const correo = perfil?.email || usuario?.email || '';
  const [nombre, setNombre] = useState(nombreActual);
  const [guardando, setGuardando] = useState(false);
  const [enviandoClave, setEnviandoClave] = useState(false);
  const nombreLimpio = sanearTexto(nombre, 80);
  const hayCambios = nombreLimpio.length >= 2 && nombreLimpio !== nombreActual;

  const avisarError = () =>
    onNotificar({
      tipo: 'alerta',
      titulo: { es: TEXTOS.es.errorTitulo, en: TEXTOS.en.errorTitulo },
      mensaje: { es: TEXTOS.es.errorMensaje, en: TEXTOS.en.errorMensaje },
      tiempo: { es: 'Justo ahora', en: 'Just now' },
    });

  const guardarNombre = async (evento) => {
    evento.preventDefault();
    if (!hayCambios || guardando || isOffline || !usuario?.uid) return;
    setGuardando(true);
    try {
      await actualizarNombrePerfil(usuario.uid, nombreLimpio);
      onNotificar({
        tipo: 'sistema',
        titulo: { es: TEXTOS.es.cuenta.nombreOk, en: TEXTOS.en.cuenta.nombreOk },
        mensaje: { es: TEXTOS.es.cuenta.nombreOkMensaje, en: TEXTOS.en.cuenta.nombreOkMensaje },
        tiempo: { es: 'Justo ahora', en: 'Just now' },
      });
    } catch (error) {
      console.error('[Fixent][Configuración] No se pudo guardar el perfil:', error);
      avisarError();
    } finally {
      setGuardando(false);
    }
  };

  const enviarClave = async () => {
    if (!correo || enviandoClave || isOffline) return;
    setEnviandoClave(true);
    try {
      await solicitarCambioDeClave(correo);
      onNotificar({
        tipo: 'sistema',
        titulo: { es: TEXTOS.es.cuenta.claveOk, en: TEXTOS.en.cuenta.claveOk },
        mensaje: { es: TEXTOS.es.cuenta.claveOkMensaje(correo), en: TEXTOS.en.cuenta.claveOkMensaje(correo) },
        tiempo: { es: 'Justo ahora', en: 'Just now' },
      });
    } catch (error) {
      console.error('[Fixent][Configuración] No se pudo enviar el enlace de clave:', error);
      avisarError();
    } finally {
      setEnviandoClave(false);
    }
  };

  const cerrarSesion = async () => {
    try {
      await cerrarSesionSegura();
    } catch (error) {
      console.error('[Fixent][Sesión] Cierre de sesión fallido:', error);
      avisarError();
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <form onSubmit={guardarNombre}>
        <Tarjeta icono={UserRound} titulo={tc.perfil} ayuda={tc.perfilAyuda}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="config-nombre" className={CLASE_ETIQUETA}>{tc.nombre}</label>
              <input
                id="config-nombre"
                type="text"
                required
                minLength={2}
                maxLength={80}
                autoComplete="name"
                value={nombre}
                onChange={(e) => setNombre(e.target.value.replace(CARACTERES_CONTROL, ''))}
                disabled={guardando || isOffline}
                className={CLASE_CAMPO}
              />
            </div>
            <div>
              <p className={CLASE_ETIQUETA}>{tc.correo}</p>
              <p className="fx-texto rounded-xl border border-slate-200 bg-slate-100/60 px-4 py-2.5 text-sm font-medium text-slate-600">{correo}</p>
            </div>
            <div>
              <p className={CLASE_ETIQUETA}>{tc.rol}</p>
              <p className="rounded-xl border border-slate-200 bg-slate-100/60 px-4 py-2.5 text-sm font-medium text-slate-600">{tc.roles[perfil?.rol] ?? perfil?.rol ?? ''}</p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <button type="submit" disabled={!hayCambios || guardando || isOffline} className={CLASE_BOTON_PRIMARIO}>
              <Save className="h-4 w-4" /> {guardando ? t.guardando : t.guardar}
            </button>
            {isOffline && <p className="text-sm font-semibold text-orange-700">{t.sinRed}</p>}
          </div>
        </Tarjeta>
      </form>

      <Tarjeta icono={Globe} titulo={tc.idioma} ayuda={tc.idiomaAyuda}>
        <div className="flex max-w-sm gap-2">
          {['es', 'en'].map((codigo) => (
            <button
              key={codigo}
              type="button"
              onClick={() => setIdioma(codigo)}
              aria-pressed={idioma === codigo}
              className={`flex-1 rounded-xl border py-2.5 text-sm font-bold transition-colors ${idioma === codigo ? 'border-cyan-500 bg-cyan-50 text-cyan-700' : 'border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-300'}`}
            >
              {codigo === 'es' ? 'Español' : 'English'}
            </button>
          ))}
        </div>
      </Tarjeta>

      <Tarjeta icono={ShieldCheck} titulo={tc.seguridad}>
        <div className="divide-y divide-slate-100">
          <div className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-slate-900">{tc.claveTitulo}</p>
                <p className="text-sm font-medium text-slate-600">{tc.claveAyuda(correo)}</p>
              </div>
            </div>
            <button type="button" onClick={enviarClave} disabled={!correo || enviandoClave || isOffline} className={`${CLASE_BOTON_SECUNDARIO} self-start sm:self-auto`}>
              {enviandoClave ? t.guardando : tc.claveBoton}
            </button>
          </div>
          <div className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <LogOut className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-slate-900">{tc.cerrarSesion}</p>
                <p className="text-sm font-medium text-slate-600">{tc.cerrarSesionAyuda}</p>
              </div>
            </div>
            <button type="button" onClick={cerrarSesion} className="inline-flex items-center justify-center gap-2 self-start whitespace-nowrap rounded-xl border border-red-100 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-600 transition-colors hover:bg-red-100 active:scale-[0.98] sm:self-auto">
              <LogOut className="h-4 w-4" /> {tc.cerrarSesion}
            </button>
          </div>
        </div>
      </Tarjeta>
    </div>
  );
}

/**
 * Pantalla de Configuración (reemplaza al panel deslizante). La pestaña activa vive en la URL
 * (?pestana=empresa) para que sobreviva a F5 y a «Atrás», igual que el resto de secciones.
 */
export default function SeccionConfiguracion({
  idioma = 'es', setIdioma, isOffline = false, cuenta, perfil, usuario, idCuenta,
  especialidades = [], tecnicos = [], serviciosAbiertos = 0, irASeccion, onNotificar,
}) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  // Ambos niveles de administración ven la puesta en marcha; solo el principal edita la empresa.
  const esAdmin = esRolGerencial(perfil?.rol);
  const puedeConfigurar = esPrincipal(perfil?.rol);
  const config = leerConfiguracion(cuenta);

  const [parametrosUrl, setParametrosUrl] = useSearchParams();
  const pestanaUrl = parametrosUrl.get('pestana');
  const pestana = PESTANAS.includes(pestanaUrl) ? pestanaUrl : 'inicio';
  const cambiarPestana = (destino) =>
    setParametrosUrl((previo) => {
      const siguiente = new URLSearchParams(previo);
      siguiente.set('pestana', destino);
      return siguiente;
    });

  const { datos: etiquetas, cargando: cargandoEtiquetas } = useColeccionDeCuenta({
    coleccion: COLECCIONES.UBICACIONES_QR,
    idCuenta: idCuenta || null,
  });

  // Ir a las etiquetas registradas con la pestaña del registro ya elegida.
  const irAPestanaQR = () => {
    setParametrosUrl({ seccion: 'qrs', vista: 'registro' });
  };

  return (
    <div className="space-y-5">
      <EncabezadoSeccion titulo={t.titulo} descripcion={t.subtitulo}>
        <PestanasSeccion
          ariaLabel={t.titulo}
          activa={pestana}
          onCambiar={cambiarPestana}
          pestanas={PESTANAS.map((clave) => ({ clave, etiqueta: t.pestanas[clave], icono: ICONOS_PESTANA[clave] }))}
        />
      </EncabezadoSeccion>

      <CambioSuave clave={pestana}>
      {pestana === 'inicio' && (
        <div className="max-w-3xl">
          <PuestaEnMarcha
            t={t}
            esAdmin={esAdmin}
            especialidades={especialidades}
            tecnicos={tecnicos}
            etiquetas={etiquetas}
            cargandoEtiquetas={cargandoEtiquetas && Boolean(idCuenta)}
            irASeccion={irASeccion}
            irAPestanaQR={irAPestanaQR}
            puedeConfigurar={puedeConfigurar}
            isOffline={isOffline}
            idCuenta={idCuenta}
            omitidos={config.pasosOmitidos}
            onNotificar={onNotificar}
          />
        </div>
      )}
      {pestana === 'empresa' && (
        <PestanaEmpresa
          key={`${config.nombreEmpresa}|${config.etiquetaMostrarEmpresa}|${config.etiquetaLogo.length}`}
          t={t} idioma={idioma} config={config} puedeConfigurar={puedeConfigurar} isOffline={isOffline} idCuenta={idCuenta} onNotificar={onNotificar}
        />
      )}
      {pestana === 'operacion' && (
        <PestanaOperacion key={`${config.slaBaseHoras}-${config.autoAsignacion}-${config.saludSinAsignarMin}-${config.serviciosEnCampo}-${config.toleranciaPuntualidadMin}-${config.limiteCargaTecnico}`} t={t} config={config} puedeConfigurar={puedeConfigurar} isOffline={isOffline} idCuenta={idCuenta} serviciosAbiertos={serviciosAbiertos} onNotificar={onNotificar} />
      )}
      {pestana === 'cuenta' && (
        <PestanaCuenta t={t} idioma={idioma} setIdioma={setIdioma} perfil={perfil} usuario={usuario} isOffline={isOffline} onNotificar={onNotificar} />
      )}
      </CambioSuave>
    </div>
  );
}
