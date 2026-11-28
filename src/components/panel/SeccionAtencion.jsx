import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import EncabezadoSeccion from './EncabezadoSeccion';
import { EstadoVacio } from './PiezasAnalitica';
import { CLASE_BOTON_SECUNDARIO } from './estilosBoton';
import TarjetaAsunto from './inicio/TarjetaAsunto';
import ConEsqueleto, { Bloque, EsqueletoLista } from './Esqueletos';
import { resolverAsunto } from './inicio/accionesAsunto';
import { useAhora } from '../../hooks/useAhora';
import { useEsqueleto } from '../../hooks/useEsqueleto';
import { asuntosDeAtencion } from '../../utils/atencionInicio';
import { jornadaPorTecnico } from '../../utils/jornadaEquipo';

const TEXTOS = {
  es: {
    titulo: 'Requieren atención ahora',
    descripcion: (n) => (n === 0 ? 'Nada requiere tu atención en este momento.' : `${n} ${n === 1 ? 'asunto' : 'asuntos'}, ordenados por tiempo de espera: del más antiguo al más reciente.`),
    volver: 'Inicio', vacio: 'Sin urgencias: nada requiere tu atención ahora.',
  },
  en: {
    titulo: 'Needs attention now',
    descripcion: (n) => (n === 0 ? 'Nothing needs your attention right now.' : `${n} ${n === 1 ? 'item' : 'items'}, sorted by waiting time: oldest first.`),
    volver: 'Home', vacio: 'Nothing urgent: nothing needs your attention right now.',
  },
};

/** Lista completa de «Requieren atención ahora»: las mismas tarjetas de Inicio, sin el tope de cinco. */
export default function SeccionAtencion({
  idioma, cargando = false, tickets, especialidades, personal, ubicaciones, jornadaCuentas, umbralesSalud, irASeccion, irAlTicket, irABandeja, accionesRapidas,
}) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const ahora = useAhora();
  const fase = useEsqueleto(cargando); // esqueleto de carga (RD-066)
  const asuntos = asuntosDeAtencion({ tickets, especialidades, personal, jornadaPorTecnico: jornadaPorTecnico(personal, jornadaCuentas), ahora, umbrales: umbralesSalud });

  return (
    <div className="flex flex-1 flex-col space-y-4">
      <EncabezadoSeccion
        titulo={t.titulo}
        descripcion={fase === 'listo' ? t.descripcion(asuntos.length) : <div className="flex h-6 items-center">{fase === 'esqueleto' && <Bloque className="h-4 w-64 max-w-full" />}</div>}
        accion={<button type="button" onClick={() => irASeccion('inicio')} className={`${CLASE_BOTON_SECUNDARIO} !px-3 !py-1.5 !text-xs`}><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />{t.volver}</button>}
      />
      <ConEsqueleto fase={fase} idioma={idioma} esqueleto={<EsqueletoLista filas={4} alto="tarjeta" />}>
        {asuntos.length === 0 ? (
          <EstadoVacio icono={CheckCircle2} texto={t.vacio} />
        ) : (
          <ul className="max-w-5xl space-y-2">
            {asuntos.map((asunto) => (
              <TarjetaAsunto key={asunto.clave} asunto={asunto} idioma={idioma} ubicaciones={ubicaciones} alAccion={(a) => resolverAsunto(a, { irAlTicket, irASeccion, irABandeja, ...accionesRapidas })} />
            ))}
          </ul>
        )}
      </ConEsqueleto>
    </div>
  );
}
