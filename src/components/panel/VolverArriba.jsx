import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import BotonIcono from './BotonIcono';
import { useAnimaciones } from '../../hooks/useAnimaciones';
import { desplazarHasta } from '../../utils/desplazamiento';

const UMBRAL_PX = 480; // cuánto hay que bajar para que aparezca
const TEXTOS = { es: 'Volver arriba', en: 'Back to top' };

/**
 * Botón redondo y pequeño, abajo a la derecha del contenido, que aparece solo después de bajar un buen trecho y
 * sube al inicio de la pantalla (RD-062). Un único componente para todas las listas largas (Bandeja, Actividad,
 * Estadísticas, Equipo). La subida la anima Fixent con su propia curva (RD-067, `desplazarHasta`) para que se vea
 * igual en todos los equipos; con las animaciones apagadas sube de golpe.
 * `contenedor`: referencia al elemento que hace scroll.
 */
export default function VolverArriba({ contenedor, idioma }) {
  const { animar } = useAnimaciones();
  const [visible, setVisible] = useState(false);
  const cancelar = useRef(() => {});
  const texto = TEXTOS[idioma] ?? TEXTOS.es;

  useEffect(() => {
    const elemento = contenedor.current;
    if (!elemento) return undefined;
    const alDesplazar = () => setVisible(elemento.scrollTop > UMBRAL_PX);
    elemento.addEventListener('scroll', alDesplazar, { passive: true });
    return () => {
      elemento.removeEventListener('scroll', alDesplazar);
      cancelar.current();
    };
  }, [contenedor]);

  if (!visible) return null;
  return (
    <div className="fixed bottom-6 right-8 z-40 animate-in fade-in duration-200">
      <BotonIcono
        etiqueta={texto}
        alineacion="derecha"
        lado="arriba"
        onClick={() => {
          cancelar.current();
          cancelar.current = desplazarHasta(contenedor.current, 0, { animar });
        }}
        className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-lg transition-colors hover:text-cyan-700"
      >
        <ArrowUp className="h-5 w-5" aria-hidden="true" />
      </BotonIcono>
    </div>
  );
}
