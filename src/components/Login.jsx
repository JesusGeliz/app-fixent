import { useEffect, useRef, useState } from 'react';
import { auth } from '../firebase';
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { Mail, Lock, ShieldCheck, AlertTriangle, Info, ArrowLeft, Building2, Eye, EyeOff, WifiOff, Wifi } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import FixentLogo, { RECORTE_HEXAGONO } from './FixentLogo';
import { useEstadoRed } from '../hooks/useEstadoRed';

const REGEX_CORREO = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

// Retraso mínimo de orquestación UX antes de ejecutar la acción real.
const MS_ORQUESTACION_UX = 2200;
const MS_ROTACION_TEXTOS = 600;

// Textos de carga por acción. Viven fuera del componente para no recrearse en cada
// render ni contaminar las dependencias de los hooks.
const TEXTOS_INGRESO = {
  es: [
    'Preparando tu panel operativo',
    'Conectando con tu equipo de trabajo',
    'Sincronizando tus asignaciones',
    'Todo listo para empezar'
  ],
  en: [
    'Preparing your operational dashboard',
    'Connecting with your team',
    'Synchronizing your assignments',
    'Everything ready to start'
  ]
};

const TEXTO_RECUPERACION = {
  es: 'Enviando tu enlace de recuperación',
  en: 'Sending your recovery link'
};

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // === ESTADO DE RED (fuente única compartida con el Panel) ===
  const { isOffline, conexionRestaurada, reportarFalloDeRed } = useEstadoRed();

  // === ACCIÓN EN CURSO: null | 'ingreso' | 'recuperacion' ===
  // Un solo estado gobierna el overlay y determina qué mensaje corresponde.
  const [accionEnCurso, setAccionEnCurso] = useState(null);
  const cargando = accionEnCurso !== null;

  const [modoRecuperacion, setModoRecuperacion] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [faseCarga, setFaseCarga] = useState(0);

  const temporizadorAccionRef = useRef(null);
  const idioma = localStorage.getItem('fixent_idioma') || 'es';

  // Los textos rotativos describen el ingreso al panel: solo aplican a esa acción.
  useEffect(() => {
    if (accionEnCurso !== 'ingreso') return;

    const intervalo = setInterval(() => {
      setFaseCarga((fase) => (fase + 1) % TEXTOS_INGRESO[idioma].length);
    }, MS_ROTACION_TEXTOS);

    return () => clearInterval(intervalo);
  }, [accionEnCurso, idioma]);

  // Cortacorriente: al perder red se cancela la petición en vuelo y se destruye el overlay.
  // Es una suscripción al evento del navegador (efecto colateral), no una segunda
  // detección de estado: la verdad del estado de red sigue viviendo en useEstadoRed.
  useEffect(() => {
    const cancelarAccionEnVuelo = () => {
      clearTimeout(temporizadorAccionRef.current);
      setAccionEnCurso(null);
      setError('');
    };

    window.addEventListener('offline', cancelarAccionEnVuelo);

    return () => {
      window.removeEventListener('offline', cancelarAccionEnVuelo);
      clearTimeout(temporizadorAccionRef.current);
    };
  }, []);

  const resetMessages = () => {
    setError('');
    setInfo('');
  };

  const toggleModo = () => {
    setModoRecuperacion(!modoRecuperacion);
    resetMessages();
    setPassword('');
    setShowPassword(false);
  };

  // Activa el overlay con la acción declarada y programa la ejecución real.
  const programarAccion = (accion, ejecutar) => {
    setFaseCarga(0);
    setAccionEnCurso(accion);
    clearTimeout(temporizadorAccionRef.current);
    temporizadorAccionRef.current = setTimeout(ejecutar, MS_ORQUESTACION_UX);
  };

  const manejarFalloFirebase = (err, mensajeGenerico) => {
    setAccionEnCurso(null);

    if (err.code === 'auth/network-request-failed' || !navigator.onLine) {
      reportarFalloDeRed();
      return;
    }

    if (err.code === 'auth/too-many-requests') {
      setError('Acceso bloqueado temporalmente por múltiples intentos fallidos.');
      return;
    }

    setError(mensajeGenerico);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    resetMessages();

    if (isOffline) return;

    // 1. ESCUDO: Ambos campos vacíos
    if (!email && !password) {
      setError('Por favor, ingrese su correo electrónico y contraseña.');
      return;
    }

    // 2. ESCUDO: Solo el correo está vacío
    if (!email) {
      setError('El campo de correo está vacío. Por favor, ingrese su correo corporativo.');
      return;
    }

    // 3. ESCUDO: Formato de correo inválido (Falta el @ o el dominio)
    if (!REGEX_CORREO.test(email)) {
      setError('Formato de correo no válido. Verifique la estructura (ej. nombre@empresa.com).');
      return;
    }

    // 4. ESCUDO: Solo la contraseña está vacía
    if (!password) {
      setError('El campo de contraseña está vacío. Por favor, ingrese su clave de acceso.');
      return;
    }

    // 5. ESCUDO: Longitud mínima de contraseña (Regla de seguridad de Firebase)
    if (password.length < 6) {
      setError('La contraseña es demasiado corta. Debe contener al menos 6 caracteres.');
      return;
    }

    programarAccion('ingreso', async () => {
      try {
        await signInWithEmailAndPassword(auth, email, password);
        // Si tiene éxito, el componente App lo enviará al Panel automáticamente
      } catch (err) {
        manejarFalloFirebase(err, 'Credenciales inválidas. Verifique su acceso corporativo.');
      }
    });
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    resetMessages();

    if (isOffline) return;

    if (!email || !REGEX_CORREO.test(email)) {
      setError('Formato de correo no válido. Verifique la estructura (ej. nombre@empresa.com).');
      return;
    }

    programarAccion('recuperacion', async () => {
      try {
        await sendPasswordResetEmail(auth, email);
        setAccionEnCurso(null);
        setInfo('Si el correo está registrado, recibirá un enlace de recuperación en los próximos minutos.');
      } catch (err) {
        manejarFalloFirebase(err, 'Ha ocurrido un error al procesar la solicitud.');
      }
    });
  };

  const handleSolicitarAcceso = (e) => {
    e.preventDefault();
    resetMessages();
    setInfo('Fixent es una plataforma de acceso cerrado. Solicite sus credenciales directamente al administrador.');
  };

  const mensajeCarga = accionEnCurso === 'recuperacion'
    ? TEXTO_RECUPERACION[idioma]
    : TEXTOS_INGRESO[idioma][faseCarga];

  const textoBotonPrincipal = () => {
    if (isOffline) return 'Esperando conexión...';
    if (accionEnCurso === 'recuperacion') return 'Enviando enlace...';
    if (accionEnCurso === 'ingreso') return 'Iniciando Plataforma...';
    return modoRecuperacion ? 'Enviar enlace de recuperación' : 'Ingresar al Sistema';
  };

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] font-sans selection:bg-cyan-500/30 relative">

      {/* === AVISO DE RED GLOBAL ===
          Capa fija e independiente del layout: no puede ser recortada por la tarjeta
          centrada ni condicionada por breakpoints, por lo que es visible en cualquier
          resolución (móvil, tableta y escritorio). */}
      <AnimatePresence>
        {(isOffline || conexionRestaurada) && (
          <motion.div
            initial={{ y: -48, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -48, opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            role="status"
            aria-live="polite"
            className={`fixed inset-x-0 top-0 z-[210] flex items-center justify-center gap-2.5 px-6 py-2.5 text-center text-sm font-medium text-white shadow-sm ${isOffline ? 'bg-orange-500' : 'bg-emerald-500'}`}
          >
            {isOffline ? <WifiOff className="h-4.5 w-4.5 shrink-0" /> : <Wifi className="h-4.5 w-4.5 shrink-0" />}
            <span>
              {isOffline
                ? 'Sin conexión: Se ha perdido la comunicación con el servidor. Verifique su red.'
                : 'Conexión restaurada. Sistema en línea.'}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* === PANTALLA DE CARGA "TOO PRO" (EXCLUSIVA DEL LOGIN) === */}
      <AnimatePresence>
        {cargando && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[#F8FAFC]"
          >
            <div className="relative flex flex-col items-center justify-center">
              {/* Logo Fixent Libre y Flotante (sin fondo, caja ni sombra proyectada) */}
              <div className="relative z-10 h-20 w-20">
                <FixentLogo className="h-full w-full" />
                {/* Barrido de luz recortado a la silueta del hexágono para preservar la transparencia */}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{ clipPath: RECORTE_HEXAGONO }}
                >
                  <motion.div
                    className="absolute inset-y-0 w-[150%]"
                    style={{
                      background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.9) 50%, transparent 100%)',
                      transform: 'skewX(-20deg)'
                    }}
                    animate={{ x: ['-100%', '100%'] }}
                    transition={{ duration: 0.6, ease: "linear", repeat: Infinity }}
                  />
                </div>
              </div>

              {/* Contenedor de Texto Dinámico */}
              <div className="mt-8 flex flex-col items-center gap-2 z-10 h-10">
                <motion.div
                  className="flex items-center gap-3 text-xs font-bold tracking-widest text-slate-500 uppercase"
                  animate={{ opacity: [0.5, 1, 0.5] }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                >
                  <span className="relative tracking-[0.1em] text-center">
                    {mensajeCarga}
                    <motion.span
                      animate={{ opacity: [0, 1, 0] }}
                      transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
                    >...</motion.span>
                  </span>
                </motion.div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* PANEL IZQUIERDO */}
      <div className="relative hidden w-1/2 flex-col justify-center bg-[#0F172A] px-10 py-12 lg:flex lg:portrait:hidden xl:flex xl:portrait:flex xl:px-16 xl:py-16 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_right,rgba(6,182,212,0.15),transparent_60%)]" />

        <div className="relative z-10 max-w-lg mx-auto">
          <a href="https://fixent-web.vercel.app" target="_blank" rel="noopener noreferrer" className="mb-8 flex items-center gap-3 transition-opacity hover:opacity-90">
            <div className="h-9 w-9">
              <FixentLogo className="w-full h-full" />
            </div>
            <span className="text-xl font-bold tracking-tight text-white">Fixent</span>
          </a>

          <div className="mb-5 inline-flex rounded-full border border-cyan-900 bg-cyan-950/30 px-3 py-1 text-xs font-medium text-cyan-400">
            Plataforma Operativa Inteligente
          </div>

          <h1 className="mb-5 text-4xl font-bold leading-tight tracking-tight text-white xl:text-5xl">
            Mantenimiento <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-cyan-200">Eficiente, Control Total.</span>
          </h1>

          <p className="text-base text-slate-400 leading-relaxed mb-5">
            Despídete de la desorganización, los reportes perdidos en chats y las fallas sorpresa. Fixent conecta a tu equipo en una plataforma unificada.
          </p>

          <div className="mt-8 pt-5 border-t border-slate-800 animate-in fade-in slide-in-from-top-3 duration-1000">
            <div className="inline-flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-950/20 border border-slate-800 shadow-inner">
               <div className="h-9 w-9 rounded-md bg-cyan-950/30 border border-cyan-900 flex items-center justify-center shrink-0">
                  <Building2 className="h-4.5 w-4.5 text-cyan-400" />
               </div>
               <div>
                  <p className="text-xs font-semibold text-slate-100">¿Deseas implementar nuestra plataforma?</p>
                  <a href="https://fixent-web.vercel.app" target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-cyan-400 hover:text-cyan-300 transition-colors group">
                     Conoce Fixent <ArrowLeft className="h-3.5 w-3.5 rotate-180 transition-transform group-hover:translate-x-0.5" />
                  </a>
               </div>
            </div>
          </div>
        </div>
      </div>

      {/* PANEL DERECHO
          El centrado se resuelve con márgenes automáticos en lugar de items-center:
          los márgenes automáticos se colapsan cuando no hay espacio libre, así que al
          crecer la tarjeta (alertas visibles) el contenido se puede recorrer en vez de
          recortarse por arriba. */}
      <div className="flex w-full overflow-y-auto p-6 lg:w-1/2 lg:portrait:w-full xl:w-1/2 xl:portrait:w-1/2 lg:p-8">
        <div className="m-auto w-full max-w-[420px] lg:max-w-[500px]">
          <div className="relative overflow-hidden rounded-[1.5rem] border border-slate-200 bg-white p-5 sm:p-8 lg:p-12 xl:p-10 shadow-2xl shadow-slate-200/50 transition-all duration-500">
            
            <div className="flex w-full lg:hidden lg:portrait:flex xl:hidden xl:portrait:hidden justify-center mb-6 mt-2 lg:mb-8 animate-in fade-in slide-in-from-top-3 duration-1000">
              <FixentLogo className="h-14 w-14 lg:h-16 lg:w-16" />
            </div>

            <div className="relative z-10 xl:mb-8 mb-6 text-center">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 lg:text-3xl xl:text-2xl">
                {modoRecuperacion ? 'Recuperar Acceso' : 'Acceso Operativo'}
              </h2>
              <p className="mt-2 text-sm text-slate-500 lg:text-base xl:text-sm">
                {modoRecuperacion 
                  ? 'Te enviaremos las instrucciones a tu correo' 
                  : 'Ingresa tus credenciales nominales'}
              </p>
            </div>

            {/* === ALERTAS DE FORMULARIO (el estado de red se informa en la barra global) === */}
            {error && !isOffline && (
              <div className="mb-6 flex gap-3 rounded-xl border border-red-100 bg-red-50 p-4 text-red-600 animate-in fade-in slide-in-from-top-2">
                <AlertTriangle className="h-5 w-5 shrink-0" />
                <p className="text-sm font-medium leading-relaxed">{error}</p>
              </div>
            )}

            {info && (
              <div className="mb-6 flex gap-3 rounded-xl border border-cyan-100 bg-cyan-50 p-4 text-cyan-800 animate-in fade-in slide-in-from-top-2">
                <Info className="h-5 w-5 shrink-0 text-cyan-600" />
                <p className="text-sm font-medium leading-relaxed">{info}</p>
              </div>
            )}

            <form onSubmit={modoRecuperacion ? handleResetPassword : handleLogin} noValidate className="relative z-10 space-y-5 lg:space-y-6 xl:space-y-5">
              
              <div> 
                <label className="text-sm font-semibold text-slate-900 xl:mb-3 mb-2 block" htmlFor="email">Correo electrónico</label> 
                <div className="group relative">
                  <Mail className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-cyan-600" />
                  <input
                    id="email"
                    type="email"
                    placeholder="nombre@empresa.com"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); resetMessages(); }}
                    disabled={isOffline}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 lg:py-4 xl:py-3 pl-11 pr-4 text-base font-medium text-slate-950 outline-none transition-all placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500 disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                </div>
              </div>

              {!modoRecuperacion && (
                <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
                  <div className="flex items-center justify-between xl:mb-3 mb-2">
                    <label className="text-sm font-semibold text-slate-900" htmlFor="password">Contraseña</label>
                    <button 
                      type="button"
                      onClick={toggleModo}
                      disabled={isOffline || cargando}
                      className="text-xs font-semibold text-cyan-700 transition-colors hover:text-cyan-600 bg-transparent border-none p-0 cursor-pointer lg:text-sm xl:text-xs disabled:opacity-50"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                  <div className="group relative">
                    <Lock className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-cyan-600" />
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); resetMessages(); }}
                      disabled={isOffline}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 lg:py-4 xl:py-3 pl-11 pr-12 text-base font-medium text-slate-950 outline-none transition-all placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500 disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      disabled={isOffline}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-cyan-600 transition-colors focus:outline-none disabled:opacity-50"
                    >
                      {showPassword ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-5 pt-3 lg:pt-5 xl:pt-3">
                <button
                    type="submit"
                    disabled={cargando || isOffline}
                    className="group relative inline-flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 py-3.5 lg:py-4 xl:py-3.5 text-base font-semibold text-white shadow-md shadow-cyan-500/10 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-cyan-500/20 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 disabled:grayscale-[0.5] overflow-hidden"
                >
                    {!isOffline && !cargando && (
                      <div className="absolute inset-0 translate-x-[-100%] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-[100%] group-active:translate-x-[100%]" />
                    )}
                    <span className="relative z-10 flex items-center gap-2">
                      {textoBotonPrincipal()}
                    </span>
                </button>

                {!modoRecuperacion && (
                  <p className="mx-auto mt-4 max-w-xs px-4 text-center text-xs leading-relaxed text-slate-500 xl:block hidden">
                    Al ingresar, aceptas nuestros <a href="https://fixent-web.vercel.app/terminos" target="_blank" rel="noopener noreferrer" className="font-semibold text-cyan-700 hover:text-cyan-600">Términos de Servicio</a> y nuestra <a href="https://fixent-web.vercel.app/privacidad" target="_blank" rel="noopener noreferrer" className="font-semibold text-cyan-700 hover:text-cyan-600">Política de Privacidad</a>.
                  </p>
                )}
              </div>
            </form>

            <div className="relative z-10 xl:mt-8 mt-6 border-t border-slate-100 xl:pt-6 pt-5 text-center">
                {modoRecuperacion ? (
                  <button 
                    onClick={toggleModo}
                    disabled={cargando}
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 transition-colors hover:text-cyan-700 bg-transparent border-none p-0 cursor-pointer disabled:opacity-50"
                  >
                    <ArrowLeft className="h-4 w-4" /> Volver al inicio de sesión
                  </button>
                ) : (
                  <p className="text-sm font-medium text-slate-600">
                      ¿No tienes una cuenta operativa?{' '}
                      <button 
                        type="button"
                        onClick={handleSolicitarAcceso}
                        disabled={isOffline} 
                        className="font-bold text-cyan-700 transition-colors hover:text-cyan-600 bg-transparent border-none p-0 cursor-pointer lg:text-base xl:text-sm disabled:opacity-50"
                      >
                        Solicitar Acceso
                      </button>
                  </p>
                )}
            </div>

            <div className="relative z-10 xl:mt-6 mt-4 text-center flex flex-col items-center gap-3">
                <div className="inline-flex items-center gap-2 rounded-full border border-slate-100 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-500 shadow-inner">
                    <ShieldCheck className="h-4 w-4 text-cyan-600" />
                    Entorno Seguro AES-256
                </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
