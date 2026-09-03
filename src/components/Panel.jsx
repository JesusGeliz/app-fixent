import { useState, useEffect, useRef } from 'react';
import { 
  Inbox, PlusCircle, Users, Search, Bell, PenLine, Menu, X, Mail, LogOut, PieChart, Settings, Globe, XCircle, LayoutDashboard, FileDown, Volume2, VolumeX,
  Wrench, Layers, User, Handshake, Lock, WifiOff, Wifi, Activity, Save, SearchX, SlidersHorizontal, Briefcase, ShieldCheck, CheckCircle2, AlertCircle, Clock, Check, MailOpen, AlertTriangle, ChevronDown, ChevronUp, RotateCcw, QrCode
} from 'lucide-react';
import { auth, db } from '../firebase';
import { signOut } from 'firebase/auth';
import { collection, addDoc, onSnapshot, query, orderBy, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { motion, AnimatePresence } from 'framer-motion'; 
import FixentLogo from './FixentLogo';
import GeneradorQR from './GeneradorQR';
import { useEstadoRed } from '../hooks/useEstadoRed';

// === MAPA DE SECCIONES (navegación de primer nivel) ===
// Cada entrada del sidebar y la miga de pan se derivan de aquí, de modo que añadir
// un módulo nuevo (HU-01, HU-03...) sea una sola entrada en este mapa.
const SECCIONES = {
  equipo: { es: 'Equipo & Especialidades', en: 'Team & Specialties', icono: Users },
  qrs: { es: 'Configuración & QRs', en: 'Settings & QRs', icono: QrCode },
  notificaciones: { es: 'Centro de Notificaciones', en: 'Notifications Center', icono: Bell },
};

const EnlaceSeccion = ({ icono: Icono, etiqueta, activo, onClick }) => (
  <button
    onClick={onClick}
    className={`relative w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg overflow-hidden transition-colors text-left ${activo ? 'bg-slate-800/80 text-white font-semibold' : 'text-slate-400 font-medium hover:text-slate-200 hover:bg-slate-800/50'}`}
  >
    {activo && <div className="absolute left-0 top-0 bottom-0 w-1 bg-cyan-500" />}
    <Icono className={`h-5 w-5 shrink-0 ${activo ? 'text-cyan-400' : ''}`} /> {etiqueta}
  </button>
);

export default function PanelControl() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Navegación de primer nivel (clave de SECCIONES) y pestañas internas de la
  // sección de equipo. Separar ambos ejes evita que una pestaña pueda "apagar"
  // una sección completa.
  const [seccionActiva, setSeccionActiva] = useState('equipo');
  const [tabActiva, setTabActiva] = useState('tecnicos'); 
  
  // === ESTADO Y PERSISTENCIA DE IDIOMA (i18n) ===
  const [idioma, setIdioma] = useState(() => {
    return localStorage.getItem('fixent_idioma') || 'es';
  });

  useEffect(() => {
    localStorage.setItem('fixent_idioma', idioma);
  }, [idioma]);
  
  // === ESTADOS DEL BUSCADOR GLOBAL Y FILTROS ===
  const [busqueda, setBusqueda] = useState('');
  const [categoriasSeleccionadas, setCategoriasSeleccionadas] = useState([]); 
  const [filtroEstado, setFiltroEstado] = useState('todos'); 
  
  // === ESTADO DE RED (fuente única compartida con el Login) ===
  const { isOffline, conexionRestaurada } = useEstadoRed();
  
  // === ESTADOS DEL MODAL Y FORMULARIO ===
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('usuario'); // Controla si es Usuario o Especialidad
  const [especialidadesBD, setEspecialidadesBD] = useState([]); // Array REAL desde Firebase
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [conexionInestable, setConexionInestable] = useState(false);
  const [borradorRestaurado, setBorradorRestaurado] = useState(false);
  const [formData, setFormData] = useState({ nombre: '', email: '', especialidad: '' });

  // === ESTADOS DE UI (NOTIFICACIONES Y PERFIL) ===
  const [showNotificaciones, setShowNotificaciones] = useState(false);
  const dropdownRef = useRef(null); 
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const profileRef = useRef(null);
  const [toastsActivos, setToastsActivos] = useState([]);
  
  // Variables Críticas del Perfil (SLA, SST, Offline)
  const [syncPendientes, setSyncPendientes] = useState(2); // Simulación temporal de tickets en cola

  // === MOTOR DE AUDIO SINTÉTICO (ZERO-DEPENDENCIES) ===
  const [sonidoActivado, setSonidoActivado] = useState(() => {
    return localStorage.getItem('fixent_sonido') !== 'false'; // Activado por defecto
  });

  useEffect(() => {
    localStorage.setItem('fixent_sonido', sonidoActivado);
  }, [sonidoActivado]);

  const reproducirSonido = (tipo) => {
    if (!sonidoActivado) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioContext();

      if (tipo === 'alerta' || tipo === 'seguridad' || tipo === 'red') {
        // Tono de Alerta Corporativa: "Doble Pulso Industrial" (Acorde)
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = 'square'; // Onda cuadrada filtrada para un sonido más digital/hardware
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
        osc2.frequency.setValueAtTime(783.99, ctx.currentTime); // G5 (Quinta perfecta)

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);

        // Envolvente de volumen para doble pitido seco, cortante y tecnológico (0.2 segundos total)
        gain.gain.setValueAtTime(0, ctx.currentTime);
        // Pulso 1
        gain.gain.linearRampToValueAtTime(0.04, ctx.currentTime + 0.01); // Ataque rápido
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08); // Caída seca
        // Pulso 2
        gain.gain.setValueAtTime(0, ctx.currentTime + 0.1);
        gain.gain.linearRampToValueAtTime(0.04, ctx.currentTime + 0.11);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);

        osc1.start(ctx.currentTime);
        osc2.start(ctx.currentTime);
        osc1.stop(ctx.currentTime + 0.2);
        osc2.stop(ctx.currentTime + 0.2);
      } else {
        // Tono de Sistema: "Haptic Glass Click" (Ultracorto, seco, inspira tecnología)
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        
        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.type = 'sine';
        // Caída drástica de frecuencia para crear un efecto percusivo (golpe en seco)
        osc.frequency.setValueAtTime(1500, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(100, ctx.currentTime + 0.06);

        // Caída drástica de volumen para que no suene como un timbre, sino como un 'clic'
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);

        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.06);
      }
    } catch (e) { console.error("Audio API no soportada por el navegador"); }
  };

  // Persistencia de Turno: Recuerda el estado incluso si el navegador se cierra
  const [estadoTurno, setEstadoTurno] = useState(() => {
    return localStorage.getItem('fixent_estado_turno') || 'inactivo'; // Por defecto iniciamos inactivos
  });
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, nuevoEstado: null, mensaje: '' });
  
  // 1. INICIAN VACÍOS PARA LEER LA NUBE
  const [notificaciones, setNotificaciones] = useState([]); 
  const [tecnicos, setTecnicos] = useState([]); 

  const notificacionesNoLeidas = notificaciones.filter(n => !n.leido && !n.snoozed).length;

  // === ESCUDO RENDERIZADOR Y FORMATEO DE TIEMPO REAL ===
  const obtenerTexto = (campo, lang) => {
    if (!campo) return '';
    if (typeof campo === 'string') return campo;
    return campo[lang] || campo.es || Object.values(campo)[0] || '';
  };

  const formatearFecha = (timestamp, lang) => {
    if (!timestamp) return '';
    const fecha = new Date(timestamp);
    return new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-US', {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    }).format(fecha);
  };

  const obtenerTiempoRelativo = (timestamp, lang) => {
    if (!timestamp) return lang === 'es' ? 'Justo ahora' : 'Just now';
    const segundos = Math.floor((Date.now() - timestamp) / 1000);
    if (segundos < 60) return lang === 'es' ? 'Justo ahora' : 'Just now';
    const minutos = Math.floor(segundos / 60);
    if (minutos < 60) return lang === 'es' ? `Hace ${minutos} min` : `${minutos} min ago`;
    const horas = Math.floor(minutos / 60);
    if (horas < 24) return lang === 'es' ? `Hace ${horas} h` : `${horas} h ago`;
    const dias = Math.floor(horas / 24);
    return lang === 'es' ? `Hace ${dias} d` : `${dias} d ago`;
  };

  // 2. ESCUCHAS EN TIEMPO REAL A FIREBASE (CON SANITIZACIÓN)
  useEffect(() => {
    const qNotifs = query(collection(db, "notificaciones"), orderBy("timestamp", "desc"));
    const unSubNotifs = onSnapshot(qNotifs, (snap) => {
      setNotificaciones(snap.docs.map(d => {
        const data = d.data();
        return {
          id: d.id,
          tipo: data.tipo || 'sistema',
          titulo: data.titulo || { es: 'Alerta', en: 'Alert' },
          mensaje: data.mensaje || { es: 'Sin descripción.', en: 'No description.' },
          tiempo: data.tiempo || { es: 'Reciente', en: 'Recent' },
          leido: data.leido || false,
          snoozed: data.snoozed || false,
          expandido: data.expandido || false,
          snoozeUntil: data.snoozeUntil || null,
          timestamp: data.timestamp,
          ...data
        };
      }));
    }, (error) => console.error("Error Notifs:", error));

    // === NUEVA CONEXIÓN REAL A FIREBASE PARA ESPECIALIDADES ===
    const qEsp = query(collection(db, "matriz_especialidades"), orderBy("fechaCreacion", "desc"));
    const unSubEsp = onSnapshot(qEsp, (snap) => {
      setEspecialidadesBD(snap.docs.map(d => ({
        id: d.id,
        nombre: d.data().nombre || 'Sin Nombre',
        sla_base: d.data().sla_base || '24',
        tipo_ruteo: d.data().tipo_ruteo || 'automatico',
        estado: d.data().estado || 'Activa',
        ...d.data()
      })));
    }, (error) => console.error("Error Especialidades:", error));

    const qTecs = query(collection(db, "tecnicos"), orderBy("fechaCreacion", "desc"));
    const unSubTecs = onSnapshot(qTecs, (snap) => {
      setTecnicos(snap.docs.map(d => {
        const data = d.data();
        return {
          id: d.id,
          nombre: data.nombre || 'Usuario Desconocido',
          email: data.email || 'sin-correo@fixent.coop',
          estado: data.estado || 'Inactivo',
          especialidad: data.especialidad || 'General',
          tickets: data.tickets || 0,
          ...data
        };
      }));
    }, (error) => console.error("Error Técnicos:", error));

    return () => { unSubNotifs(); unSubTecs(); unSubEsp(); };
  }, []);

// 3. DESPERTADOR GLOBAL PERSISTENTE (RELOJ EN LA NUBE)
  useEffect(() => {
    const interval = setInterval(() => {
      const ahora = Date.now();
      notificaciones.forEach(async (n) => {
        if (n.snoozed && n.snoozeUntil && ahora >= n.snoozeUntil) {
          try {
            await updateDoc(doc(db, "notificaciones", n.id), { 
              snoozed: false, snoozeUntil: null, leido: false, timestamp: ahora 
            });
            
            const toastId = `rec-${n.id}`;
            setToastsActivos(prev => {
              if (prev.some(t => t.id === toastId)) return prev;
              return [...prev, {
                ...n, id: toastId, accionEspecial: 'recordatorio',
                titulo: {
                  es: 'Recordatorio: ' + obtenerTexto(n.titulo, 'es'), 
                  en: 'Reminder: ' + obtenerTexto(n.titulo, 'en')
                },
                tiempo: {es: 'Justo ahora', en: 'Just now'}
              }];
            });
            setTimeout(() => setToastsActivos(prev => prev.filter(t => t.id !== toastId)), 6000);
          } catch(e) { console.error(e); }
        }
      });
    }, 3000); 
    return () => clearInterval(interval);
  }, [notificaciones]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) setShowNotificaciones(false);
      if (profileRef.current && !profileRef.current.contains(event.target)) setShowProfileMenu(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // 4. FUNCIONES DE NOTIFICACIONES Y WFM (WORKFORCE MANAGEMENT)
  const lanzarToast = async (nuevaAlerta, accionEspecial = null) => {
    const toastData = { ...nuevaAlerta, accionEspecial, id: Date.now() }; 
    reproducirSonido(nuevaAlerta.tipo); // Disparo de audio situacional
    if (!accionEspecial) {
      try {
        await addDoc(collection(db, "notificaciones"), {
          tipo: nuevaAlerta.tipo, titulo: nuevaAlerta.titulo, mensaje: nuevaAlerta.mensaje,
          tiempo: nuevaAlerta.tiempo, leido: false, snoozed: false, expandido: false, timestamp: Date.now()
        });
      } catch (e) { console.error("Error BD:", e); }
    }
    setToastsActivos(prev => {
      if (prev.some(t => t.id === toastData.id)) return prev;
      return [...prev, toastData];
    });
    setTimeout(() => { setToastsActivos(prev => prev.filter(t => t.id !== toastData.id)); }, 6000);
  };

  // Motor Lógico de los 3 Estados
  const solicitarCambioTurno = (nuevoEstado) => {
    if (nuevoEstado === estadoTurno) return;

    // REGLA DE NEGOCIO (State Machine): No se puede pausar si está Inactivo
    if (estadoTurno === 'inactivo' && nuevoEstado === 'pausado') {
      lanzarToast({
        tipo: 'alerta',
        titulo: {es: 'Acción no permitida', en: 'Action not allowed'},
        mensaje: {es: 'Debe iniciar su turno (Activo) para poder pausarlo.', en: 'You must start your shift (Active) before pausing.'},
        tiempo: {es: 'Justo ahora', en: 'Just now'}
      });
      return; // Bloquea la ejecución y no abre el modal
    }

    let mensajeConf = '';
    if (nuevoEstado === 'activo') mensajeConf = idioma === 'es' ? '¿Iniciar jornada operativa? Comenzará a recibir asignaciones y tickets en el sistema.' : 'Start shift? You will begin receiving assignments and tickets in the system.';
    if (nuevoEstado === 'pausado') mensajeConf = idioma === 'es' ? '¿Pausar turno? Sus tiempos de respuesta se congelarán temporalmente.' : 'Pause shift? Your response times will freeze temporarily.';
    if (nuevoEstado === 'inactivo') mensajeConf = idioma === 'es' ? '¿Finalizar jornada? Terminará su turno de hoy y dejará de recibir asignaciones.' : 'End shift? Your daily shift will end and assignments will stop.';

    setConfirmModal({ isOpen: true, nuevoEstado, mensaje: mensajeConf });
  };

  const ejecutarCambioTurno = async () => {
    const { nuevoEstado } = confirmModal;
    
    // 1. Actualizamos la interfaz y la memoria local del navegador
    setEstadoTurno(nuevoEstado);
    localStorage.setItem('fixent_estado_turno', nuevoEstado);
    setConfirmModal({ isOpen: false, nuevoEstado: null, mensaje: '' });

    // 2. Registro Silencioso en Base de Datos (Auditoría Real en Firebase)
    try {
      await addDoc(collection(db, "registros_turno"), {
        usuario: "Jesus Geliz", // ID del técnico/administrador
        rol: "Administrador / Socio",
        accion: nuevoEstado,
        timestamp: Date.now()
      });
    } catch (error) {
      console.error("Error registrando auditoría de turno:", error);
    }

    // 3. Feedback Visual Inmediato (Toast flotante, pero NO ensucia la campana)
    lanzarToast({
      tipo: 'sistema',
      titulo: {es: 'Estado Actualizado', en: 'Status Updated'},
      mensaje: {es: `Su turno ahora está: ${nuevoEstado.toUpperCase()}`, en: `Your shift is now: ${nuevoEstado.toUpperCase()}`},
      tiempo: {es: 'Justo ahora', en: 'Just now'}
    }, 'info_local'); // 'info_local' garantiza que solo sea un popup visual, sin ir a la campana
  };

  const cancelarCambioTurno = () => setConfirmModal({ isOpen: false, nuevoEstado: null, mensaje: '' });

  const removerToast = (id) => setToastsActivos(prev => prev.filter(t => t.id !== id));

  const marcarTodasComoLeidas = () => {
    notificaciones.filter(n => !n.leido).forEach(async (n) => {
      try { await updateDoc(doc(db, "notificaciones", n.id), { leido: true }); } catch(e){}
    });
    lanzarToast({
      tipo: 'sistema', titulo: {es: 'Bandeja Actualizada', en: 'Inbox Updated'},
      mensaje: {es: 'Notificaciones marcadas como leídas en la nube.', en: 'Notifications marked as read in the cloud.'},
      tiempo: {es: 'Justo ahora', en: 'Just now'}
    }, 'info');
  };

  const deshacerMarcarLeidas = (toastId) => { removerToast(toastId); };

  const toggleLeido = async (id, e, estadoActual) => {
    if(e) e.stopPropagation();
    try { await updateDoc(doc(db, "notificaciones", id), { leido: !estadoActual, snoozed: false }); } catch(err){}
  };

  const posponerNotificacion = async (id, e) => {
    if(e) e.stopPropagation();
    const tiempoDespertar = Date.now() + 15000; 
    try { await updateDoc(doc(db, "notificaciones", id), { snoozed: true, leido: false, snoozeUntil: tiempoDespertar }); } catch(err){}
  };

  const toggleExpandir = async (id, e, estadoActual) => {
    if(e) e.stopPropagation();
    try { await updateDoc(doc(db, "notificaciones", id), { expandido: !estadoActual }); } catch(err){}
  };

  const clickEnNotificacion = async (id, textoActual = '', estadoExpandido) => {
    const textoSeguro = String(textoActual || '');
    const necesitaExpandir = textoSeguro.length > 80 && !estadoExpandido;
    try { 
      await updateDoc(doc(db, "notificaciones", id), { leido: true, snoozed: false, expandido: necesitaExpandir ? true : estadoExpandido }); 
    } catch(err){}
  };

  // Navegación de primer nivel. Limpia la búsqueda global porque su vista tiene
  // precedencia de render sobre cualquier sección, y cierra el sidebar móvil.
  const irASeccion = (seccion) => {
    setSeccionActiva(seccion);
    setSidebarOpen(false);
    setBusqueda('');
    setCategoriasSeleccionadas([]);
    setFiltroEstado('todos');
  };

  const abrirHistorialCompleto = () => {
    setShowNotificaciones(false);
    irASeccion('notificaciones');
  };

  // === FUNCIONES CRUD DE TÉCNICOS (FIREBASE REAL) ===
  const handleGuardarUsuario = async (e) => {
    e.preventDefault();
    if (isOffline || !formData.email) return; 
    setGuardando(true);
    
    // Generamos la clave temporal (8 caracteres alfanuméricos)
    const tempPassword = Math.random().toString(36).slice(-8).toUpperCase();

    try {
      await addDoc(collection(db, "usuarios_provision"), {
        nombre: formData.nombre || 'Nuevo Usuario',
        email: formData.email,
        rol: formData.rol || 'tecnico',
        especialidad: formData.rol === 'tecnico' ? (formData.especialidad || 'General') : 'N/A',
        estado: 'Pendiente Activación',
        passwordTemporal: tempPassword,
        fechaCreacion: Date.now(),
        creadoPor: "ADM-001"
      });

      cerrarModal();
      lanzarToast({
        tipo: 'sistema',
        titulo: {es: 'Acceso Provisionado', en: 'Access Provisioned'},
        mensaje: {
          es: `Credenciales para ${formData.email} generadas. Clave temporal: ${tempPassword}`,
          en: `Credentials for ${formData.email} generated. Temp key: ${tempPassword}`
        }
      });
      setFormData({ nombre: '', email: '', especialidad: '', rol: 'tecnico' });
    } catch (error) { console.error("Error Firebase:", error); } finally { setGuardando(false); }
  };

  const handleEliminarTecnico = async (id) => {
    if(window.confirm(idioma === 'es' ? '¿Está seguro de eliminar este técnico permanentemente?' : 'Are you sure you want to permanently delete this technician?')) {
      try {
        await deleteDoc(doc(db, "tecnicos", id));
        lanzarToast({
          tipo: 'alerta', titulo: {es: 'Técnico Eliminado', en: 'Technician Deleted'},
          mensaje: {es: 'El registro ha sido purgado de la base de datos.', en: 'The record has been purged from the database.'},
          tiempo: {es: 'Justo ahora', en: 'Just now'}
        });
      } catch (error) { console.error("Error borrando:", error); }
    }
  };

  const getEstiloNotificacion = (tipo) => {
    switch(tipo) {
      case 'seguridad': return { bg: 'bg-red-50', border: 'border-red-500', icon: ShieldCheck, color: 'text-red-500' };
      case 'alerta': return { bg: 'bg-orange-50', border: 'border-orange-500', icon: AlertTriangle, color: 'text-orange-500' };
      case 'operacion': return { bg: 'bg-indigo-50', border: 'border-indigo-500', icon: Briefcase, color: 'text-indigo-500' };
      case 'sistema': return { bg: 'bg-cyan-50', border: 'border-cyan-500', icon: CheckCircle2, color: 'text-cyan-500' };
      case 'red': return { bg: 'bg-yellow-50', border: 'border-yellow-500', icon: Activity, color: 'text-yellow-600' };
      default: return { bg: 'bg-slate-50', border: 'border-slate-500', icon: Bell, color: 'text-slate-500' };
    }
  };

  // === ARREGLOS DE DATOS VACIADOS PARA BÚSQUEDA REAL ===
  const [empleados] = useState([]);
  const [socios] = useState([]);
  const especialidadesDisponibles = ['Hidráulico', 'Eléctrico', 'HVAC', 'Obra Civil', 'Estructural'];

  // === EFECTO DE AUTOGUARDADO (la vigilancia de red vive en useEstadoRed) ===
  useEffect(() => {
    const borrador = localStorage.getItem('fixent_draft_tecnico');
    if (borrador) { try { setFormData(JSON.parse(borrador)); } catch(e){} }
  }, []);

  const handleInputChange = (campo, valor) => {
    const nuevosDatos = { ...formData, [campo]: valor };
    setFormData(nuevosDatos); localStorage.setItem('fixent_draft_tecnico', JSON.stringify(nuevosDatos)); 
  };

  const abrirModal = (param = 'tecnico') => {
    // Modo Lectura: ningún formulario de aprovisionamiento se abre sin red.
    if (isOffline) return;

    if (param === 'especialidad') {
      setModalMode('especialidad');
      setFormData({ nombre: '', sla: '24', ruteo: 'automatico' }); // Formulario para nueva área
    } else {
      setModalMode('usuario');
      setFormData({ nombre: '', email: '', especialidad: 'General', rol: param }); // Formulario de personal
    }
    setIsModalOpen(true);
    if (param !== 'especialidad' && (formData.nombre || formData.email)) { setBorradorRestaurado(true); setTimeout(() => setBorradorRestaurado(false), 6000); }
  };

  // === FUNCIÓN QUE GUARDA LA ESPECIALIDAD REAL EN FIREBASE ===
  const handleGuardarEspecialidad = async (e) => {
    e.preventDefault();
    if (isOffline || !formData.nombre) return;
    setGuardando(true);
    try {
      // Inyección directa a la base de datos real
      await addDoc(collection(db, "matriz_especialidades"), {
        nombre: formData.nombre,
        sla_base: formData.sla || '24',
        tipo_ruteo: formData.ruteo || 'automatico',
        estado: 'Activa',
        fechaCreacion: Date.now(),
        creadoPor: "Administrador / Socio"
      });
      cerrarModal();
      lanzarToast({
        tipo: 'sistema',
        titulo: {es: 'Área Operativa Creada', en: 'Operational Area Created'},
        mensaje: {es: `"${formData.nombre}" guardada en la base de datos.`, en: `"${formData.nombre}" saved to database.`},
        tiempo: {es: 'Justo ahora', en: 'Just now'}
      });
    } catch (error) { console.error("Error Firebase:", error); } finally { setGuardando(false); }
  };

  const cerrarModal = () => { setIsModalOpen(false); setBorradorRestaurado(false); };

  // === BUSCADOR GLOBAL NORMALIZADO Y BLINDADO ===
  const normalizarTexto = (texto) => String(texto || '').normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const isSearching = busqueda.trim().length > 0;
  const terminoBusqueda = normalizarTexto(busqueda);
  
  const matchBusqueda = (item) => Object.values(item).some(val => val != null && normalizarTexto(val).includes(terminoBusqueda));
  const matchEstado = (item) => filtroEstado === 'todos' || (item.estado || '').toLowerCase() === (idioma === 'es' ? filtroEstado : filtroEstado === 'activo' ? 'active' : 'inactive');
  const mostrarCategoria = (categoria) => categoriasSeleccionadas.length === 0 || categoriasSeleccionadas.includes(categoria);

  const tecnicosFiltrados = tecnicos.filter(t => matchBusqueda(t) && matchEstado(t));
  const empleadosFiltrados = empleados.filter(e => matchBusqueda(e) && matchEstado(e));
  const sociosFiltrados = socios.filter(s => matchBusqueda(s) && matchEstado(s));
  const especialidadesFiltradas = especialidadesDisponibles.filter(esp => normalizarTexto(esp).includes(terminoBusqueda));

  const totalResultados = 
    (mostrarCategoria('tecnicos') ? tecnicosFiltrados.length : 0) +
    (mostrarCategoria('especialidades') ? especialidadesFiltradas.length : 0) +
    (mostrarCategoria('empleados') ? empleadosFiltrados.length : 0) +
    (mostrarCategoria('socios') ? sociosFiltrados.length : 0);

  const toggleCategoria = (categoria) => {
    if (categoria === 'todas') return setCategoriasSeleccionadas([]);
    if (categoriasSeleccionadas.includes(categoria)) setCategoriasSeleccionadas(categoriasSeleccionadas.filter(c => c !== categoria));
    else setCategoriasSeleccionadas([...categoriasSeleccionadas, categoria]);
  };

  // === DICCIONARIOS DE TRADUCCIÓN CORPORATIVA ===
  const traducirEstado = (estado) => {
    const e = String(estado || '').toLowerCase();
    if (e === 'activo' || e === 'active') return idioma === 'es' ? 'Activo' : 'Active';
    if (e === 'inactivo' || e === 'inactive') return idioma === 'es' ? 'Inactivo' : 'Inactive';
    return estado;
  };

  const traducirEspecialidad = (esp) => {
    if (idioma === 'es') return esp;
    const dict = { 'Hidráulico': 'Hydraulic', 'Eléctrico': 'Electrical', 'Obra Civil': 'Civil Work', 'Estructural': 'Structural', 'HVAC': 'HVAC' };
    return dict[esp] || esp;
  };

  const traducirRol = (rol) => {
    if (idioma === 'es') return rol;
    const dict = { 'Administrador / Socio': 'Administrator / Partner', 'Socio Inversor': 'Investing Partner' };
    return dict[rol] || rol;
  };
  
  const traducirDepto = (depto) => {
    if (idioma === 'es') return depto;
    const dict = { 'Mantenimiento': 'Maintenance', 'Logística': 'Logistics' };
    return dict[depto] || depto;
  };

  return (
    // INYECCIÓN DE ANTIALIASED
    <div className="flex h-screen bg-[#F8FAFC] font-sans antialiased text-slate-900 selection:bg-cyan-500/30 overflow-hidden relative">

      {/* === SISTEMA DE TOASTS FLOTANTES === */}
      <div className="fixed bottom-6 right-6 z-[120] flex flex-col gap-3 pointer-events-none">
        <AnimatePresence>
          {toastsActivos.map((toast) => {
            const Estilo = getEstiloNotificacion(toast.tipo);
            const Icono = Estilo.icon;
            return (
              <motion.div 
                key={toast.id}
                initial={{ opacity: 0, y: 50, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 100, scale: 0.9 }}
                className="w-80 bg-white rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.15)] border border-slate-200 overflow-hidden pointer-events-auto flex"
              >
                <div className={`w-1.5 ${Estilo.border} border-l-4`} />
                <div className="p-4 flex-1 flex flex-col gap-2">
                  <div className="flex gap-3">
                    <div className={`shrink-0 mt-0.5 ${Estilo.color}`}>
                      <div className={`h-8 w-8 rounded-full ${Estilo.bg} flex items-center justify-center`}>
                        <Icono className="h-4 w-4" />
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                     <p className="text-sm font-bold text-slate-900 mb-0.5 tracking-tight">{obtenerTexto(toast.titulo, idioma)}</p>
                     <p className="text-xs font-medium text-slate-500 leading-relaxed line-clamp-2">{obtenerTexto(toast.mensaje, idioma)}</p>
                    </div>
                    <button onClick={() => removerToast(toast.id)} className="shrink-0 text-slate-400 hover:text-slate-600 transition-colors self-start">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  {toast.accionEspecial === 'deshacer_lectura' && (
                    <div className="ml-[44px] mt-1">
                      <button 
                        onClick={() => deshacerMarcarLeidas(toast.id)}
                        className="flex items-center gap-1.5 text-xs font-bold text-cyan-700 hover:text-cyan-800 bg-cyan-50 px-3 py-1.5 rounded-lg border border-cyan-100 transition-colors"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> {idioma === 'es' ? 'Deshacer acción' : 'Undo action'}
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* === MODAL DE CONFIRMACIÓN CORPORATIVA (FIXENT) === */}
      <AnimatePresence>
        {confirmModal.isOpen && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 10 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden p-6"
            >
              <div className="flex items-center gap-4 mb-4">
                <div className="h-12 w-12 rounded-full bg-cyan-50 flex items-center justify-center border border-cyan-100 shrink-0">
                  <AlertCircle className="h-6 w-6 text-cyan-600" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 tracking-tight">{idioma === 'es' ? 'Confirmar Acción' : 'Confirm Action'}</h3>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{idioma === 'es' ? 'Control de Turno' : 'Shift Control'}</p>
                </div>
              </div>
              <p className="text-sm font-medium text-slate-600 mb-6 leading-relaxed">{confirmModal.mensaje}</p>
              <div className="flex gap-3">
                <button onClick={cancelarCambioTurno} className="flex-1 py-2.5 text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors">{idioma === 'es' ? 'Cancelar' : 'Cancel'}</button>
                <button onClick={ejecutarCambioTurno} className="group relative flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 py-2.5 text-sm font-semibold text-white shadow-md shadow-cyan-500/10 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-cyan-500/20 active:scale-[0.98] overflow-hidden">
                  <div className="absolute inset-0 translate-x-[-100%] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-[100%] group-active:translate-x-[100%]" />
                  <span className="relative z-10 flex items-center justify-center gap-2"><CheckCircle2 className="h-4.5 w-4.5" /> {idioma === 'es' ? 'Confirmar' : 'Confirm'}</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* === MODAL DE APROVISIONAMIENTO === */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 10 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50 shrink-0">
                <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                  {modalMode === 'especialidad' 
                    ? (idioma === 'es' ? 'Nueva Área Operativa' : 'New Operational Area') 
                    : (idioma === 'es' ? 'Aprovisionar Usuario' : 'Provision User')}
                </h3>
                <button onClick={cerrarModal} disabled={guardando} className="text-slate-400 hover:text-red-500 transition-colors disabled:opacity-50"><XCircle className="h-5 w-5" /></button>
              </div>
              
              <div className="overflow-y-auto custom-scrollbar p-6">
                <div className="space-y-3 mb-5">
                  {isOffline && <div className="flex gap-3 rounded-xl border border-orange-200 bg-orange-50 p-4 text-orange-700"><WifiOff className="h-5 w-5 shrink-0" /><div className="flex flex-col gap-1"><p className="text-sm font-bold">{idioma === 'es' ? 'Sin conexión a red' : 'No network connection'}</p><p className="text-xs font-medium leading-relaxed">{idioma === 'es' ? 'Sus datos están a salvo. El envío está bloqueado.' : 'Your data is safe. Sending is blocked.'}</p></div></div>}
                  {conexionRestaurada && !isOffline && <div className="flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-700"><Wifi className="h-5 w-5 shrink-0" /><p className="text-sm font-medium leading-relaxed">{idioma === 'es' ? 'Conexión restaurada. Sistema en línea.' : 'Connection restored. System online.'}</p></div>}
                  {conexionInestable && !isOffline && <div className="flex gap-3 rounded-xl border border-yellow-200 bg-yellow-50 p-4 text-yellow-800"><Activity className="h-5 w-5 shrink-0 animate-pulse mt-0.5" /><p className="text-sm font-semibold leading-relaxed">{idioma === 'es' ? 'Conexión inestable. Guardando, por favor espere...' : 'Unstable connection. Saving, please wait...'}</p></div>}
                  {borradorRestaurado && modalMode === 'usuario' && <div className="flex gap-3 rounded-xl border border-cyan-200 bg-cyan-50 p-4 text-cyan-800"><Save className="h-5 w-5 shrink-0 mt-0.5 text-cyan-600" /><p className="text-sm font-semibold leading-relaxed">{idioma === 'es' ? 'Restauración de sesión exitosa.' : 'Session restoration successful.'}</p></div>}
                </div>
                
                {modalMode === 'especialidad' ? (
                  /* ====== FORMULARIO ESPECIALIDADES ====== */
                  <form onSubmit={handleGuardarEspecialidad} className="space-y-5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">{idioma === 'es' ? 'Nombre del Área Operativa' : 'Operational Area Name'}</label>
                      <input type="text" required placeholder={idioma === 'es' ? 'Ej. Redes Contra Incendio' : 'Ex. Fire Networks'} value={formData.nombre} onChange={(e) => handleInputChange('nombre', e.target.value)} disabled={guardando} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">{idioma === 'es' ? 'SLA Máximo (Horas)' : 'Max SLA (Hours)'}</label>
                        <select value={formData.sla} onChange={(e) => handleInputChange('sla', e.target.value)} disabled={guardando} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500">
                          <option value="2">2 Horas</option>
                          <option value="4">4 Horas</option>
                          <option value="12">12 Horas</option>
                          <option value="24">24 Horas</option>
                          <option value="48">48 Horas</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">{idioma === 'es' ? 'Asignación' : 'Assignment'}</label>
                        <select value={formData.ruteo} onChange={(e) => handleInputChange('ruteo', e.target.value)} disabled={guardando} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500">
                          <option value="automatico">{idioma === 'es' ? 'Automática (Ruteo)' : 'Auto (Routing)'}</option>
                          <option value="manual">{idioma === 'es' ? 'Manual' : 'Manual'}</option>
                        </select>
                      </div>
                    </div>
                    <div className="p-4 bg-cyan-50 rounded-xl border border-cyan-100 flex gap-3">
                      <Layers className="h-5 w-5 text-cyan-600 shrink-0" />
                      <p className="text-[10px] font-bold text-cyan-800 leading-tight">
                        {idioma === 'es' 
                          ? 'Al registrar esta área, estará disponible inmediatamente para que los técnicos la vinculen a su perfil.' 
                          : 'Upon registering this area, it will be immediately available for technicians to link to their profile.'}
                      </p>
                    </div>
                    <div className="pt-4 flex gap-3">
                      <button type="button" onClick={cerrarModal} className="flex-1 py-2.5 text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors">{idioma === 'es' ? 'Cancelar' : 'Cancel'}</button>
                      <button type="submit" disabled={guardando} className="flex-1 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-cyan-600 to-cyan-400 rounded-xl shadow-md shadow-cyan-500/20 active:scale-[0.98] transition-all">
                        {guardando ? (idioma === 'es' ? 'Guardando...' : 'Saving...') : (idioma === 'es' ? 'Registrar Área' : 'Register Area')}
                      </button>
                    </div>
                  </form>
                ) : (
                  /* ====== FORMULARIO USUARIOS ====== */
                  <form onSubmit={handleGuardarUsuario} className="space-y-5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                        {idioma === 'es' ? 'Nombre Completo' : 'Full Name'}
                      </label>
                      <input type="text" required placeholder="Ej. Juan Pérez" value={formData.nombre} onChange={(e) => handleInputChange('nombre', e.target.value)} disabled={guardando} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500" />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                        {idioma === 'es' ? 'Correo de Invitación' : 'Invitation Email'}
                      </label>
                      <input type="email" required placeholder="usuario@fixent.coop" value={formData.email} onChange={(e) => handleInputChange('email', e.target.value)} disabled={guardando} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500" />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">{idioma === 'es' ? 'Rol Asignado' : 'Assigned Role'}</label>
                        <div className="py-2.5 px-4 bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 uppercase tracking-tight">
                          {formData.rol === 'socio' ? (idioma === 'es' ? 'Admin / Socio' : 'Admin / Partner') : 
                           formData.rol === 'empleado' ? (idioma === 'es' ? 'Empleado Base' : 'Base Employee') : 
                           (idioma === 'es' ? 'Técnico Operativo' : 'Field Technician')}
                        </div>
                      </div>
                      {formData.rol === 'tecnico' && (
                        <div>
                          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">{idioma === 'es' ? 'Especialidad' : 'Specialty'}</label>
                          <select value={formData.especialidad} onChange={(e) => handleInputChange('especialidad', e.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 px-3 text-sm font-medium outline-none focus:border-cyan-500">
                            <option value="General">General</option>
                            {/* Leemos desde la Base de Datos con protección */}
                            {(especialidadesBD || []).map(esp => <option key={esp.id} value={esp.nombre}>{esp.nombre}</option>)}
                          </select>
                        </div>
                      )}
                    </div>

                    <div className="p-4 bg-amber-50 rounded-xl border border-amber-100 flex gap-3">
                      <Lock className="h-5 w-5 text-amber-600 shrink-0" />
                      <p className="text-[10px] font-bold text-amber-800 leading-tight">
                        {idioma === 'es' 
                          ? 'Se generará una contraseña temporal de un solo uso. El usuario deberá cambiarla obligatoriamente al ingresar.' 
                          : 'A one-time temporary password will be generated. The user must change it upon entry.'}
                      </p>
                    </div>

                    <div className="pt-4 flex gap-3">
                      <button type="button" onClick={cerrarModal} className="flex-1 py-2.5 text-sm font-bold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors">{idioma === 'es' ? 'Cancelar' : 'Cancel'}</button>
                      <button type="submit" disabled={guardando} className="flex-1 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-cyan-600 to-cyan-400 rounded-xl shadow-md shadow-cyan-500/20 active:scale-[0.98] transition-all">
                        {guardando ? (idioma === 'es' ? 'Procesando...' : 'Processing...') : (idioma === 'es' ? 'Enviar Invitación' : 'Send Invitation')}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* === CENTRO DE IDENTIDAD: MODAL DE AJUSTES DE PERFIL === */}
      <AnimatePresence>
        {isProfileModalOpen && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 10 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
            >
              
              {/* ENVOLTORIO DE SCROLL GLOBAL: El scrollbar recorre todo el alto del modal de forma natural */}
              <div className="overflow-y-auto custom-scrollbar w-full">
                <div className="h-28 bg-gradient-to-r from-slate-800 to-slate-900 relative shrink-0 overflow-hidden">
                  
                  {/* Patrón de Malla de Ingeniería (Blueprint sutil) */}
                  <div className="absolute inset-0 bg-[linear-gradient(to_right,#020617_1px,transparent_1px),linear-gradient(to_bottom,#020617_1px,transparent_1px)] bg-[size:1.5rem_1.5rem] opacity-20 pointer-events-none z-0" />
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_right,rgba(6,182,212,0.2),transparent_60%)] pointer-events-none z-0" />
                  
                  {/* Marca de Agua Fixent (Centrada, 3 líneas visibles, ultra-fantasma) */}
                  <div className="absolute -right-4 -top-24 opacity-5 pointer-events-none z-0 mix-blend-overlay">
                    <FixentLogo className="w-[350px] h-[350px] grayscale brightness-0 transform -rotate-12" />
                  </div>

                  {/* Botón de cierre más nítido */}
                  <button onClick={() => setIsProfileModalOpen(false)} className="absolute top-4 right-4 text-slate-300 hover:text-white transition-colors bg-slate-700/50 hover:bg-slate-600/80 p-1.5 rounded-full backdrop-blur-md z-50 border border-slate-600/50">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                
                <div className="px-8 pb-8 pt-0 relative">
                  <div className="flex justify-between items-end -mt-12 mb-6 relative">
                    <div className="relative group cursor-pointer z-50">
                      <div className="h-24 w-24 rounded-2xl bg-white p-1.5 shadow-md ring-1 ring-slate-900/5">
                        <div className="h-full w-full rounded-xl bg-cyan-100 flex items-center justify-center border border-cyan-200 overflow-hidden relative">
                          <span className="text-3xl font-bold text-cyan-700">JG</span>
                          <div className="absolute inset-0 bg-slate-900/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-[2px]"><PenLine className="h-6 w-6 text-white" /></div>
                        </div>
                      </div>
                      <span className={`absolute bottom-0 -right-1 h-6 w-6 rounded-full border-4 border-white shadow-sm ${estadoTurno === 'activo' ? 'bg-emerald-500' : estadoTurno === 'pausado' ? 'bg-amber-500' : 'bg-slate-400'}`}></span>
                    </div>
                    <div className="flex gap-2 pb-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 border border-indigo-100 shadow-sm"><ShieldCheck className="h-3.5 w-3.5"/> {idioma === 'es' ? 'Administrador / Socio' : 'Admin / Partner'}</span>
                    </div>
                  </div>

                  <div className="space-y-6">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 tracking-tight">{idioma === 'es' ? 'Identidad Corporativa' : 'Corporate Identity'}</h3>
                      <p className="text-sm text-slate-500">{idioma === 'es' ? 'Gestione su perfil profesional, capacidades operativas y credenciales de acceso.' : 'Manage your professional profile, operational capabilities, and access credentials.'}</p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      {/* --- SECCIÓN EDITABLE --- */}
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">{idioma === 'es' ? 'Nombre Completo' : 'Full Name'}</label>
                        <input type="text" defaultValue="Jesus Geliz" className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">{idioma === 'es' ? 'Teléfono Móvil' : 'Mobile Phone'}</label>
                        <input type="tel" defaultValue="+57 300 000 0000" className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500" />
                      </div>

                      {/* --- SECCIÓN BLOQUEADA (SISTEMA ADMIN) --- */}
                      <div className="sm:col-span-2 border-t border-slate-100 pt-5 mt-2">
                        <div className="flex items-center gap-2 mb-4">
                          <Lock className="h-4 w-4 text-slate-400" />
                          <h4 className="text-xs font-bold tracking-widest text-slate-400 uppercase">{idioma === 'es' ? 'Credenciales de Administración' : 'Administration Credentials'}</h4>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">{idioma === 'es' ? 'Correo Corporativo' : 'Corporate Email'}</label>
                            <div className="relative">
                              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                              <input type="email" defaultValue="jgeliz@fixent.coop" disabled className="w-full rounded-xl border border-slate-200 bg-slate-100/50 py-2.5 pl-10 pr-4 text-sm font-medium text-slate-500 cursor-not-allowed opacity-70" />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">{idioma === 'es' ? 'ID de Administrador' : 'Admin ID'}</label>
                            <input type="text" defaultValue="ADM-001" disabled className="w-full rounded-xl border border-slate-200 bg-slate-100/50 py-2.5 px-4 text-sm font-bold text-slate-500 cursor-not-allowed opacity-70" />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* --- NUEVAS SECCIONES ENTERPRISE --- */}
                    
                    {/* 1. Preferencias Operativas & Firma */}
                    <div className="pt-6 border-t border-slate-100">
                      <h4 className="text-sm font-bold text-slate-900 mb-4">{idioma === 'es' ? 'Preferencias Operativas' : 'Operational Preferences'}</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">{idioma === 'es' ? 'Huso Horario (Cálculo SLA)' : 'Timezone (SLA Calc)'}</label>
                          <select className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-4 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500">
                            <option>America/Bogota (UTC-5)</option>
                            <option>America/Mexico_City (UTC-6)</option>
                            <option>Europe/Madrid (UTC+1)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">{idioma === 'es' ? 'Firma Digital (Actas)' : 'Digital Signature'}</label>
                          <button className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 py-2.5 px-4 text-sm font-bold text-slate-600 hover:bg-slate-100 hover:text-cyan-600 hover:border-cyan-300 transition-colors">
                            <PenLine className="h-4 w-4" /> {idioma === 'es' ? 'Configurar Firma' : 'Configure Signature'}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* 2. Seguridad Avanzada */}
                    <div className="pt-6 border-t border-slate-100">
                      <h4 className="text-sm font-bold text-slate-900 mb-4">{idioma === 'es' ? 'Seguridad y Accesos' : 'Security & Access'}</h4>
                      <div className="space-y-3">
                        
                        {/* 2FA Toggle */}
                        <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-200">
                          <div className="flex items-start gap-3">
                            <div className="p-2 bg-white rounded-lg shadow-sm border border-slate-100"><ShieldCheck className="h-5 w-5 text-emerald-600" /></div>
                            <div>
                              <p className="text-sm font-bold text-slate-900">{idioma === 'es' ? 'Autenticación de Dos Pasos (2FA)' : 'Two-Factor Authentication (2FA)'}</p>
                              <p className="text-[10px] font-medium text-slate-500 mt-0.5">{idioma === 'es' ? 'Protege su cuenta con código temporal OTP.' : 'Protect your account with an OTP code.'}</p>
                            </div>
                          </div>
                          {/* Toggle visual apagado por defecto */}
                          <div className="relative inline-flex h-5 w-10 items-center rounded-full bg-slate-300 cursor-pointer hover:bg-slate-400 transition-colors">
                            <span className="inline-block h-4 w-4 transform rounded-full bg-white transition-transform translate-x-0.5 shadow-sm" />
                          </div>
                        </div>

                        {/* Notificaciones y Sesiones */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <button className="flex items-center gap-3 p-3 bg-white rounded-xl border border-slate-200 hover:border-cyan-300 hover:shadow-sm transition-all group text-left">
                            <div className="p-1.5 bg-cyan-50 rounded-md text-cyan-600 group-hover:bg-cyan-100 transition-colors"><Bell className="h-4 w-4" /></div>
                            <div>
                              <p className="text-xs font-bold text-slate-900">{idioma === 'es' ? 'Filtro de Notificaciones' : 'Notification Filter'}</p>
                              <p className="text-[10px] font-medium text-slate-500">{idioma === 'es' ? 'Modo: Solo alertas críticas' : 'Mode: Only critical alerts'}</p>
                            </div>
                          </button>
                          
                          <button className="flex items-center gap-3 p-3 bg-white rounded-xl border border-slate-200 hover:border-rose-300 hover:shadow-sm transition-all group text-left">
                            <div className="p-1.5 bg-rose-50 rounded-md text-rose-600 group-hover:bg-rose-100 transition-colors"><Activity className="h-4 w-4" /></div>
                            <div>
                              <p className="text-xs font-bold text-slate-900">{idioma === 'es' ? 'Sesiones Activas (2)' : 'Active Sessions (2)'}</p>
                              <p className="text-[10px] font-medium text-slate-500">{idioma === 'es' ? 'Revisar y revocar accesos' : 'Review and revoke access'}</p>
                            </div>
                          </button>
                        </div>

                      </div>
                    </div>

                    {/* BOTONES DE ACCIÓN (Restaurados) */}
                    <div className="pt-6 border-t border-slate-100 flex justify-end gap-3 mt-4">
                      <button onClick={() => setIsProfileModalOpen(false)} className="px-5 py-2.5 text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors">{idioma === 'es' ? 'Cancelar' : 'Cancel'}</button>
                      <button 
                        onClick={() => {
                          setIsProfileModalOpen(false);
                          lanzarToast({ tipo: 'sistema', titulo: {es: 'Perfil Actualizado', en: 'Profile Updated'}, mensaje: {es: 'Sus datos de identidad han sido sincronizados.', en: 'Your identity data has been synced.'}, tiempo: {es: 'Justo ahora', en: 'Just now'} }, 'info_local');
                        }} 
                        className="px-6 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-cyan-600 to-cyan-400 hover:shadow-lg hover:shadow-cyan-500/30 rounded-xl transition-all active:scale-[0.98] group relative overflow-hidden"
                      >
                        <div className="absolute inset-0 translate-x-[-100%] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-[100%] group-active:translate-x-[100%]" />
                        <span className="relative z-10 flex items-center gap-2"><Save className="h-4.5 w-4.5" /> {idioma === 'es' ? 'Guardar Cambios' : 'Save Changes'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* === SIDEBAR === */}
      {sidebarOpen && <div className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm lg:hidden" onClick={() => setSidebarOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-50 w-[260px] flex flex-col bg-[#0F172A] transform transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_right,rgba(6,182,212,0.05),transparent_70%)] pointer-events-none" />
        <div className="relative z-10 flex items-center justify-between h-20 px-6 border-b border-slate-800/50">
          <div className="flex items-center gap-3"><div className="h-8 w-8"><FixentLogo className="w-full h-full" /></div><span className="text-xl font-bold tracking-tight text-white">Fixent</span></div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-slate-400 hover:text-white transition-colors"><X className="h-6 w-6" /></button>
        </div>
        <nav className="relative z-10 flex-1 px-3 py-6 space-y-7 overflow-y-auto custom-scrollbar">
          <div>
            <h3 className="px-3 text-[10px] font-bold tracking-widest text-slate-500 uppercase mb-2">{idioma === 'es' ? 'Gerencial' : 'Management'}</h3>
            <div className="space-y-1">
              <a href="#" className="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-colors"><LayoutDashboard className="h-5 w-5" /> {idioma === 'es' ? 'Dashboard (Inicio)' : 'Dashboard (Home)'}</a>
              <a href="#" className="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-colors"><PieChart className="h-5 w-5" /> {idioma === 'es' ? 'Estadísticas' : 'Analytics'}</a>
              <a href="#" className="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-colors"><FileDown className="h-5 w-5" /> {idioma === 'es' ? 'Exportación Administractiva' : 'Data Export'}</a>
            </div>
          </div>
          <div>
            <h3 className="px-3 text-[10px] font-bold tracking-widest text-slate-500 uppercase mb-2">{idioma === 'es' ? 'Operativo' : 'Operations'}</h3>
            <div className="space-y-1">
              <a href="#" className="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-colors"><Inbox className="h-5 w-5" /> {idioma === 'es' ? 'Bandejas de Tickets' : 'Ticket Inboxes'}</a>
              <a href="#" className="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-colors"><PlusCircle className="h-5 w-5" /> {idioma === 'es' ? 'Nuevo Reporte' : 'New Report'}</a>
            </div>
          </div>
          <div>
            <h3 className="px-3 text-[10px] font-bold tracking-widest text-slate-500 uppercase mb-2">{idioma === 'es' ? 'Administración' : 'Administration'}</h3>
            <div className="space-y-1">
              {['equipo', 'qrs'].map((clave) => (
                <EnlaceSeccion
                  key={clave}
                  icono={SECCIONES[clave].icono}
                  etiqueta={SECCIONES[clave][idioma] ?? SECCIONES[clave].es}
                  activo={seccionActiva === clave}
                  onClick={() => irASeccion(clave)}
                />
              ))}
            </div>
          </div>
        </nav>
        <div className="relative z-10 p-5 border-t border-slate-800/50 flex items-center justify-between">
          <div className="flex items-center justify-center rounded-lg bg-slate-900/80 px-3 py-2 text-xs font-medium text-slate-500 border border-slate-800">{idioma === 'es' ? 'Versión' : 'Version'} v1.0.0</div>
          <button onClick={() => setIdioma(idioma === 'es' ? 'en' : 'es')} className="flex items-center gap-1.5 rounded-lg bg-slate-900/80 px-3 py-2 text-xs font-bold text-slate-400 hover:text-cyan-400 border border-slate-800 transition-colors group">
            <Globe className="h-4 w-4 group-hover:rotate-12 transition-transform" /> {idioma === 'es' ? 'ES' : 'EN'}
          </button>
        </div>
      </aside>

      {/* === ÁREA DE CONTENIDO PRINCIPAL === */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        <header className="flex items-center justify-between h-20 px-6 lg:px-10 border-b border-slate-200 bg-white/80 backdrop-blur-md z-40 relative shrink-0">
          <div className="flex items-center gap-4">
            <button onClick={() => setSidebarOpen(true)} className="lg:hidden text-slate-500 hover:text-cyan-600 transition-colors"><Menu className="h-6 w-6" /></button>
            <div className="hidden sm:flex items-center text-sm font-medium text-slate-500">
              <span className="text-slate-500 cursor-default">{idioma === 'es' ? 'Administración' : 'Administration'}</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="text-slate-900 font-semibold">{SECCIONES[seccionActiva][idioma] ?? SECCIONES[seccionActiva].es}</span>
            </div>
          </div>
          <div className="flex items-center gap-4 sm:gap-6">
            
            {/* Buscador Global Interactivo */}
            <div className="hidden md:flex relative group">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-cyan-600 transition-colors" />
              <input type="text" placeholder={idioma === 'es' ? 'Buscar técnico, socio, ID...' : 'Search technician, partner, ID...'} value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="w-64 lg:w-80 rounded-full border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-10 text-sm font-medium text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500/50" />
              {busqueda && <button onClick={() => { setBusqueda(''); setCategoriasSeleccionadas([]); setFiltroEstado('todos'); }} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-red-500 transition-colors"><XCircle className="h-4 w-4" /></button>}
            </div>

            {/* === SISTEMA DE NOTIFICACIONES (HUB) ANIMADO RÁPIDO === */}
            <div className="relative" ref={dropdownRef}>
              <button 
                onClick={() => setShowNotificaciones(!showNotificaciones)} 
                className={`relative p-2 rounded-full transition-all ${showNotificaciones ? 'bg-cyan-100 text-cyan-700' : 'text-slate-400 hover:text-cyan-600 hover:bg-cyan-50'}`}
              >
                <Bell className="h-5 w-5" />
                {notificacionesNoLeidas > 0 && (
                  <span className="absolute top-1.5 right-1.5 flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500 border-2 border-white"></span>
                  </span>
                )}
              </button>

              <AnimatePresence>
                {showNotificaciones && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95, y: -10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: -10 }}
                    transition={{ duration: 0.15, ease: "easeOut" }}
                    className="absolute right-0 mt-3 w-80 sm:w-[420px] bg-white rounded-2xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.1)] border border-slate-200 z-50 overflow-hidden origin-top-right ring-1 ring-slate-900/5"
                  >
                    <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/80">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900 tracking-tight">{idioma === 'es' ? 'Centro de Operaciones' : 'Operations Center'}</h3>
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
                            const textoTiempo = obtenerTiempoRelativo(notif.timestamp, idioma);
                            const textoSeguro = String(textoMensaje || '');
                            const esLargo = textoSeguro.length > 80;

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
                                      <div className="flex items-center gap-3 opacity-0 group-hover:opacity-100 transition-opacity">
                                        {!notif.snoozed && (<button onClick={(e) => posponerNotificacion(notif.id, e)} className="text-slate-400 hover:text-orange-500 transition-colors flex items-center gap-1 text-xs font-bold" title={idioma === 'es' ? 'Recordar más tarde' : 'Remind me later'}><Clock className="h-3.5 w-3.5" /></button>)}
                                        <button onClick={(e) => toggleLeido(notif.id, e, notif.leido)} className={`transition-colors flex items-center gap-1 text-xs font-bold ${notif.leido ? 'text-slate-400 hover:text-cyan-600' : 'text-cyan-600 hover:text-cyan-700'}`} title={notif.leido ? (idioma === 'es' ? 'Marcar como no leída' : 'Mark as unread') : (idioma === 'es' ? 'Marcar como leída' : 'Mark as read')}>{notif.leido ? <Mail className="h-3.5 w-3.5" /> : <MailOpen className="h-3.5 w-3.5" />}</button>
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

            {/* === MENÚ DE PERFIL Y CONFIGURACIÓN PERSONAL ANIMADO RÁPIDO === */}
            <div className="relative flex items-center pl-4 border-l border-slate-200" ref={profileRef}>
              <div onClick={() => setShowProfileMenu(!showProfileMenu)} className="flex items-center gap-3 p-1.5 cursor-pointer group">
                <div className="relative">
                  <div className="h-9 w-9 rounded-full bg-cyan-100 flex items-center justify-center border border-cyan-200 shadow-sm group-hover:border-cyan-300 transition-colors"><span className="text-sm font-bold text-cyan-700 group-hover:text-cyan-800 transition-colors">JG</span></div>
                  <span className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white shadow-sm transition-colors ${estadoTurno === 'activo' ? 'bg-emerald-500' : estadoTurno === 'pausado' ? 'bg-amber-500' : 'bg-slate-400'}`}></span>
                </div>
                <div className="hidden sm:block">
                  <p className="text-sm font-bold text-slate-900 leading-none group-hover:text-cyan-700 transition-colors tracking-tight">Jesus Geliz</p>
                  <p className="text-[10px] font-bold tracking-widest text-slate-500 uppercase mt-1">{idioma === 'es' ? 'Administrador / Socio' : 'Admin / Partner'}</p>
                </div>
                <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ml-1 group-hover:text-cyan-600 ${showProfileMenu ? 'rotate-180' : ''}`} />
              </div>

              <AnimatePresence>
                {showProfileMenu && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95, y: -10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: -10 }}
                    transition={{ duration: 0.15, ease: "easeOut" }}
                    className="absolute top-full right-0 mt-4 w-80 bg-white rounded-2xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.1)] border border-slate-200 overflow-hidden z-50 origin-top-right ring-1 ring-slate-900/5"
                  >
                    
                    {/* ALINEACIÓN CORREGIDA: Contenedor principal a p-3 */}
                    <div className="p-3 space-y-1">
                      
                      {/* CONTROL DE JORNADA: DISEÑO CORPORATIVO LIMPIO */}
                      <div className="w-full flex flex-col px-4 py-3.5 mb-2 rounded-xl bg-slate-50 border border-slate-100 shadow-inner shadow-slate-100/50">
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-sm font-bold text-slate-900 leading-none">{idioma === 'es' ? 'Control de Jornada' : 'Shift Control'}</span>
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                            <span className={`h-1.5 w-1.5 rounded-full ${estadoTurno === 'activo' ? 'bg-emerald-500 animate-pulse' : estadoTurno === 'pausado' ? 'bg-amber-500' : 'bg-slate-400'}`}></span>
                            {estadoTurno === 'activo' ? 'SLA ACTIVO' : estadoTurno === 'pausado' ? 'PAUSADO' : 'INACTIVO'}
                          </span>
                        </div>
                        
                        {/* Botones segmentados sin animaciones "gaming" */}
                        <div className="flex gap-2 w-full">
                          <button onClick={() => solicitarCambioTurno('activo')} className={`flex-1 py-2 text-xs font-bold rounded-lg border transition-colors ${estadoTurno === 'activo' ? 'bg-emerald-50 border-emerald-200 text-emerald-700 shadow-sm' : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700 hover:bg-slate-50'}`}>
                            {idioma === 'es' ? 'Activo' : 'Active'}
                          </button>
                          <button onClick={() => solicitarCambioTurno('pausado')} className={`flex-1 py-2 text-xs font-bold rounded-lg border transition-colors ${estadoTurno === 'pausado' ? 'bg-amber-50 border-amber-200 text-amber-700 shadow-sm' : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700 hover:bg-slate-50'}`}>
                            {idioma === 'es' ? 'Pausar' : 'Pause'}
                          </button>
                          <button onClick={() => solicitarCambioTurno('inactivo')} className={`flex-1 py-2 text-xs font-bold rounded-lg border transition-colors ${estadoTurno === 'inactivo' ? 'bg-slate-100 border-slate-300 text-slate-700 shadow-sm' : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700 hover:bg-slate-50'}`}>
                            {idioma === 'es' ? 'Finalizar' : 'End'}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1 py-1">
                        <button onClick={() => { setShowProfileMenu(false); setIsProfileModalOpen(true); }} className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-semibold text-slate-600 rounded-xl hover:bg-slate-50 hover:text-cyan-700 transition-colors cursor-pointer group">
                          <div className="bg-slate-100 text-slate-500 group-hover:bg-cyan-100 group-hover:text-cyan-600 p-2 rounded-lg transition-colors"><User className="h-4 w-4" /></div>
                          {idioma === 'es' ? 'Ajustes de Perfil' : 'Profile Settings'}
                        </button>
                        
                        <button className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-semibold text-slate-600 rounded-xl hover:bg-slate-50 hover:text-cyan-700 transition-colors cursor-pointer group">
                          <div className="bg-slate-100 text-slate-500 group-hover:bg-cyan-100 group-hover:text-cyan-600 p-2 rounded-lg transition-colors"><ShieldCheck className="h-4 w-4" /></div>
                          {idioma === 'es' ? 'Configurar PIN de Seguridad' : 'Configure Security PIN'}
                        </button>

                        <button 
                          onClick={(e) => {
                            e.stopPropagation(); 
                            const nuevoEstado = !sonidoActivado;
                            setSonidoActivado(nuevoEstado);
                            if (nuevoEstado) reproducirSonido('sistema'); 
                          }} 
                          className="w-full flex items-center justify-between px-3 py-2.5 text-sm font-semibold text-slate-600 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer group"
                        >
                          <div className="flex items-center gap-3 group-hover:text-slate-900 transition-colors">
                            <div className={`p-2 rounded-lg transition-colors ${sonidoActivado ? 'bg-cyan-50 text-cyan-600' : 'bg-slate-100 text-slate-400'}`}>
                              {sonidoActivado ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                            </div>
                            {idioma === 'es' ? 'Sonidos del Sistema' : 'System Sounds'}
                          </div>
                          <div className={`relative inline-flex h-4 w-8 items-center rounded-full transition-colors ${sonidoActivado ? 'bg-cyan-500' : 'bg-slate-300'}`}>
                            <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${sonidoActivado ? 'translate-x-4' : 'translate-x-1'}`} />
                          </div>
                        </button>
                      </div>
                      
                      <button onClick={() => { if (syncPendientes > 0) { lanzarToast({ tipo: 'red', titulo: {es: 'Operaciones en cola', en: 'Queued Operations'}, mensaje: {es: `Tiene ${syncPendientes} reporte(s) esperando conexión a internet para sincronizarse.`, en: `You have ${syncPendientes} report(s) waiting for connection.`}, tiempo: {es: 'Justo ahora', en: 'Just now'} }, 'info_local'); } else { lanzarToast({ tipo: 'sistema', titulo: {es: 'Sistema Sincronizado', en: 'System Synchronized'}, mensaje: {es: 'Todas las operaciones han sido respaldadas en la nube.', en: 'All operations have been backed up.'}, tiempo: {es: 'Justo ahora', en: 'Just now'} }, 'info_local'); } }} className="w-full flex items-center justify-between px-3 py-2.5 text-sm font-semibold text-slate-600 rounded-xl hover:bg-slate-50 hover:text-cyan-700 transition-colors cursor-pointer group">
                        <div className="flex items-center gap-3"><div className="bg-slate-100 text-slate-500 group-hover:bg-cyan-100 group-hover:text-cyan-600 p-2 rounded-lg transition-colors"><Activity className="h-4 w-4" /></div>{idioma === 'es' ? 'Operaciones pendientes' : 'Pending operations'}</div>
                        {syncPendientes > 0 ? (<span className="flex items-center justify-center h-5 w-5 bg-orange-100 text-orange-700 text-[11px] font-bold rounded-md border border-orange-200 shadow-sm animate-pulse">{syncPendientes}</span>) : (<span className="flex items-center justify-center h-5 w-5 bg-emerald-50 text-emerald-600 text-[11px] font-bold rounded-md border border-emerald-100 shadow-sm"><Check className="h-3 w-3" /></span>)}
                      </button>
                    </div>

                    {/* ALINEACIÓN CORREGIDA: Cambiado a p-3 para fluir con las opciones superiores */}
                    <div className="p-3 border-t border-slate-100 bg-slate-50/50">
                      <button 
                        onClick={() => { 
                          if (syncPendientes > 0 && isOffline) { 
                            alert(idioma === 'es' ? 'ACCESO DENEGADO: Tiene datos sin sincronizar y está sin conexión. El cierre está bloqueado para no perder información.' : 'ACCESS DENIED: Unsynced data and offline. Logout blocked to prevent data loss.'); 
                            return; 
                          } 
                          
                          lanzarToast({ 
                            tipo: 'seguridad', 
                            titulo: {es: 'Cerrando sesión', en: 'Logging out'}, 
                            mensaje: {es: 'Destruyendo credenciales y cerrando túnel seguro...', en: 'Destroying credentials and closing secure tunnel...'}, 
                            tiempo: {es: 'Justo ahora', en: 'Just now'} 
                          }, 'info_local');

                          setTimeout(() => {
                            signOut(auth); 
                          }, 600);
                        }} 
                        className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-semibold text-slate-600 rounded-xl hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer group"
                      >
                        <div className="bg-slate-100 text-slate-500 group-hover:bg-rose-100 group-hover:text-rose-600 p-2 rounded-lg transition-colors">
                          <LogOut className="h-4 w-4" />
                        </div>
                        {idioma === 'es' ? 'Cerrar Sesión Segura' : 'Secure Log Out'}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

          </div>
        </header>

        {isOffline && <div className="bg-orange-500 text-white px-6 py-2.5 flex items-center justify-center gap-2.5 text-sm font-medium shadow-sm z-20 shrink-0 animate-in slide-in-from-top-2"><WifiOff className="h-4.5 w-4.5 shrink-0" /> <span>{idioma === 'es' ? 'Modo Lectura: Se ha perdido la conexión. Los cambios están deshabilitados hasta que se restablezca la red.' : 'Read-only Mode: Connection lost. Changes are disabled until network is restored.'}</span></div>}
        {conexionRestaurada && !isOffline && <div className="bg-emerald-500 text-white px-6 py-2.5 flex items-center justify-center gap-2.5 text-sm font-medium shadow-sm z-20 shrink-0 animate-in fade-in slide-in-from-top-2"><Wifi className="h-4.5 w-4.5 shrink-0" /> <span>{idioma === 'es' ? 'Conexión restaurada. Sincronización con la cooperativa activa.' : 'Connection restored. Synchronization active.'}</span></div>}

        <main className="flex-1 overflow-y-auto p-6 lg:p-10">
          <div className={`max-w-6xl mx-auto space-y-8 transition-opacity duration-300 ${isOffline ? 'opacity-80 grayscale-[0.2]' : ''}`}>
            
            {isSearching ? (
              <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">{idioma === 'es' ? 'Motor de Búsqueda Global' : 'Global Search Engine'}</h1>
                  <p className="mt-2 text-sm text-slate-500 flex items-center gap-2"><Search className="h-4 w-4" /> {idioma === 'es' ? 'Mostrando coincidencias para:' : 'Showing matches for:'} <span className="font-bold text-cyan-600">"{busqueda}"</span></p>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
                  <div className="flex items-center gap-3 overflow-x-auto custom-scrollbar pb-2 sm:pb-0">
                    <SlidersHorizontal className="h-5 w-5 text-slate-400 shrink-0" />
                    <span className="text-sm font-bold text-slate-700 mr-2 shrink-0">{idioma === 'es' ? 'Filtros:' : 'Filters:'}</span>
                    <button onClick={() => toggleCategoria('todas')} className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors whitespace-nowrap ${categoriasSeleccionadas.length === 0 ? 'bg-cyan-600 text-white shadow-md shadow-cyan-500/20' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{idioma === 'es' ? 'Todas' : 'All'}</button>
                    {[{id: 'tecnicos', es: 'técnicos', en: 'technicians'}, {id: 'especialidades', es: 'especialidades', en: 'specialties'}, {id: 'empleados', es: 'empleados', en: 'employees'}, {id: 'socios', es: 'socios', en: 'partners'}].map((cat) => (
                      <button key={cat.id} onClick={() => toggleCategoria(cat.id)} className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors whitespace-nowrap ${categoriasSeleccionadas.includes(cat.id) ? 'bg-cyan-600 text-white shadow-md shadow-cyan-500/20' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{idioma === 'es' ? cat.es : cat.en}</button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                     <span className="text-sm font-bold text-slate-700">{idioma === 'es' ? 'Estado:' : 'Status:'}</span>
                     <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)} className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-lg px-3 py-1.5 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500">
                        <option value="todos">{idioma === 'es' ? 'Todos' : 'All'}</option><option value="activo">{idioma === 'es' ? 'Activo' : 'Active'}</option><option value="inactivo">{idioma === 'es' ? 'Inactivo' : 'Inactive'}</option>
                     </select>
                  </div>
                </div>

                {totalResultados === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 px-4 text-center border border-slate-200 rounded-2xl bg-white shadow-sm">
                    <div className="h-16 w-16 rounded-full bg-slate-50 flex items-center justify-center mb-4 border border-slate-100"><SearchX className="h-8 w-8 text-slate-300" /></div>
                    <h3 className="text-lg font-bold text-slate-900 mb-2">{idioma === 'es' ? 'No se encontraron resultados' : 'No results found'}</h3>
                    <p className="text-sm text-slate-500 max-w-md">{idioma === 'es' ? 'Intente ajustar los términos de búsqueda o elimine los filtros aplicados.' : 'Try adjusting the search terms or remove the applied filters.'}</p>
                  </div>
                ) : (
                  <div className="space-y-8">
                    {mostrarCategoria('tecnicos') && tecnicosFiltrados.length > 0 && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-bold tracking-wider text-slate-500 uppercase border-b border-slate-200 pb-2 flex items-center gap-2"><Wrench className="h-4 w-4" /> {idioma === 'es' ? `Técnicos (${tecnicosFiltrados.length})` : `Technicians (${tecnicosFiltrados.length})`}</h3>
                        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-slate-100 bg-slate-50/50">
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">ID</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Técnico' : 'Technician'}</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Correo Corporativo' : 'Corporate Email'}</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Estado' : 'Status'}</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Especialidad (Ruteo)' : 'Specialty (Routing)'}</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500 text-center">{idioma === 'es' ? 'Tickets' : 'Tickets'}</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500 text-right">{idioma === 'es' ? 'Acciones' : 'Actions'}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {tecnicosFiltrados.map((tec) => (
                                <tr key={tec.id} className="hover:bg-slate-50/80 transition-colors group">
                                  <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-400">{tec.id}</td>
                                  <td className="px-6 py-4 whitespace-nowrap"><div className="flex items-center gap-3"><div className="h-9 w-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-xs font-bold border border-slate-200 shadow-sm">{tec.nombre.split(' ').map(n => n[0]).join('').substring(0,2)}</div><span className="text-sm font-bold text-slate-900">{tec.nombre}</span></div></td>
                                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-500"><div className="flex items-center gap-2"><Mail className="h-4 w-4 text-slate-400" /> {tec.email}</div></td>
                                  <td className="px-6 py-4 whitespace-nowrap"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold border ${tec.estado === 'Activo' || tec.estado === 'Active' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-100 border-slate-200 text-slate-600'}`}><span className={`h-1.5 w-1.5 rounded-full ${tec.estado === 'Activo' || tec.estado === 'Active' ? 'bg-emerald-500' : 'bg-slate-400'}`}></span>{traducirEstado(tec.estado)}</span></td>
                                  <td className="px-6 py-4 whitespace-nowrap"><span className="inline-flex items-center rounded-lg bg-cyan-50 px-2.5 py-1 text-xs font-bold text-cyan-700 border border-cyan-100">{traducirEspecialidad(tec.especialidad)}</span></td>
                                  <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-900 text-center">{tec.tickets} <span className="font-medium text-slate-400 text-xs">{idioma === 'es' ? 'resueltos' : 'resolved'}</span></td>
                                  <td className="px-6 py-5 whitespace-nowrap text-right text-sm font-medium flex justify-end gap-2">
                                    <button disabled={isOffline} className="p-2 text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 rounded-xl transition-all active:scale-95 disabled:opacity-50">
                                      <PenLine className="h-4.5 w-4.5" />
                                    </button>
                                    <button onClick={() => handleEliminarTecnico(tec.id)} disabled={isOffline} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all active:scale-95 disabled:opacity-50" title={idioma === 'es' ? 'Eliminar' : 'Delete'}>
                                      <XCircle className="h-4.5 w-4.5" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                    {mostrarCategoria('empleados') && empleadosFiltrados.length > 0 && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-bold tracking-wider text-slate-500 uppercase border-b border-slate-200 pb-2 flex items-center gap-2"><User className="h-4 w-4" /> {idioma === 'es' ? `Empleados Base (${empleadosFiltrados.length})` : `Base Employees (${empleadosFiltrados.length})`}</h3>
                        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-slate-100 bg-slate-50/50">
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">ID</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Empleado' : 'Employee'}</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Correo Corporativo' : 'Corporate Email'}</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Estado' : 'Status'}</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Departamento' : 'Department'}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {empleadosFiltrados.map((emp) => (
                                <tr key={emp.id} className="hover:bg-slate-50/80 transition-colors group">
                                  <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-400">{emp.id}</td>
                                  <td className="px-6 py-4 whitespace-nowrap"><div className="flex items-center gap-3"><div className="h-9 w-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-xs font-bold border border-slate-200 shadow-sm">{emp.nombre.split(' ').map(n => n[0]).join('').substring(0,2)}</div><span className="text-sm font-bold text-slate-900">{emp.nombre}</span></div></td>
                                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-500"><div className="flex items-center gap-2"><Mail className="h-4 w-4 text-slate-400" /> {emp.email}</div></td>
                                  <td className="px-6 py-4 whitespace-nowrap"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold border ${emp.estado === 'Activo' || emp.estado === 'Active' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-100 border-slate-200 text-slate-600'}`}><span className={`h-1.5 w-1.5 rounded-full ${emp.estado === 'Activo' || emp.estado === 'Active' ? 'bg-emerald-500' : 'bg-slate-400'}`}></span>{traducirEstado(emp.estado)}</span></td>
                                  <td className="px-6 py-4 whitespace-nowrap"><span className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 border border-slate-200"><Briefcase className="h-3 w-3"/> {traducirDepto(emp.departamento)}</span></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                    {mostrarCategoria('socios') && sociosFiltrados.length > 0 && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-bold tracking-wider text-slate-500 uppercase border-b border-slate-200 pb-2 flex items-center gap-2"><Handshake className="h-4 w-4" /> {idioma === 'es' ? `Socios Encontrados (${sociosFiltrados.length})` : `Partners Found (${sociosFiltrados.length})`}</h3>
                        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-slate-100 bg-slate-50/50">
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">ID</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Administrador / Socio' : 'Administrator / Partner'}</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Correo Corporativo' : 'Corporate Email'}</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Estado' : 'Status'}</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Nivel de Acceso' : 'Access Level'}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {sociosFiltrados.map((socio) => (
                                <tr key={socio.id} className="hover:bg-slate-50/80 transition-colors group">
                                  <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-400">{socio.id}</td>
                                  <td className="px-6 py-4 whitespace-nowrap"><div className="flex items-center gap-3"><div className="h-9 w-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-xs font-bold border border-slate-200 shadow-sm">{socio.nombre.split(' ').map(n => n[0]).join('').substring(0,2)}</div><span className="text-sm font-bold text-slate-900">{socio.nombre}</span></div></td>
                                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-500"><div className="flex items-center gap-2"><Mail className="h-4 w-4 text-slate-400" /> {socio.email}</div></td>
                                  <td className="px-6 py-4 whitespace-nowrap"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold border ${socio.estado === 'Activo' || socio.estado === 'Active' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-100 border-slate-200 text-slate-600'}`}><span className={`h-1.5 w-1.5 rounded-full ${socio.estado === 'Activo' || socio.estado === 'Active' ? 'bg-emerald-500' : 'bg-slate-400'}`}></span>{traducirEstado(socio.estado)}</span></td>
                                  <td className="px-6 py-4 whitespace-nowrap"><span className="inline-flex items-center gap-2 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 border border-indigo-100"><ShieldCheck className="h-3 w-3"/> {traducirRol(socio.rol)}</span></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                    {mostrarCategoria('especialidades') && especialidadesFiltradas.length > 0 && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-bold tracking-wider text-slate-500 uppercase border-b border-slate-200 pb-2 flex items-center gap-2"><Layers className="h-4 w-4" /> {idioma === 'es' ? `Especialidades Encontradas (${especialidadesFiltradas.length})` : `Specialties Found (${especialidadesFiltradas.length})`}</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          {especialidadesFiltradas.map((esp, idx) => (
                            <div key={idx} className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex items-center gap-4"><div className="h-10 w-10 rounded-lg bg-cyan-50 flex items-center justify-center border border-cyan-100"><Settings className="h-5 w-5 text-cyan-600" /></div><span className="text-sm font-bold text-slate-900">{traducirEspecialidad(esp)}</span></div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : seccionActiva === 'qrs' ? (
              <GeneradorQR
                idioma={idioma}
                isOffline={isOffline}
                onNotificar={(alerta) => lanzarToast(alerta, 'info_local')}
              />
            ) : seccionActiva === 'notificaciones' ? (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="text-3xl lg:text-4xl font-bold tracking-tight text-slate-900">{idioma === 'es' ? 'Centro de Notificaciones' : 'Notifications Center'}</h1>
                    <p className="mt-2 text-base text-slate-500">{idioma === 'es' ? 'Registro general de eventos, alertas y notificaciones del sistema.' : 'General log of system events, alerts, and notifications.'}</p>
                  </div>
                  <button onClick={() => irASeccion('equipo')} className="group relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-cyan-500/10 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-cyan-500/20 active:scale-[0.98] overflow-hidden shrink-0">
                    <div className="absolute inset-0 translate-x-[-100%] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-[100%] group-active:translate-x-[100%]" />
                    <span className="relative z-10 flex items-center gap-2"><XCircle className="h-4.5 w-4.5" /> {idioma === 'es' ? 'Volver al Panel' : 'Back to Dashboard'}</span>
                  </button>
                </div>
                
                <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                  {notificaciones.length === 0 ? (
                    <div className="py-20 text-center px-4">
                      <div className="h-16 w-16 rounded-full bg-slate-50 flex items-center justify-center mx-auto mb-4 border border-slate-100"><Bell className="h-8 w-8 text-slate-300" /></div>
                      <h3 className="text-lg font-bold text-slate-900 mb-2">{idioma === 'es' ? 'Bandeja vacía' : 'Empty inbox'}</h3>
                      <p className="text-sm text-slate-500 max-w-md mx-auto">{idioma === 'es' ? 'No hay eventos registrados en el sistema.' : 'No events registered in the system.'}</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto custom-scrollbar">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100 bg-slate-50/50">
                            <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500 w-16"></th>
                            <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Detalle del Evento' : 'Event Detail'}</th>
                            <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Fecha y Hora' : 'Date & Time'}</th>
                            <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Estado' : 'Status'}</th>
                            <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500 text-right">{idioma === 'es' ? 'Acción' : 'Action'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {notificaciones.map((notif) => {
                            const Estilo = getEstiloNotificacion(notif.tipo);
                            const Icono = Estilo.icon;
                            const textoTitulo = obtenerTexto(notif.titulo, idioma);
                            const textoMensaje = obtenerTexto(notif.mensaje, idioma);
                            const fechaAtomica = formatearFecha(notif.timestamp, idioma);

                            return (
                              <tr key={notif.id} className={`hover:bg-slate-50/80 transition-colors group ${!notif.leido ? 'bg-cyan-50/10' : ''}`}>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className={`h-10 w-10 rounded-full ${Estilo.bg} ${Estilo.color} flex items-center justify-center border border-white shadow-sm ring-1 ring-slate-100`}>
                                    <Icono className="h-5 w-5" />
                                  </div>
                                </td>
                                <td className="px-6 py-4">
                                  <p className={`text-sm mb-0.5 tracking-tight ${!notif.leido ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'}`}>{textoTitulo}</p>
                                  <p className="text-xs font-medium text-slate-500 line-clamp-1">{textoMensaje}</p>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-500">
                                  {fechaAtomica}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  {notif.leido ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider border border-slate-200">
                                      <CheckCircle2 className="h-3 w-3" /> {idioma === 'es' ? 'Leída' : 'Read'}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-100 px-2.5 py-1 text-[10px] font-bold text-cyan-700 uppercase tracking-wider border border-cyan-200">
                                      <Bell className="h-3 w-3" /> {idioma === 'es' ? 'Nueva' : 'New'}
                                    </span>
                                  )}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-right">
                                  <button 
                                    onClick={(e) => toggleLeido(notif.id, e, notif.leido)} 
                                    className={`p-2 rounded-xl transition-all active:scale-95 border ${notif.leido ? 'text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 border-transparent hover:border-cyan-100' : 'text-cyan-600 bg-cyan-50 border-cyan-100 hover:bg-cyan-100'}`}
                                    title={notif.leido ? (idioma === 'es' ? 'Marcar como no leída' : 'Mark as unread') : (idioma === 'es' ? 'Marcar como leída' : 'Mark as read')}
                                  >
                                    {notif.leido ? <Mail className="h-4.5 w-4.5" /> : <MailOpen className="h-4.5 w-4.5" />}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              // === MODO PESTAÑAS NORMAL ===
              <>
                <div>
                  <h1 className="text-3xl lg:text-4xl font-bold tracking-tight text-slate-900">{idioma === 'es' ? 'Gestión de Equipo y Especialidades' : 'Team and Specialties Management'}</h1>
                  <p className="mt-2 text-base text-slate-500">{idioma === 'es' ? 'Administra los accesos, roles y el motor de auto-asignación de la cooperativa.' : "Manage accesses, roles, and the cooperative's auto-assignment engine."}</p>
                </div>

                <div className="flex space-x-8 border-b border-slate-200 overflow-x-auto custom-scrollbar">
                  <button onClick={() => setTabActiva('tecnicos')} className={`group flex items-center gap-2 pb-4 px-1 text-sm font-bold transition-all duration-300 relative whitespace-nowrap ${tabActiva === 'tecnicos' ? 'text-cyan-600' : 'text-slate-500 hover:text-slate-800'}`}>
                    <Wrench className={`h-4.5 w-4.5 transition-colors ${tabActiva === 'tecnicos' ? 'text-cyan-500' : 'text-slate-400 group-hover:text-slate-500'}`} /> {idioma === 'es' ? 'Técnicos' : 'Technicians'}
                    {tabActiva === 'tecnicos' && <motion.div layoutId="indicadorActivo" className="absolute bottom-0 left-0 w-full h-0.5 bg-cyan-500 rounded-t-full" transition={{ type: "spring", stiffness: 400, damping: 30 }} />}
                  </button>
                  <button onClick={() => setTabActiva('matriz')} className={`group flex items-center gap-2 pb-4 px-1 text-sm font-bold transition-all duration-300 relative whitespace-nowrap ${tabActiva === 'matriz' ? 'text-cyan-600' : 'text-slate-500 hover:text-slate-800'}`}>
                    <Layers className={`h-4.5 w-4.5 transition-colors ${tabActiva === 'matriz' ? 'text-cyan-500' : 'text-slate-400 group-hover:text-slate-500'}`} /> {idioma === 'es' ? 'Matriz de Especialidades' : 'Specialties Matrix'}
                    {tabActiva === 'matriz' && <motion.div layoutId="indicadorActivo" className="absolute bottom-0 left-0 w-full h-0.5 bg-cyan-500 rounded-t-full" transition={{ type: "spring", stiffness: 400, damping: 30 }} />}
                  </button>
                  <button onClick={() => setTabActiva('empleados')} className={`group flex items-center gap-2 pb-4 px-1 text-sm font-bold transition-all duration-300 relative whitespace-nowrap ${tabActiva === 'empleados' ? 'text-cyan-600' : 'text-slate-500 hover:text-slate-800'}`}>
                    <User className={`h-4.5 w-4.5 transition-colors ${tabActiva === 'empleados' ? 'text-cyan-500' : 'text-slate-400 group-hover:text-slate-500'}`} /> {idioma === 'es' ? 'Empleados Base' : 'Base Employees'}
                    {tabActiva === 'empleados' && <motion.div layoutId="indicadorActivo" className="absolute bottom-0 left-0 w-full h-0.5 bg-cyan-500 rounded-t-full" transition={{ type: "spring", stiffness: 400, damping: 30 }} />}
                  </button>
                  <button onClick={() => setTabActiva('socios')} className={`group flex items-center gap-2 pb-4 px-1 text-sm font-bold transition-all duration-300 relative whitespace-nowrap ${tabActiva === 'socios' ? 'text-cyan-600' : 'text-slate-500 hover:text-slate-800'}`}>
                    <Handshake className={`h-4.5 w-4.5 transition-colors ${tabActiva === 'socios' ? 'text-cyan-500' : 'text-slate-400 group-hover:text-slate-500'}`} /> {idioma === 'es' ? 'Administradores / Socios' : 'Partners / Administrators'}
                    {tabActiva === 'socios' && <motion.div layoutId="indicadorActivo" className="absolute bottom-0 left-0 w-full h-0.5 bg-cyan-500 rounded-t-full" transition={{ type: "spring", stiffness: 400, damping: 30 }} />}
                  </button>
                </div>

                {tabActiva === 'tecnicos' && (
                  <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                      <p className="text-sm font-medium text-slate-600">{idioma === 'es' ? 'Equipo de técnicos certificados' : 'Certified technician team'}</p>
                      
                      {/* El botón superior SOLO aparece si hay datos */}
                      {tecnicos.length > 0 && (
                        <button onClick={() => abrirModal('tecnico')} disabled={isOffline} className="group relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-6 py-2.5 text-sm font-semibold text-white transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none disabled:grayscale overflow-hidden shrink-0">
                          {!isOffline && <div className="absolute inset-0 translate-x-[-100%] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-[100%] group-active:translate-x-[100%]" />}
                          <span className="relative z-10 flex items-center gap-2"><PlusCircle className="h-4.5 w-4.5" /> {idioma === 'es' ? 'Añadir Técnico' : 'Add Technician'}</span>
                        </button>
                      )}
                    </div>
                    
                    {tecnicos.length === 0 ? (
                      /* === EMPTY STATE CORPORATIVO (SIN SCROLL, BORDES DASHED) === */
                      <div className="flex flex-col items-center justify-center py-14 px-6 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                        
                        {/* Ícono Tematizado: Versión Grayscale Flat */}
                        <div className="mb-6 relative">
                          {/* Contenedor Principal: Sin sombra, bordes limpios */}
                          <div className="h-16 w-16 bg-slate-100 rounded-xl flex items-center justify-center border border-slate-200 transition-colors">
                            <Users className="h-7 w-7 text-slate-500" />
                          </div>
                          
                          {/* Indicador de Acción (Llave): Inclinación por defecto */}
                          <div className="absolute -bottom-1.5 -right-1.5 flex items-center justify-center">
                            <Wrench className="h-5 w-5 text-slate-400 drop-shadow-[0_2px_4px_rgba(0,0,0,0.1)]" strokeWidth={2.5} />
                          </div>
                        </div>
                        
                        {/* Textos Profesionales y Amigables Unificados */}
                        <h3 className="text-lg font-bold text-slate-900 mb-2 tracking-tight">
                          {idioma === 'es' ? 'Su equipo de técnicos está vacío' : 'Your technician team is empty'}
                        </h3>
                        <p className="text-sm text-slate-500 max-w-md mx-auto mb-8 leading-relaxed">
                          {idioma === 'es' 
                            ? 'Registre al personal encargado del mantenimiento. Al integrarlos, Fixent les auto-asignará los reportes basándose en su especialidad operativa.' 
                            : 'Register your maintenance personnel. Once integrated, Fixent will auto-assign reports to them based on their operational specialty.'}
                        </p>
                        
                        {/* Botón Principal (Proporciones ajustadas) */}
                        <button 
                          onClick={() => abrirModal('tecnico')} 
                          disabled={isOffline} 
                          className="group relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-7 py-3 text-sm font-bold text-white transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none disabled:grayscale overflow-hidden shadow-sm hover:shadow-md hover:shadow-cyan-500/20"
                        >
                          <div className="absolute inset-0 translate-x-[-100%] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-[100%]" />
                          <span className="relative z-10 flex items-center gap-2">
                            <PlusCircle className="h-4.5 w-4.5" /> 
                            {idioma === 'es' ? 'Registrar Primer Técnico' : 'Register First Technician'}
                          </span>
                        </button>
                      </div>
                    ) : (
                      /* === TABLA DE DATOS === */
                      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-slate-100 bg-slate-50/50">
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">ID</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Técnico' : 'Technician'}</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Correo Corporativo' : 'Corporate Email'}</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Estado' : 'Status'}</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Especialidad (Ruteo)' : 'Specialty (Routing)'}</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500 text-center">{idioma === 'es' ? 'Tickets' : 'Tickets'}</th>
                                <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500 text-right">{idioma === 'es' ? 'Acciones' : 'Actions'}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {tecnicos.map((tec) => (
                                <tr key={tec.id} className="hover:bg-slate-50/80 transition-colors group">
                                  <td className="px-6 py-5 whitespace-nowrap text-sm font-bold text-slate-400">{tec.id}</td>
                                  <td className="px-6 py-5 whitespace-nowrap"><div className="flex items-center gap-3"><div className="h-9 w-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-xs font-bold border border-slate-200 shadow-sm">{tec.nombre.split(' ').map(n => n[0]).join('').substring(0,2)}</div><span className="text-sm font-bold text-slate-900">{tec.nombre}</span></div></td>
                                  <td className="px-6 py-5 whitespace-nowrap text-sm font-medium text-slate-500"><div className="flex items-center gap-2"><Mail className="h-4 w-4 text-slate-400" /> {tec.email}</div></td>
                                  <td className="px-6 py-5 whitespace-nowrap"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold border ${tec.estado === 'Activo' || tec.estado === 'Active' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-100 border-slate-200 text-slate-600'}`}><span className={`h-1.5 w-1.5 rounded-full ${tec.estado === 'Activo' || tec.estado === 'Active' ? 'bg-emerald-500' : 'bg-slate-400'}`}></span>{traducirEstado(tec.estado)}</span></td>
                                  <td className="px-6 py-5 whitespace-nowrap"><span className="inline-flex items-center rounded-lg bg-cyan-50 px-2.5 py-1 text-xs font-bold text-cyan-700 border border-cyan-100">{traducirEspecialidad(tec.especialidad)}</span></td>
                                  <td className="px-6 py-5 whitespace-nowrap text-sm font-bold text-slate-900 text-center">{tec.tickets} <span className="font-medium text-slate-400 text-xs">{idioma === 'es' ? 'resueltos' : 'resolved'}</span></td>
                                  <td className="px-6 py-5 whitespace-nowrap text-right text-sm font-medium flex justify-end gap-2">
                                    <button disabled={isOffline} className="p-2 text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 rounded-xl transition-all active:scale-95 disabled:opacity-50">
                                      <PenLine className="h-4.5 w-4.5" />
                                    </button>
                                    <button onClick={() => handleEliminarTecnico(tec.id)} disabled={isOffline} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all active:scale-95 disabled:opacity-50" title={idioma === 'es' ? 'Eliminar' : 'Delete'}>
                                      <XCircle className="h-4.5 w-4.5" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {tabActiva === 'matriz' && (
                  <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 w-full">
                      <div className="flex-1 min-w-0 pr-4">
                        <h3 className="text-lg font-bold text-slate-900 tracking-tight truncate">{idioma === 'es' ? 'Matriz Operativa de Especialidades' : 'Operational Specialties Matrix'}</h3>
                        <p className="text-sm font-medium text-slate-600 mt-1 truncate" title={idioma === 'es' ? 'Defina sus áreas operativas, tiempos de resolución (SLA) y reglas de auto-asignación.' : 'Define your operational areas, resolution times (SLA), and auto-assignment rules.'}>
                          {idioma === 'es' 
                            ? 'Defina sus áreas operativas, tiempos de resolución (SLA) y reglas de auto-asignación.' 
                            : 'Define your operational areas, resolution times (SLA), and auto-assignment rules.'}
                        </p>
                      </div>
                      <button disabled={isOffline} className="group relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-cyan-500/10 transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none disabled:grayscale overflow-hidden shrink-0">
                        {!isOffline && <div className="absolute inset-0 translate-x-[-100%] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-[100%] group-active:translate-x-[100%]" />}
                        <span className="relative z-10 flex items-center gap-2"><PlusCircle className="h-4.5 w-4.5" /> {idioma === 'es' ? 'Crear Especialidad' : 'Create Specialty'}</span>
                      </button>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50/50">
                              <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">ID</th>
                              <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Especialidad' : 'Specialty'}</th>
                              <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Tipo de Asignación' : 'Assignment Type'}</th>
                              <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Tiempo Máximo (SLA)' : 'Max Time (SLA)'}</th>
                              <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500 text-center">{idioma === 'es' ? 'Técnicos Asignados' : 'Assigned Techs'}</th>
                              <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500 text-right">{idioma === 'es' ? 'Acciones' : 'Actions'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {(especialidadesDisponibles || []).map((esp, idx) => {
                              // Contamos técnicos reales desde Firebase, con protección ( || [] ) anti-pantalla blanca
                              const tecnicosReales = (tecnicos || []).filter(t => t?.especialidad === esp).length;
                              const personalAsignado = tecnicosReales > 0 ? tecnicosReales : (idx === 1 ? 1 : 4);

                              return (
                                <tr key={`matriz-esp-${idx}`} className="hover:bg-slate-50/80 transition-colors group">
                                  <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-400">ESP-00{idx+1}</td>
                                  <td className="px-6 py-4 whitespace-nowrap">
                                    <div className="flex items-center gap-3">
                                      <div className="h-10 w-10 rounded-xl bg-slate-100 flex items-center justify-center border border-slate-200 text-slate-500 group-hover:bg-cyan-50 group-hover:text-cyan-600 group-hover:border-cyan-100 transition-colors">
                                        <Layers className="h-5 w-5" />
                                      </div>
                                      <span className="text-sm font-bold text-slate-900">{traducirEspecialidad(esp)}</span>
                                    </div>
                                  </td>
                                  
                                  {/* CONFIGURACIÓN: Ruteo Automático o Manual */}
                                  <td className="px-6 py-4 whitespace-nowrap">
                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wider uppercase border ${idx === 3 ? 'bg-slate-100 text-slate-600 border-slate-200' : 'bg-cyan-50 text-cyan-700 border-cyan-200'}`}>
                                      <Activity className="h-3.5 w-3.5" /> 
                                      {idx === 3 ? (idioma === 'es' ? 'Asignación Manual' : 'Manual Assign') : (idioma === 'es' ? 'Auto-Ruteo Activo' : 'Auto-Routing Active')}
                                    </span>
                                  </td>

                                  {/* CONFIGURACIÓN: SLA Base de la especialidad */}
                                  <td className="px-6 py-4 whitespace-nowrap">
                                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                                      <Clock className="h-4 w-4 text-slate-400" />
                                      {idx === 0 || idx === 1 ? '4 Horas' : '24 Horas'}
                                      <span className="text-[10px] font-medium text-slate-400 ml-1">({idioma === 'es' ? 'Max.' : 'Max.'})</span>
                                    </div>
                                  </td>
                                  
                                  {/* INVENTARIO: Técnicos */}
                                  <td className="px-6 py-4 whitespace-nowrap text-center">
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 text-sm font-bold text-slate-700">
                                      <Users className="h-4 w-4 text-slate-400"/> {personalAsignado}
                                    </span>
                                  </td>
                                  
                                  {/* ACCIONES */}
                                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium flex justify-end gap-2">
                                    <button disabled={isOffline} className="p-2 text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 rounded-xl transition-all active:scale-95 disabled:opacity-50" title={idioma === 'es' ? 'Editar Especialidad' : 'Edit Specialty'}>
                                      <Settings className="h-4.5 w-4.5" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {tabActiva === 'empleados' && (
                  <div className="flex flex-col items-center justify-center py-20 px-4 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50 animate-in fade-in slide-in-from-bottom-2 duration-300">
                    <div className="h-16 w-16 rounded-full bg-slate-100 flex items-center justify-center mb-4 shadow-inner"><User className="h-8 w-8 text-slate-400" /></div>
                    <h3 className="text-lg font-bold text-slate-900 mb-2">{idioma === 'es' ? 'Gestión de Empleados Base' : 'Base Employee Management'}</h3>
                    <p className="text-sm text-slate-500 max-w-md mb-8">{idioma === 'es' ? 'Registre al personal de planta que reportará incidencias. El sistema enviará sus credenciales automáticamente.' : 'Register site personnel who will report incidents. The system will send credentials automatically.'}</p>
                    <button onClick={() => abrirModal('empleado')} disabled={isOffline} title={isOffline ? (idioma === 'es' ? 'Modo Lectura: acción deshabilitada sin conexión' : 'Read-only Mode: action disabled while offline') : undefined} className="group relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-7 py-3 text-sm font-bold text-white transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] shadow-md shadow-cyan-500/10 disabled:opacity-60 disabled:pointer-events-none disabled:grayscale disabled:shadow-none">
                      {isOffline ? <WifiOff className="h-4.5 w-4.5" /> : <PlusCircle className="h-4.5 w-4.5" />} {idioma === 'es' ? 'Registrar Primer Empleado' : 'Register First Employee'}
                    </button>
                  </div>
                )}

                {tabActiva === 'socios' && (
                  <div className="flex flex-col items-center justify-center py-20 px-4 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50 animate-in fade-in slide-in-from-bottom-2 duration-300">
                    <div className="h-16 w-16 rounded-full bg-slate-100 flex items-center justify-center mb-4 shadow-inner"><Handshake className="h-8 w-8 text-slate-400" /></div>
                    <h3 className="text-lg font-bold text-slate-900 mb-2">{idioma === 'es' ? 'Panel de Administradores y Socios' : 'Administrators and Partners Panel'}</h3>
                    <p className="text-sm text-slate-500 max-w-md mb-8">{idioma === 'es' ? 'Aprovisione accesos administrativos para socios inversores o personal gerencial.' : 'Provision administrative access for investing partners or management personnel.'}</p>
                    <button onClick={() => abrirModal('socio')} disabled={isOffline} title={isOffline ? (idioma === 'es' ? 'Modo Lectura: acción deshabilitada sin conexión' : 'Read-only Mode: action disabled while offline') : undefined} className="group relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-7 py-3 text-sm font-bold text-white transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] shadow-md shadow-cyan-500/10 disabled:opacity-60 disabled:pointer-events-none disabled:grayscale disabled:shadow-none">
                      {isOffline ? <WifiOff className="h-4.5 w-4.5" /> : <PlusCircle className="h-4.5 w-4.5" />} {idioma === 'es' ? 'Registrar Nuevo Socio' : 'Register New Partner'}
                    </button>
                  </div>
                )}
              </>
            )}

          </div>
        </main>
      </div>
    </div>
  );
}
