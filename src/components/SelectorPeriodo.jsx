import { useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import Desplegable from './Desplegable';
import CalendarioRango from './CalendarioRango';
import { etiquetaRango } from '../utils/rangoPersonalizado';

/**
 * Selector de periodo con la opción «Personalizado» (RD-067): las opciones de siempre más una última que abre el calendario
 * (`CalendarioRango`). Mientras el rango personalizado está elegido, el selector muestra sus fechas («3 nov – 17 nov») y elegir
 * otra vez esa opción vuelve a abrir el calendario. Cancelar el calendario deja el periodo como estaba.
 *
 * `valor` es la clave del periodo (`'personalizado'` cuando hay un rango); `rango` es `{ desde, hasta }` o null;
 * `onChange(clave)` recibe las opciones normales y `alElegirRango(rango)` el rango confirmado.
 */
const TEXTOS = { es: { personalizado: 'Personalizado…' }, en: { personalizado: 'Custom…' } };

export default function SelectorPeriodo({ idioma, ahora, valor, opciones, rango, onChange, alElegirRango, maximoDias = null, ariaLabel, variante = 'filtro', className = '', resaltado = false }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const [abierto, setAbierto] = useState(false);
  const anclaRef = useRef(null);

  const opcionesConPersonalizado = [
    ...opciones,
    { valor: 'personalizado', etiqueta: rango ? etiquetaRango(rango, idioma, ahora) : t.personalizado, icono: CalendarDays },
  ];

  return (
    <div ref={anclaRef} className={className}>
      <Desplegable
        variante={variante}
        className="w-full"
        ariaLabel={ariaLabel}
        valor={valor}
        opciones={opcionesConPersonalizado}
        resaltado={resaltado}
        onChange={(elegido) => (elegido === 'personalizado' ? setAbierto(true) : onChange(elegido))}
      />
      {abierto && (
        <CalendarioRango
          idioma={idioma}
          ahora={ahora}
          anclaRef={anclaRef}
          rangoInicial={rango}
          maximoDias={maximoDias}
          alCerrar={() => setAbierto(false)}
          alAplicar={(elegido) => { setAbierto(false); alElegirRango(elegido); }}
        />
      )}
    </div>
  );
}
