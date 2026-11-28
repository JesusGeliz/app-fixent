import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { auth, registrarCuentaCorporativa } from '../firebase';
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { Mail, Lock, ShieldCheck, AlertTriangle, Info, ArrowLeft, Building2, Eye, EyeOff, WifiOff, Wifi, User } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import FixentLogo from './FixentLogo';
import PantallaArranque from './PantallaArranque';
import MarcaFixent, { FirmaNexus } from './MarcaFixent';
import { useEstadoRed } from '../hooks/useEstadoRed';

// RN-001 (DOC2 §5): aviso al llegar sin sesión válida. El texto de DOC2 («Su sesión es inválida o ha expirado») se pasó al
// tuteo del resto del producto; es una desviación documental registrada como RD-073.
const AVISO_SESION = {
  es: 'Tu sesión terminó o ya no es válida. Inicia sesión de nuevo.',
  en: 'Your session ended or is no longer valid. Sign in again.'
};

const CLAVE_CIERRE_VOLUNTARIO = 'fixent_cierre_voluntario';

const leerCierreVoluntario = () => {
  try {
    return sessionStorage.getItem(CLAVE_CIERRE_VOLUNTARIO) === '1';
  } catch {
    return false;
  }
};

const REGEX_CORREO = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

// Textos de carga por acción. Describen lo que realmente ocurre (la petición a
// Firebase Auth) y no avanzan por temporizador: la acción se ejecuta de inmediato.
const TEXTO_INGRESO = {
  es: 'Un momento, verificando tus datos',
  en: 'One moment, checking your details'
};

const TEXTO_RECUPERACION = {
  es: 'Un momento, enviando tu enlace de recuperación',
  en: 'One moment, sending your recovery link'
};

const TEXTOS_REGISTRO = {
  es: 'Un momento, creando tu cuenta corporativa',
  en: 'One moment, creating your corporate account'
};

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [nombre, setNombre] = useState('');
  const [nombreEmpresa, setNombreEmpresa] = useState('');
  const idioma = localStorage.getItem('fixent_idioma') || 'es';
  const ubicacion = useLocation();
  const navegar = useNavigate();
  // El aviso solo aplica a una redirección forzada por RutaPrivada, no a un cierre voluntario.
  const [error, setError] = useState(
    ubicacion.state?.motivo === 'sesion' && !leerCierreVoluntario() ? AVISO_SESION[idioma] : ''
  );

  // El aviso se muestra una sola vez: el estado de la redirección vive en el historial del navegador y sobrevive a una
  // recarga, así que sin esto el aviso reaparecía cada vez que se recargaba el Login. Se retira `motivo` y se conserva
  // `desde` (a dónde volver tras iniciar sesión). Sustituye la entrada del historial: no añade una.
  useEffect(() => {
    if (ubicacion.state?.motivo) {
      const { desde } = ubicacion.state;
      navegar(ubicacion.pathname, { replace: true, state: desde ? { desde } : null });
    }
  }, [navegar, ubicacion.pathname, ubicacion.state]);
  const [info, setInfo] = useState('');

  // === ESTADO DE RED (fuente única compartida con el Panel) ===
  const { isOffline, conexionRestaurada, reportarFalloDeRed } = useEstadoRed();

  // === ACCIÓN EN CURSO: null | 'ingreso' | 'recuperacion' | 'registro' ===
  // Un solo estado gobierna el overlay y determina qué mensaje corresponde.
  const [accionEnCurso, setAccionEnCurso] = useState(null);
  const cargando = accionEnCurso !== null;

  const [modoRecuperacion, setModoRecuperacion] = useState(false);
  const [modoRegistro, setModoRegistro] = useState(false);
  const [showPassword, setShowPassword] = useState(false);


  // Cortacorriente: al perder red se destruye el overlay de carga.
  // Es una suscripción al evento del navegador (efecto colateral), no una segunda
  // detección de estado: la verdad del estado de red sigue viviendo en useEstadoRed.
  useEffect(() => {
    const cancelarAccionEnVuelo = () => {
      setAccionEnCurso(null);
      setError('');
    };

    window.addEventListener('offline', cancelarAccionEnVuelo);

    return () => {
      window.removeEventListener('offline', cancelarAccionEnVuelo);
    };
  }, []);

  useEffect(() => {
    try {
      sessionStorage.removeItem(CLAVE_CIERRE_VOLUNTARIO);
    } catch {
      // Sin almacenamiento de sesión no hay bandera que limpiar.
    }
  }, []);

  const resetMessages = () => {
    setError('');
    setInfo('');
  };

  const toggleModo = () => {
    setModoRecuperacion(!modoRecuperacion);
    setModoRegistro(false);
    resetMessages();
    setPassword('');
    setConfirmacion('');
    setShowPassword(false);
  };

  const abrirRegistro = () => {
    setModoRegistro(true);
    setModoRecuperacion(false);
    resetMessages();
    setPassword('');
    setConfirmacion('');
    setShowPassword(false);
  };

  const volverIngreso = () => {
    setModoRegistro(false);
    setModoRecuperacion(false);
    resetMessages();
    setPassword('');
    setConfirmacion('');
    setShowPassword(false);
  };

  // Activa el overlay con la acción declarada y ejecuta la operación real al instante.
  const ejecutarAccion = (accion, ejecutar) => {
    setAccionEnCurso(accion);
    ejecutar();
  };

  const manejarFalloFirebase = (err, mensajeGenerico) => {
    setAccionEnCurso(null);

    if (err.code === 'auth/network-request-failed' || !navigator.onLine) {
      reportarFalloDeRed();
      return;
    }

    if (err.code === 'auth/too-many-requests') {
      setError(idioma === 'es' ? 'Acceso bloqueado por varios intentos fallidos. Inténtalo de nuevo en unos minutos.' : 'Access is temporarily blocked after several failed attempts. Try again in a few minutes.');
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
      setError(idioma === 'es' ? 'Escribe tu correo electrónico y tu contraseña.' : 'Enter your email and password.');
      return;
    }

    // 2. ESCUDO: Solo el correo está vacío
    if (!email) {
      setError(idioma === 'es' ? 'Escribe tu correo electrónico corporativo.' : 'Enter your corporate email.');
      return;
    }

    // 3. ESCUDO: Formato de correo inválido (Falta el @ o el dominio)
    if (!REGEX_CORREO.test(email)) {
      setError(idioma === 'es' ? 'El formato del correo no es válido. Revisa que tenga la forma nombre@empresa.com.' : 'The email format is not valid. Check that it looks like name@company.com.');
      return;
    }

    // 4. ESCUDO: Solo la contraseña está vacía
    if (!password) {
      setError(idioma === 'es' ? 'Escribe tu contraseña.' : 'Enter your password.');
      return;
    }

    // 5. ESCUDO: Longitud mínima de contraseña (Regla de seguridad de Firebase)
    if (password.length < 6) {
      setError(idioma === 'es' ? 'Tu contraseña debe tener al menos 6 caracteres.' : 'Your password must have at least 6 characters.');
      return;
    }

    ejecutarAccion('ingreso', async () => {
      try {
        await signInWithEmailAndPassword(auth, email, password);
        // Si tiene éxito, el componente App lo enviará al Panel automáticamente
      } catch (err) {
        manejarFalloFirebase(err, idioma === 'es' ? 'El correo o la contraseña no son correctos. Revisa tus datos e inténtalo de nuevo.' : 'The email or password is not correct. Check your details and try again.');
      }
    });
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    resetMessages();

    if (isOffline) return;

    if (!email || !REGEX_CORREO.test(email)) {
      setError(idioma === 'es' ? 'El formato del correo no es válido. Revisa que tenga la forma nombre@empresa.com.' : 'The email format is not valid. Check that it looks like name@company.com.');
      return;
    }

    ejecutarAccion('recuperacion', async () => {
      try {
        await sendPasswordResetEmail(auth, email);
        setAccionEnCurso(null);
        setInfo(idioma === 'es' ? 'Si el correo está registrado, recibirás un enlace de recuperación en los próximos minutos.' : 'If the email is registered, you will receive a recovery link within a few minutes.');
      } catch (err) {
        manejarFalloFirebase(err, idioma === 'es' ? 'No se pudo procesar la solicitud. Inténtalo de nuevo en un momento.' : 'The request could not be processed. Try again in a moment.');
      }
    });
  };

  const handleRegistro = async (e) => {
    e.preventDefault();
    resetMessages();

    if (isOffline) return;

    if (!nombre.trim() || nombre.trim().length < 2) {
      setError(idioma === 'es' ? 'Escribe tu nombre completo para identificar al administrador de la cuenta.' : 'Enter your full name to identify the account administrator.');
      return;
    }

    if (!nombreEmpresa.trim() || nombreEmpresa.trim().length < 2) {
      setError(idioma === 'es' ? 'Escribe el nombre de tu empresa o cooperativa. Aparecerá en las etiquetas físicas.' : 'Enter your company or cooperative name. It will appear on physical labels.');
      return;
    }

    if (!email || !REGEX_CORREO.test(email)) {
      setError(idioma === 'es' ? 'El formato del correo no es válido. Revisa que tenga la forma nombre@empresa.com.' : 'The email format is not valid. Check that it looks like name@company.com.');
      return;
    }

    if (!password || password.length < 8) {
      setError(idioma === 'es' ? 'La contraseña debe tener al menos 8 caracteres.' : 'The password must have at least 8 characters.');
      return;
    }

    if (password !== confirmacion) {
      setError(idioma === 'es' ? 'Las contraseñas no coinciden. Revísalas e inténtalo de nuevo.' : 'The passwords do not match. Check them and try again.');
      return;
    }

    ejecutarAccion('registro', async () => {
      try {
        await registrarCuentaCorporativa({
          nombre: nombre.trim(),
          nombreEmpresa: nombreEmpresa.trim(),
          email,
          password,
        });
      } catch (err) {
        const mensaje = err.code === 'auth/email-already-in-use'
          ? (idioma === 'es' ? 'Este correo ya tiene una cuenta. Inicia sesión o recupera tu acceso.' : 'This email already has an account. Sign in or recover your access.')
          : (idioma === 'es' ? 'No se pudo crear la cuenta corporativa. Revisa los datos e inténtalo de nuevo.' : 'The corporate account could not be created. Check the details and try again.');
        manejarFalloFirebase(err, mensaje);
      }
    });
  };

  const mensajeCarga = accionEnCurso === 'recuperacion'
    ? TEXTO_RECUPERACION[idioma]
    : accionEnCurso === 'registro'
      ? TEXTOS_REGISTRO[idioma]
      : TEXTO_INGRESO[idioma];

  const textoBotonPrincipal = () => {
    if (isOffline) return idioma === 'es' ? 'Esperando conexión...' : 'Waiting for connection...';
    if (accionEnCurso === 'recuperacion') return idioma === 'es' ? 'Enviando enlace...' : 'Sending link...';
    if (accionEnCurso === 'ingreso') return idioma === 'es' ? 'Iniciando Plataforma...' : 'Starting platform...';
    if (accionEnCurso === 'registro') return idioma === 'es' ? 'Creando cuenta...' : 'Creating account...';
    if (modoRegistro) return idioma === 'es' ? 'Crear cuenta corporativa' : 'Create corporate account';
    return modoRecuperacion
      ? (idioma === 'es' ? 'Enviar enlace de recuperación' : 'Send recovery link')
      : (idioma === 'es' ? 'Ingresar al sistema' : 'Sign in');
  };

  const enviarFormulario = modoRegistro
    ? handleRegistro
    : modoRecuperacion
      ? handleResetPassword
      : handleLogin;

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
                ? (idioma === 'es' ? 'Sin conexión: se perdió la comunicación con el servidor. Revisa tu red.' : 'Offline: the connection to the server was lost. Check your network.')
                : (idioma === 'es' ? 'Conexión restaurada. Sistema en línea.' : 'Connection restored. System online.')}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pantalla de carga mientras se valida o se envía la acción (RD-071): la misma pieza que la pantalla de arranque
          (logo con barrido de luz), con una línea que dice qué se está haciendo de verdad según la acción en curso. */}
      <AnimatePresence>
        {cargando && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="fixed inset-0 z-[200]"
          >
            <PantallaArranque mensaje={mensajeCarga} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* PANEL IZQUIERDO */}
      <div className="relative hidden w-1/2 flex-col justify-center bg-[#0F172A] px-10 py-12 lg:flex lg:portrait:hidden xl:flex xl:portrait:flex xl:px-16 xl:py-16 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_right,rgba(6,182,212,0.15),transparent_60%)]" />

        <div className="relative z-10 max-w-lg mx-auto">
          <a href="https://fixent-web.vercel.app" target="_blank" rel="noopener noreferrer" className="mb-8 flex items-center gap-3 transition-opacity hover:opacity-90">
            <MarcaFixent tono="oscuro" tamano="grande" />
          </a>

          <div className="mb-5 inline-flex rounded-full border border-cyan-900 bg-cyan-950/30 px-3 py-1 text-xs font-medium text-cyan-400">
            {idioma === 'es' ? 'Plataforma operativa inteligente' : 'Smart operations platform'}
          </div>

          <h1 className="mb-5 text-4xl font-bold leading-tight tracking-tight text-white xl:text-5xl">
            {idioma === 'es' ? 'Mantenimiento' : 'Efficient maintenance,'} <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-cyan-200">{idioma === 'es' ? 'Eficiente, control total.' : 'total control.'}</span>
          </h1>

          <p className="text-base text-slate-400 leading-relaxed mb-5">
            {idioma === 'es' ? 'Despídete de la desorganización, los reportes perdidos en chats y las fallas sorpresa. Fixent conecta a tu equipo en una plataforma unificada.' : 'Say goodbye to disorganization, reports lost in chats and surprise failures. Fixent connects your team on one unified platform.'}
          </p>

          <div className="mt-8 pt-5 border-t border-slate-800 animate-in fade-in slide-in-from-top-3 duration-1000">
            <div className="inline-flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-950/20 border border-slate-800 shadow-inner">
               <div className="h-9 w-9 rounded-md bg-cyan-950/30 border border-cyan-900 flex items-center justify-center shrink-0">
                  <Building2 className="h-4.5 w-4.5 text-cyan-400" />
               </div>
               <div>
                  <p className="text-xs font-semibold text-slate-100">{idioma === 'es' ? '¿Quieres implementar Fixent en tu empresa?' : 'Want to bring Fixent to your company?'}</p>
                  <a href="https://fixent-web.vercel.app" target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-cyan-400 hover:text-cyan-300 transition-colors group">
                     {idioma === 'es' ? 'Conoce Fixent' : 'Discover Fixent'} <ArrowLeft className="h-3.5 w-3.5 rotate-180 transition-transform group-hover:translate-x-0.5" />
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
              <div className="flex flex-col items-center gap-2">
                <FixentLogo className="h-14 w-14 lg:h-16 lg:w-16" />
                <FirmaNexus tono="claro" className="!text-[11px]" />
              </div>
            </div>

            <div className="relative z-10 xl:mb-8 mb-6 text-center">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 lg:text-3xl xl:text-2xl">
                {modoRegistro
                  ? (idioma === 'es' ? 'Registro de cuenta corporativa' : 'Corporate account sign up')
                  : modoRecuperacion
                    ? (idioma === 'es' ? 'Recuperar acceso' : 'Recover access')
                    : (idioma === 'es' ? 'Acceso operativo' : 'Operational access')}
              </h2>
              <p className="mt-2 text-sm text-slate-500 lg:text-base xl:text-sm">
                {modoRegistro
                  ? (idioma === 'es' ? 'Crea el espacio de trabajo de tu empresa. El equipo inicia vacío, listo para operar.' : 'Create your company workspace. The team starts empty and ready to operate.')
                  : modoRecuperacion
                    ? (idioma === 'es' ? 'Se enviarán las instrucciones a tu correo' : 'The instructions will be sent to your email')
                    : (idioma === 'es' ? 'Ingresa tus datos de acceso' : 'Enter your sign-in details')}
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

            <form onSubmit={enviarFormulario} noValidate className="relative z-10 space-y-5 lg:space-y-6 xl:space-y-5">

              {modoRegistro && (
                <>
                  <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
                    <label className="text-sm font-semibold text-slate-900 xl:mb-3 mb-2 block" htmlFor="nombre">{idioma === 'es' ? 'Nombre del administrador' : 'Administrator name'}</label>
                    <div className="group relative">
                      <User className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-cyan-600" />
                      <input
                        id="nombre"
                        type="text"
                        autoComplete="name"
                        placeholder={idioma === 'es' ? 'Ej. Ana María Restrepo' : 'E.g. Ana Maria Restrepo'}
                        value={nombre}
                        onChange={(e) => { setNombre(e.target.value); resetMessages(); }}
                        disabled={isOffline}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 lg:py-4 xl:py-3 pl-11 pr-4 text-base font-medium text-slate-950 outline-none transition-all placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500 disabled:opacity-60 disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>
                  <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
                    <label className="text-sm font-semibold text-slate-900 xl:mb-3 mb-2 block" htmlFor="empresa">{idioma === 'es' ? 'Nombre de la empresa' : 'Company name'}</label>
                    <div className="group relative">
                      <Building2 className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-cyan-600" />
                      <input
                        id="empresa"
                        type="text"
                        autoComplete="organization"
                        placeholder={idioma === 'es' ? 'Ej. Cooperativa Andina' : 'E.g. Andean Cooperative'}
                        value={nombreEmpresa}
                        onChange={(e) => { setNombreEmpresa(e.target.value); resetMessages(); }}
                        disabled={isOffline}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 lg:py-4 xl:py-3 pl-11 pr-4 text-base font-medium text-slate-950 outline-none transition-all placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500 disabled:opacity-60 disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>
                </>
              )}
              
              <div> 
                <label className="text-sm font-semibold text-slate-900 xl:mb-3 mb-2 block" htmlFor="email">{idioma === 'es' ? 'Correo electrónico' : 'Email'}</label> 
                <div className="group relative">
                  <Mail className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-cyan-600" />
                  <input
                    id="email"
                    type="email"
                    placeholder={idioma === 'es' ? 'nombre@empresa.com' : 'name@company.com'}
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
                    <label className="text-sm font-semibold text-slate-900" htmlFor="password">{idioma === 'es' ? 'Contraseña' : 'Password'}</label>
                    {!modoRegistro && (
                    <button 
                      type="button"
                      onClick={toggleModo}
                      disabled={isOffline || cargando}
                      className="text-xs font-semibold text-cyan-700 transition-colors hover:text-cyan-600 bg-transparent border-none p-0 cursor-pointer lg:text-sm xl:text-xs disabled:opacity-50"
                    >
                      {idioma === 'es' ? '¿Olvidaste tu contraseña?' : 'Forgot your password?'}
                    </button>
                    )}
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

              {modoRegistro && (
                <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
                  <label className="text-sm font-semibold text-slate-900 xl:mb-3 mb-2 block" htmlFor="confirmacion">{idioma === 'es' ? 'Confirmar contraseña' : 'Confirm password'}</label>
                  <div className="group relative">
                    <Lock className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-cyan-600" />
                    <input
                      id="confirmacion"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="••••••••"
                      value={confirmacion}
                      onChange={(e) => { setConfirmacion(e.target.value); resetMessages(); }}
                      disabled={isOffline}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 lg:py-4 xl:py-3 pl-11 pr-4 text-base font-medium text-slate-950 outline-none transition-all placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500 disabled:opacity-60 disabled:cursor-not-allowed"
                    />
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
                    {idioma === 'es' ? 'Al ingresar, aceptas los' : 'By signing in, you accept the'} <a href="https://fixent-web.vercel.app/terminos" target="_blank" rel="noopener noreferrer" className="font-semibold text-cyan-700 hover:text-cyan-600">{idioma === 'es' ? 'Términos de servicio' : 'Terms of service'}</a> {idioma === 'es' ? 'y la' : 'and the'} <a href="https://fixent-web.vercel.app/privacidad" target="_blank" rel="noopener noreferrer" className="font-semibold text-cyan-700 hover:text-cyan-600">{idioma === 'es' ? 'Política de privacidad' : 'Privacy policy'}</a>.
                  </p>
                )}
              </div>
            </form>

            <div className="relative z-10 xl:mt-8 mt-6 border-t border-slate-100 xl:pt-6 pt-5 text-center">
                {modoRecuperacion || modoRegistro ? (
                  <button 
                    onClick={volverIngreso}
                    disabled={cargando}
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 transition-colors hover:text-cyan-700 bg-transparent border-none p-0 cursor-pointer disabled:opacity-50"
                  >
                    <ArrowLeft className="h-4 w-4" /> {idioma === 'es' ? 'Volver al inicio de sesión' : 'Back to sign in'}
                  </button>
                ) : (
                  <p className="text-sm font-medium text-slate-600">
                      {idioma === 'es' ? '¿Primera vez en Fixent?' : 'First time on Fixent?'}{' '}
                      <button 
                        type="button"
                        onClick={abrirRegistro}
                        disabled={isOffline} 
                        className="font-bold text-cyan-700 transition-colors hover:text-cyan-600 bg-transparent border-none p-0 cursor-pointer lg:text-base xl:text-sm disabled:opacity-50"
                      >
                        {idioma === 'es' ? 'Registrar cuenta corporativa' : 'Register corporate account'}
                      </button>
                  </p>
                )}
            </div>

            <div className="relative z-10 xl:mt-6 mt-4 text-center flex flex-col items-center gap-3">
                <div className="inline-flex items-center gap-2 rounded-full border border-slate-100 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-500 shadow-inner">
                    <ShieldCheck className="h-4 w-4 text-cyan-600" />
                    {idioma === 'es' ? 'Entorno Seguro AES-256' : 'Secure environment AES-256'}
                </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
