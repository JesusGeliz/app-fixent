import { UserX } from 'lucide-react';
import TarjetaVisita from './TarjetaVisita';
import { nombresDeEspecialidad } from '../../../utils/especialidadesTecnico';

// Las dos vistas de la Agenda (RD-099): un día (cada técnico con sus visitas en orden de hora) y una semana (técnicos en
// filas, días en columnas). En pantallas pequeñas la semana no cabe en columnas sin scroll horizontal: se muestra como una
// tarjeta por técnico con los días que tienen visitas, una debajo de otra.

const TEXTOS = {
  es: {
    sinTecnico: 'Sin técnico', sinTecnicoAyuda: 'Servicios que todavía no tienen técnico.', inactivo: 'Inactivo', sinEspecialidad: 'Sin especialidad',
    servicios: (n) => `${n} ${n === 1 ? 'servicio' : 'servicios'}`, vencidos: (n) => `${n} con la hora vencida`, libre: 'Sin servicios',
    libreDia: 'Sin servicios este día.', libreSemana: 'Sin servicios esta semana.', tecnico: 'Técnico', hoy: 'Hoy',
  },
  en: {
    sinTecnico: 'No technician', sinTecnicoAyuda: 'Services that do not have a technician yet.', inactivo: 'Inactive', sinEspecialidad: 'No specialty',
    servicios: (n) => `${n} ${n === 1 ? 'service' : 'services'}`, vencidos: (n) => `${n} past their time`, libre: 'No services',
    libreDia: 'No services this day.', libreSemana: 'No services this week.', tecnico: 'Technician', hoy: 'Today',
  },
};

const idiomaLocal = (idioma) => (idioma === 'es' ? 'es-CO' : 'en-US');
const diaCorto = (milis, idioma) => new Intl.DateTimeFormat(idiomaLocal(idioma), { weekday: 'short', day: 'numeric' }).format(new Date(milis));
const diaLargo = (milis, idioma) => {
  const texto = new Intl.DateTimeFormat(idiomaLocal(idioma), { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(milis));
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

/** Quién es la fila: nombre (o «Sin técnico»), sus especialidades y cuántos servicios tiene en el periodo. */
function EtiquetaFila({ fila, idioma, especialidades }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const detalle = fila.sinTecnico ? t.sinTecnicoAyuda : (nombresDeEspecialidad(fila.tecnico, especialidades) || t.sinEspecialidad);
  return (
    <div className="min-w-0">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 fx-texto text-sm font-bold text-slate-900">
        {fila.sinTecnico && <UserX className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />}
        {fila.sinTecnico ? t.sinTecnico : fila.nombre}
        {fila.inactivo && <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500">{t.inactivo}</span>}
      </p>
      <p className="fx-texto text-xs font-medium text-slate-500">{detalle}</p>
      <p className="mt-1 text-[11px] font-bold text-slate-500">
        {fila.visitas.length === 0 ? t.libre : t.servicios(fila.visitas.length)}
        {fila.vencidas > 0 && <span className="text-rose-700"> · {t.vencidos(fila.vencidas)}</span>}
      </p>
    </div>
  );
}

/** Un día: una tarjeta por técnico, con sus visitas en orden de hora. */
export function VistaDia({ filas, idioma, especialidades, alAbrir }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  return (
    <ul className="max-w-5xl space-y-3">
      {filas.map((fila) => (
        <li key={fila.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:flex md:gap-6">
          <div className="md:w-56 md:shrink-0"><EtiquetaFila fila={fila} idioma={idioma} especialidades={especialidades} /></div>
          <div className="mt-3 min-w-0 flex-1 md:mt-0">
            {fila.visitas.length === 0 ? (
              <p className="text-sm font-medium text-slate-400">{t.libreDia}</p>
            ) : (
              <ul className="space-y-2">
                {fila.visitas.map((visita) => <li key={visita.id}><TarjetaVisita visita={visita} idioma={idioma} alAbrir={alAbrir} /></li>)}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Una semana: tabla de técnicos por días en pantallas anchas; tarjetas por técnico en las pequeñas. */
export function VistaSemana({ filas, rango, hoy, idioma, especialidades, alAbrir }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  return (
    <>
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:block">
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr className="bg-slate-50">
              <th scope="col" className="w-52 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.tecnico}</th>
              {rango.dias.map((dia) => {
                const esHoy = dia.desde === hoy;
                return (
                  <th key={dia.desde} scope="col" className={`border-l border-slate-100 px-2 py-2.5 text-[11px] font-bold uppercase tracking-wider ${esHoy ? 'bg-cyan-50 text-cyan-700' : 'text-slate-500'}`} aria-current={esHoy ? 'date' : undefined}>
                    {diaCorto(dia.desde, idioma)}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {filas.map((fila) => (
              <tr key={fila.id} className="border-t border-slate-100 align-top">
                <th scope="row" className="px-4 py-3 font-normal"><EtiquetaFila fila={fila} idioma={idioma} especialidades={especialidades} /></th>
                {fila.dias.map((visitas, indice) => (
                  <td key={rango.dias[indice].desde} className={`border-l border-slate-100 p-1.5 ${rango.dias[indice].desde === hoy ? 'bg-cyan-50/40' : ''}`}>
                    {visitas.length > 0 && (
                      <ul className="space-y-1.5">
                        {visitas.map((visita) => <li key={visita.id}><TarjetaVisita visita={visita} idioma={idioma} compacta alAbrir={alAbrir} /></li>)}
                      </ul>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="max-w-5xl space-y-3 lg:hidden">
        {filas.map((fila) => (
          <li key={fila.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <EtiquetaFila fila={fila} idioma={idioma} especialidades={especialidades} />
            <div className="mt-3 space-y-3">
              {fila.visitas.length === 0 ? (
                <p className="text-sm font-medium text-slate-400">{t.libreSemana}</p>
              ) : fila.dias.map((visitas, indice) => (visitas.length === 0 ? null : (
                <section key={rango.dias[indice].desde}>
                  <h3 className={`mb-1.5 text-xs font-bold ${rango.dias[indice].desde === hoy ? 'text-cyan-700' : 'text-slate-500'}`}>
                    {diaLargo(rango.dias[indice].desde, idioma)}{rango.dias[indice].desde === hoy ? ` · ${t.hoy}` : ''}
                  </h3>
                  <ul className="space-y-2">
                    {visitas.map((visita) => <li key={visita.id}><TarjetaVisita visita={visita} idioma={idioma} alAbrir={alAbrir} /></li>)}
                  </ul>
                </section>
              )))}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
