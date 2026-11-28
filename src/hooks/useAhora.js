import { useEffect, useState } from 'react';

// Reloj real para pantallas con tiempos (SLA vencido, antigüedad): se actualiza cada minuto.
export function useAhora(intervaloMs = 60000) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), intervaloMs);
    return () => clearInterval(id);
  }, [intervaloMs]);
  return ahora;
}
