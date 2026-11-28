import EncabezadoSeccion from './EncabezadoSeccion';
import ChipsResumen from './ChipsResumen';
import BloqueAtencion from './inicio/BloqueAtencion';
import BloqueEquipo from './inicio/BloqueEquipo';
import BloqueNovedades from './inicio/BloqueNovedades';
import BloqueTendencia from './inicio/BloqueTendencia';
import TarjetasCifras from './inicio/TarjetasCifras';
import ConEsqueleto, { Bloque, EsqueletoInicio } from './Esqueletos';
import { resolverAsunto } from './inicio/accionesAsunto';
import { useAhora } from '../../hooks/useAhora';
import { useEsqueleto } from '../../hooks/useEsqueleto';
import { saludoPara } from '../../utils/saludo';
import { detallePara, duracionCorta, evaluarSalud, frasePara } from '../../utils/saludEmpresa';
import { asuntosDeAtencion } from '../../utils/atencionInicio';
import { jornadaPorTecnico } from '../../utils/jornadaEquipo';
import { esServicioEnCampo } from '../../utils/servicioCampo';

const TEXTOS = {
  es: {
    cargando: 'Cargando datos en tiempo real…',
    sla: (n) => (n === 1 ? 'plazo vencido' : 'plazos vencidos'), slaInfo: 'Tickets abiertos que ya pasaron su plazo: el SLA de su especialidad o, en un servicio agendado, la hora programada más la tolerancia.',
    sinTecnico: 'esperando técnico', sinTecnicoInfo: (min) => `Tickets que llevan más de ${duracionCorta(min)} sin técnico asignado.`,
    bloqueados: (n) => (n === 1 ? 'bloqueado' : 'bloqueados'), bloqueadosInfo: 'Tickets detenidos por un bloqueo. Una pausa no cuenta.',
    proximos: (n) => (n === 1 ? 'servicio próximo sin técnico' : 'servicios próximos sin técnico'), proximosInfo: 'Servicios en campo para las próximas 24 horas, o recién pasados de hora, que aún no tienen técnico.',
  },
  en: {
    cargando: 'Loading real-time data…',
    sla: () => 'past deadline', slaInfo: 'Open tickets that are past their deadline: the SLA of their specialty or, for a scheduled service, the scheduled time plus the tolerance.',
    sinTecnico: 'waiting for a technician', sinTecnicoInfo: (min) => `Tickets that have waited over ${duracionCorta(min)} without an assigned technician.`,
    bloqueados: () => 'blocked', bloqueadosInfo: 'Tickets stopped by a block. A pause does not count.',
    proximos: (n) => (n === 1 ? 'upcoming service without a technician' : 'upcoming services without a technician'), proximosInfo: 'Field services within the next 24 hours, or just past their time, that do not have a technician yet.',
  },
};

const ESTILO_SALUD = {
  orden: { frase: 'text-emerald-600' },
  atencion: { frase: 'text-amber-700' },
  riesgo: { frase: 'text-orange-600' },
  critico: { frase: 'text-rose-600' },
};

/**
 * Inicio: seis bloques —saludo con la salud de la operación, cifras del día, «Requieren atención ahora»,
 * Novedades, Equipo y Tendencia—. Cada bloque lleva a donde esa información ya vive (Estadísticas, Bandeja,
 * Equipo); solo «Requieren atención» y «Novedades» abren páginas propias, porque no existen en otro lugar.
 */
export default function SeccionInicio({
  idioma, nombre, tickets, cargando, especialidades, personal, ubicaciones, umbralesSalud, jornadaCuentas,
  irASeccion, irAActividad, irAlTicket, irABandeja, irAEstadisticas, accionesRapidas, dia, alCambiarDia,
}) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const ahora = useAhora();
  // Esqueleto de carga (RD-066): aparece si los datos tardan más de 200 ms y se queda al menos 0,5 s. Mientras no hay
  // datos listos, el saludo va solo (nunca un «todo en orden» provisional) y la frase de salud espera.
  const fase = useEsqueleto(cargando);
  const datosListos = fase === 'listo';
  // Día que muestra Inicio (Hoy o Ayer): lo elige el selector de las cifras y lo obedecen cifras, Novedades, Equipo y Tendencia.
  // «Requieren atención ahora» no lo obedece: siempre es el presente. El estado vive en el Panel (RD-062).

  const evaluacion = evaluarSalud({ tickets, especialidades, ahora, umbrales: umbralesSalud });
  const estiloSalud = ESTILO_SALUD[evaluacion.estado];
  const detalleSinActividad = evaluacion.sinActividad ? detallePara(evaluacion, idioma, umbralesSalud)[0].texto : null;

  // Acciones rápidas (RD-040): lo que ya tiene su ventana se abre encima de Inicio; lo demás navega como antes.
  const acciones = { irAlTicket, irASeccion, irABandeja, ...accionesRapidas };

  const jornadas = jornadaPorTecnico(personal, jornadaCuentas);
  const asuntos = asuntosDeAtencion({ tickets, especialidades, personal, jornadaPorTecnico: jornadas, ahora, umbrales: umbralesSalud });

  // Saludo + frase de salud: la frase solo aparece cuando los datos ya llegaron (nunca un
  // «todo en orden» provisional mientras se cargan).
  const titulo = !datosListos
    ? saludoPara(ahora, nombre, idioma)
    : (
      <>
        {saludoPara(ahora, nombre, idioma)}.{' '}
        <span className={estiloSalud.frase}>{frasePara(evaluacion, idioma)}</span>
      </>
    );
  // Los motivos de la frase de salud son chips con contador (RD-063): cada uno con su cifra y, si hay tickets, tocable
  // para ver exactamente esos tickets en la Bandeja. Sin colores ni puntos (RD-067): la cifra y su descripción.
  const { sla, sinAsignar, bloqueadas, proximosSinTecnico } = evaluacion.senales;
  const alBandeja = (estado) => () => irABandeja({ filtro: 'todos', estado });
  const chipsSalud = [
    { clave: 'sla', cifra: sla.cantidad, etiqueta: t.sla(sla.cantidad), info: t.slaInfo, alPulsar: sla.cantidad > 0 ? alBandeja('slaVencido') : undefined },
    { clave: 'sinAsignar', cifra: sinAsignar.cantidad, etiqueta: t.sinTecnico, info: t.sinTecnicoInfo(umbralesSalud.sinAsignarMin), alPulsar: sinAsignar.cantidad > 0 ? alBandeja('sinTecnico') : undefined },
    { clave: 'bloqueadas', cifra: bloqueadas.cantidad, etiqueta: t.bloqueados(bloqueadas.cantidad), info: t.bloqueadosInfo, alPulsar: bloqueadas.cantidad > 0 ? alBandeja('bloqueados') : undefined },
    // Solo una empresa con servicios en campo ve este motivo: para las demás sería un «0» sin sentido.
    ...(tickets.some(esServicioEnCampo) ? [{ clave: 'proximos', cifra: proximosSinTecnico.cantidad, etiqueta: t.proximos(proximosSinTecnico.cantidad), info: t.proximosInfo, alPulsar: proximosSinTecnico.cantidad > 0 ? alBandeja('proximoSinTecnico') : undefined }] : []),
  ];
  const descripcion = !datosListos
    ? <div className="flex h-[26px] items-center">{fase === 'esqueleto' && <Bloque className="h-4 w-72 max-w-full" />}</div>
    : (
      <div role="status">
        {detalleSinActividad ?? <ChipsResumen chips={chipsSalud} idioma={idioma} maximo={4} />}
      </div>
    );

  return (
    <div className="flex flex-1 flex-col space-y-5">
      <EncabezadoSeccion titulo={titulo} descripcion={descripcion} />

      <ConEsqueleto fase={fase} idioma={idioma} etiqueta={t.cargando} esqueleto={<EsqueletoInicio />} className="space-y-5">
        <TarjetasCifras idioma={idioma} tickets={tickets} ahora={ahora} dia={dia} alCambiarDia={alCambiarDia} alBandeja={irABandeja} alEstadisticas={(destino) => irAEstadisticas(destino ?? {})} />

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <BloqueAtencion className="xl:col-span-2" idioma={idioma} asuntos={asuntos} ubicaciones={ubicaciones} alAccion={(asunto) => resolverAsunto(asunto, acciones)} alVerTodo={() => irASeccion('atencion')} />
          <BloqueNovedades idioma={idioma} tickets={tickets} ubicaciones={ubicaciones} ahora={ahora} dia={dia} irAlTicket={acciones.abrirTicket ?? irAlTicket} alVerTodo={() => irAActividad(dia)} />
        </div>
        {/* Equipo recibe más ancho que antes (2/5 en lugar de 1/3) para que cada nombre quepa completo en una línea. */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <BloqueEquipo idioma={idioma} personal={personal} tickets={tickets} jornadas={jornadas} dia={dia} ahora={ahora} alEquipo={() => irAEstadisticas({ pestana: 'equipo', periodo: dia })} alRestantes={() => irAEstadisticas({ pestana: 'equipo', periodo: dia })} alDesempeno={(idTecnico) => irAEstadisticas({ pestana: 'equipo', idTecnico, periodo: dia })} />
          <BloqueTendencia idioma={idioma} tickets={tickets} ahora={ahora} dia={dia} alEstadisticas={() => irAEstadisticas({ periodo: dia })} />
        </div>
      </ConEsqueleto>
    </div>
  );
}
