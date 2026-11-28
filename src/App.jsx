import { useState, useEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { auth } from './firebase';
import { onAuthStateChanged } from 'firebase/auth';
import PantallaArranque from './components/PantallaArranque';

// Carga diferida por ruta: quien escanea un QR (actor de campo, sin sesión) solo
// descarga la página de reporte, no el Panel completo. Los chunks quedan en el
// precaché de la PWA, de modo que la navegación sigue funcionando sin red.
const Login = lazy(() => import('./components/Login'));
const PanelControl = lazy(() => import('./components/Panel'));
const ReporteQR = lazy(() => import('./components/ReporteQR'));


// Ruta privada: sin sesión se redirige a /login recordando el destino original
// (solo el pathname, estado interno del router: no admite redirecciones externas).
// `motivo` activa el aviso de RN-001 en el Login.
// Mientras se descarga la pantalla de /login se queda a la vista la pantalla de arranque: el router hace la
// navegación como transición y, sin esto, React mantendría en pantalla un hueco en blanco hasta que llegue.
function RutaPrivada({ usuario, children }) {
  const ubicacion = useLocation();
  if (!usuario) {
    return (
      <>
        <Navigate to="/login" replace state={{ desde: ubicacion.pathname, motivo: 'sesion' }} />
        <PantallaArranque />
      </>
    );
  }
  return children;
}

// Ruta de invitado: con sesión activa, /login devuelve al panel.
function RutaInvitado({ usuario, children }) {
  const ubicacion = useLocation();
  if (usuario) {
    return <Navigate to={ubicacion.state?.desde || '/'} replace />;
  }
  return children;
}

function App() {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUsuario(user);
      setCargando(false);
    });

    return () => unsubscribe();
  }, []);

  // Pantalla de arranque mientras Firebase resuelve la sesión: evita el parpadeo
  // del Login frente a un usuario ya autenticado.
  if (cargando) {
    return <PantallaArranque />;
  }

  return (
    <BrowserRouter>
      <div className="h-full w-full">
        <Suspense fallback={<PantallaArranque />}>
        <Routes>
          <Route path="/login" element={<RutaInvitado usuario={usuario}><Login /></RutaInvitado>} />
          <Route path="/" element={<RutaPrivada usuario={usuario}><PanelControl usuario={usuario} /></RutaPrivada>} />
          {/* Ruta pública: destino de los QR impresos (actor de campo sin sesión). */}
          <Route path="/reportar/:idQR" element={<ReporteQR />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </div>
    </BrowserRouter>
  );
}

export default App;
