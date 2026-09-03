import { useState, useEffect } from 'react';
import { auth } from './firebase'; 
import { onAuthStateChanged } from 'firebase/auth';
import Login from './components/Login';
import PanelControl from './components/Panel';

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

  // Pantalla blanca ultrarrápida para evitar el glitch visual de Firebase
  if (cargando) {
    return <div className="h-screen w-screen bg-[#F8FAFC]"></div>;
  }

  return (
    <div className="h-full w-full">
      {usuario ? <PanelControl /> : <Login />}
    </div>
  );
}

export default App;