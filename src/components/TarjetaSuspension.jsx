import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { motivoLegible, TEXTOS_SUSPENSION } from '../utils/suspension';
import { aMilisegundos, formatearFecha } from '../utils/presentacionTicket';
import { formatearDuracion } from '../utils/duracionTurno';
import { CLASE_TEXTO_TOCABLE_SOLO } from './panel/estilosBoton';

// Tarjeta sobria de una pausa o un bloqueo vigentes (RD-067), compartida por la Bandeja y la ventana del técnico. Fondo neutro,
// sin franja ni colores: quién lo dejó así («Ticket pausado por Juan Pérez»), el motivo en una frase gris, lo que escribió el
// técnico tal cual (plegado a tres líneas si es largo), desde cuándo y cuánto lleva, y, para quien administra, qué hacer.

const TEXTOS = {
  es: {
    titulo: { PAUSA: 'Ticket pausado', BLOQUEO: 'Ticket bloqueado' }, por: 'por', desde: 'Desde', lleva: 'Lleva así', verMas: 'Ver más', verMenos: 'Ver menos', justoAhora: 'Justo ahora',
  },
  en: {
    titulo: { PAUSA: 'Ticket paused', BLOQUEO: 'Ticket blocked' }, por: 'by', desde: 'Since', lleva: 'For', verMas: 'See more', verMenos: 'See less', justoAhora: 'Just now',
  },
};

// Con ~55 caracteres por línea en la tarjeta, más de esto ya pasa de tres líneas.
const LIMITE_PLEGADO = 150;

/** @param {{ suspension: { tipo: string, motivo: string, detalle: string, desde: object|null }, tecnico?: string|null, idioma: string, ahora: number, ayuda?: string|null }} props */
export default function TarjetaSuspension({ suspension, tecnico = null, idioma, ahora, ayuda = null }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const [abierto, setAbierto] = useState(false);
  const desdeMs = aMilisegundos(suspension.desde);
  const largo = suspension.detalle.length > LIMITE_PLEGADO;
  const motivo = motivoLegible(suspension.motivo, idioma);
  return (
    <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
      <p className="fx-texto text-sm font-bold text-slate-900">{t.titulo[suspension.tipo] ?? TEXTOS_SUSPENSION[idioma]?.tipos[suspension.tipo]}{tecnico ? ` ${t.por} ${tecnico}` : ''}</p>
      {motivo && <p className="fx-texto text-sm font-medium text-slate-600">{motivo}</p>}
      {suspension.detalle && (
        <div>
          <p className={`fx-texto text-xs font-medium leading-relaxed text-slate-600 ${largo && !abierto ? 'line-clamp-3' : ''}`}>{suspension.detalle}</p>
          {largo && (
            <button type="button" onClick={() => setAbierto((valor) => !valor)} aria-expanded={abierto} className={`mt-0.5 inline-flex items-center gap-1 rounded text-xs font-bold text-slate-500 ${CLASE_TEXTO_TOCABLE_SOLO}`}>
              {abierto ? <><ChevronUp className="h-3 w-3" aria-hidden="true" />{t.verMenos}</> : <><ChevronDown className="h-3 w-3" aria-hidden="true" />{t.verMas}</>}
            </button>
          )}
        </div>
      )}
      <p className="text-xs font-medium text-slate-500">
        {t.desde} {formatearFecha(suspension.desde, idioma, t.justoAhora)}
        {desdeMs ? ` · ${t.lleva} ${formatearDuracion(Math.max(0, ahora - desdeMs), idioma)}` : ''}
      </p>
      {ayuda && <p className="pt-0.5 text-xs font-medium text-slate-600">{ayuda}</p>}
    </div>
  );
}
