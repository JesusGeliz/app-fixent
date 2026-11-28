import { useEffect, useRef, useState } from 'react';
import { useAlEntrar, useAnimaciones } from '../../hooks/useAnimaciones';

const DURACION_MS = 800;
const suavizar = (k) => 1 - (1 - k) ** 3; // desaceleración suave (ease-out cúbico)

/**
 * Cifra que cuenta hasta su valor real. La primera vez parte de 0; cuando el dato cambia parte del
 * valor que ya mostraba (no de 0). Con `formato` se pinta con unidades (p. ej. minutos → «2 h 15 min»).
 * No cuenta hasta que la cifra entra en pantalla (scroll). Sin animaciones (interruptor apagado o
 * dispositivo en «reducir movimiento») muestra el valor directo.
 */
export default function NumeroAnimado({ valor, formato = (n) => String(Math.round(n)) }) {
  const { animar } = useAnimaciones();
  const [ref, visto] = useAlEntrar();
  const [mostrado, setMostrado] = useState(0);
  const ultimoMostrado = useRef(0);

  useEffect(() => {
    if (!animar) {
      ultimoMostrado.current = valor;
      return undefined;
    }
    if (!visto) return undefined;
    const desde = ultimoMostrado.current;
    let inicio = null;
    let cuadro = 0;
    const paso = (instante) => {
      if (inicio === null) inicio = instante;
      const avance = Math.min(1, (instante - inicio) / DURACION_MS);
      const actual = desde + (valor - desde) * suavizar(avance);
      ultimoMostrado.current = actual;
      setMostrado(actual);
      if (avance < 1) cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [valor, animar, visto]);

  return <span ref={ref} className="tabular-nums">{formato(animar ? mostrado : valor)}</span>;
}
