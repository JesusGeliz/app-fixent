import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { History } from 'lucide-react';
import { db, COLECCIONES } from '../firebase';
import { aMilis } from '../utils/metricasTickets';
import { fechaHoraLocal } from '../utils/csv';
import { TEXTOS_SUSPENSION } from '../utils/suspension';

const MAXIMO_VISIBLE = 6;

const TEXTOS = {
  es: {
    titulo: 'Historial del ticket',
    vacio: 'Sin cambios registrados.',
    error: 'No se pudo cargar el historial. Revisa tu conexión e inténtalo de nuevo.',
    tipos: { ASIGNACION: 'Asignado', REASIGNACION: 'Reasignado', CANCELACION: 'Cancelado', PAUSA: 'Pausada', BLOQUEO: 'Bloqueada', REANUDACION: 'Reanudada', IMPACTO: 'Impacto' },
    impactos: { Bajo: 'Bajo', Medio: 'Medio', Alto: 'Alto', 'Crítico': 'Crítico' },
    auto: 'Automático', por: 'Por', sinTecnico: 'sin técnico', masAntiguos: (n) => `+ ${n} más antiguos`,
  },
  en: {
    titulo: 'Ticket history',
    vacio: 'No changes recorded.',
    error: 'The history could not be loaded. Check your connection and try again.',
    tipos: { ASIGNACION: 'Assigned', REASIGNACION: 'Reassigned', CANCELACION: 'Cancelled', PAUSA: 'Paused', BLOQUEO: 'Blocked', REANUDACION: 'Resumed', IMPACTO: 'Impact' },
    impactos: { Bajo: 'Low', Medio: 'Medium', Alto: 'High', 'Crítico': 'Critical' },
    auto: 'Automatic', por: 'By', sinTecnico: 'no technician', masAntiguos: (n) => `+ ${n} older`,
  },
};

// Bitácora inmutable del ticket (solo administradores). Lectura en tiempo real y sin índices
// compuestos: se filtra por empresa y ticket y se ordena en el cliente.
export default function HistorialAuditoria({ idioma, idCuenta, idTicket }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const [estado, setEstado] = useState({ clave: '', eventos: [], error: false });
  const clave = `${idCuenta}/${idTicket}`;

  useEffect(() => {
    if (!idCuenta || !idTicket) return undefined;
    const consulta = query(
      collection(db, COLECCIONES.AUDITORIA_TICKETS),
      where('idCuenta', '==', idCuenta),
      where('ID_Ticket', '==', idTicket),
    );
    return onSnapshot(
      consulta,
      (snap) => {
        const eventos = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (aMilis(b.Creado_En) || Infinity) - (aMilis(a.Creado_En) || Infinity));
        setEstado({ clave, eventos, error: false });
      },
      (error) => {
        console.error('[Fixent][Auditoría] No se pudo leer el historial:', error);
        setEstado({ clave, eventos: [], error: true });
      },
    );
  }, [idCuenta, idTicket, clave]);

  // Datos de otro ticket (cambio de selección) no se muestran mientras llega el nuevo snapshot.
  const vigente = estado.clave === clave;
  const eventos = vigente ? estado.eventos : [];
  const visibles = eventos.slice(0, MAXIMO_VISIBLE);

  const ts = TEXTOS_SUSPENSION[idioma] ?? TEXTOS_SUSPENSION.es;
  const resumen = (e) => {
    if (e.Tipo === 'CANCELACION') return null;
    // Cambio de impacto (prioridad) por la administración: «Medio → Crítico».
    if (e.Tipo === 'IMPACTO') return `${t.impactos[e.Impacto_Anterior] ?? e.Impacto_Anterior} → ${t.impactos[e.Impacto_Nuevo] ?? e.Impacto_Nuevo}`;
    // Pausa, bloqueo y reanudación del técnico: el resumen es el motivo elegido.
    if (e.Motivo_Codigo) return ts.motivos[e.Motivo_Codigo] ?? e.Motivo_Codigo;
    const antes = e.Tecnico_Anterior_Nombre ?? t.sinTecnico;
    const despues = e.Tecnico_Nuevo_Nombre ?? t.sinTecnico;
    return e.Tipo === 'REASIGNACION' ? `${antes} → ${despues}` : despues;
  };

  return (
    <div>
      <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-700"><History className="h-3.5 w-3.5" aria-hidden="true" /> {t.titulo}</h4>
      {estado.error && vigente ? (
        <p role="alert" className="text-xs font-semibold text-rose-700">{t.error}</p>
      ) : visibles.length === 0 ? (
        <p className="text-xs font-medium text-slate-500">{t.vacio}</p>
      ) : (
        <ol className="space-y-2">
          {visibles.map((e) => (
            <li key={e.id} className="rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2">
              <p className="flex items-baseline justify-between gap-2 text-xs font-bold text-slate-800">
                <span className="min-w-0 break-words">{t.tipos[e.Tipo] ?? e.Tipo}{resumen(e) ? ` · ${resumen(e)}` : ''}</span>
                <span className="shrink-0 font-semibold text-slate-500">{fechaHoraLocal(aMilis(e.Creado_En))}</span>
              </p>
              {(e.Motivo || e.Detalle) && <p className="mt-0.5 break-words text-xs font-medium text-slate-600">{e.Motivo || e.Detalle}</p>}
              <p className="mt-0.5 text-[11px] font-semibold text-slate-400">{e.Origen === 'AUTO' ? t.auto : `${t.por} ${e.Actor_Nombre || '—'}`}</p>
            </li>
          ))}
          {eventos.length > MAXIMO_VISIBLE && <li className="text-xs font-semibold text-slate-400">{t.masAntiguos(eventos.length - MAXIMO_VISIBLE)}</li>}
        </ol>
      )}
    </div>
  );
}
