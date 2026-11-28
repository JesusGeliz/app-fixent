import { Truck } from 'lucide-react';
import { IconoInfo } from './panel/GloboInfo';

// Cabecera única del detalle de un ticket (RD-067), compartida por la Bandeja del administrador y la ventana del técnico.
// Es una ficha técnica: un título grande con el código y el nombre del activo, y cuatro datos con su etiqueta pequeña en
// gris y el valor debajo: Estado, Impacto, Especialidad y Asignado. Sin puntos de color ni píldoras. Una pausa o un bloqueo
// se leen como el estado («Pausada»); sus detalles van en la tarjeta de suspensión (`TarjetaSuspension`). Cuando la persona puede
// cambiar un dato (el impacto, la especialidad o el técnico de un ticket abierto) el valor se sustituye por su control,
// que llega ya hecho desde la pantalla; la etiqueta pasa a ser la de ese control.
// Un servicio en campo (RD-083) añade la marca `tipoTexto` bajo el título y, después de los cuatro datos, los `extras`
// (Dirección y Programado): cada uno es `{ etiqueta, valor, ancho? }` y `ancho` lo extiende a las dos columnas.

const TEXTOS = {
  es: {
    estado: 'Estado', impacto: 'Impacto', especialidad: 'Especialidad', asignado: 'Asignado',
    sinAsignar: 'Sin asignar', sinEspecialidad: 'Sin especialidad',
    impactoInfo: 'Qué es el impacto', impactoAyuda: 'Qué tan grave es la falla para la operación. Lo define la administración y el técnico lo ve al instante.',
  },
  en: {
    estado: 'Status', impacto: 'Impact', especialidad: 'Specialty', asignado: 'Assigned',
    sinAsignar: 'Unassigned', sinEspecialidad: 'No specialty',
    impactoInfo: 'What impact means', impactoAyuda: 'How serious the failure is for the operation. The administration sets it and the technician sees it right away.',
  },
};

function Campo({ etiqueta, htmlFor = null, info = null, className = '', children }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <dt className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
        {htmlFor ? <label htmlFor={htmlFor}>{etiqueta}</label> : <span>{etiqueta}</span>}
        {info && <IconoInfo texto={info.texto} etiqueta={info.etiqueta} />}
      </dt>
      <dd className="min-w-0 text-sm font-bold text-slate-900 fx-texto">{children}</dd>
    </div>
  );
}

/**
 * @param {{ idioma: string, codigo: string, titulo: string, estadoTexto: string,
 *   impactoTexto: string, especialidad?: string|null, asignado?: string|null,
 *   controlImpacto?: import('react').ReactNode, idImpacto?: string,
 *   controlEspecialidad?: import('react').ReactNode, idEspecialidad?: string,
 *   controlAsignado?: import('react').ReactNode, idAsignado?: string,
 *   tipoTexto?: string|null, extras?: { etiqueta: string, valor: import('react').ReactNode, ancho?: boolean }[] }} props
 */
export default function CabeceraTicket({
  idioma, codigo, titulo, estadoTexto, impactoTexto, especialidad = null, asignado = null,
  controlImpacto = null, idImpacto, controlEspecialidad = null, idEspecialidad, controlAsignado = null, idAsignado,
  tipoTexto = null, extras = [],
}) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  return (
    <div className="space-y-4">
      <h3 className="text-xl font-bold tracking-tight text-slate-900 fx-texto">
        <span className="text-slate-500">{codigo}</span><span className="text-slate-300" aria-hidden="true"> · </span>{titulo}
      </h3>
      {tipoTexto && (
        <p className="-mt-2 inline-flex items-center gap-1 rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-0.5 text-xs font-bold text-cyan-700">
          <Truck className="h-3 w-3" aria-hidden="true" /> {tipoTexto}
        </p>
      )}
      <dl className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
        <Campo etiqueta={t.estado}>{estadoTexto}</Campo>
        <Campo etiqueta={t.impacto} htmlFor={controlImpacto ? idImpacto : null} info={{ texto: t.impactoAyuda, etiqueta: t.impactoInfo }}>
          {controlImpacto ?? impactoTexto}
        </Campo>
        <Campo etiqueta={t.especialidad} htmlFor={controlEspecialidad ? idEspecialidad : null}>
          {controlEspecialidad ?? (especialidad || <span className="font-medium text-slate-500">{t.sinEspecialidad}</span>)}
        </Campo>
        <Campo etiqueta={t.asignado} htmlFor={controlAsignado ? idAsignado : null}>
          {controlAsignado ?? (asignado || <span className="font-medium text-slate-500">{t.sinAsignar}</span>)}
        </Campo>
        {extras.map((extra) => (
          <Campo key={extra.etiqueta} etiqueta={extra.etiqueta} className={extra.ancho ? 'sm:col-span-2' : ''}>{extra.valor}</Campo>
        ))}
      </dl>
    </div>
  );
}
