import { Bell, CheckCircle2, Mail, MailOpen, XCircle } from 'lucide-react';
import EncabezadoSeccion from './EncabezadoSeccion';

import GloboInfo from './GloboInfo';
// Centro de notificaciones: historial completo de eventos, alertas y avisos de la
// cuenta. Es presentacional: la lista y las acciones las entrega el Panel.
export default function VistaNotificaciones({
  alVolver, formatearFecha, getEstiloNotificacion, idioma, notificaciones,
  obtenerTexto, toggleLeido,
}) {
  return (
    <div className="space-y-6">
      <EncabezadoSeccion
        titulo={idioma === 'es' ? 'Centro de notificaciones' : 'Notifications center'}
        descripcion={idioma === 'es' ? 'Registro general de eventos, alertas y notificaciones del sistema.' : 'General log of system events, alerts, and notifications.'}
        accion={(
          <button onClick={alVolver} className="group relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-cyan-500/10 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-cyan-500/20 active:scale-[0.98] overflow-hidden shrink-0">
          <div className="absolute inset-0 translate-x-[-100%] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-[100%] group-active:translate-x-[100%]" />
          <span className="relative z-10 flex items-center gap-2"><XCircle className="h-4.5 w-4.5" /> {idioma === 'es' ? 'Volver al panel' : 'Back to Dashboard'}</span>
        </button>
        )}
      />

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {notificaciones.length === 0 ? (
          <div className="py-20 text-center px-4">
            <div className="h-16 w-16 rounded-full bg-slate-50 flex items-center justify-center mx-auto mb-4 border border-slate-100"><Bell className="h-8 w-8 text-slate-300" /></div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">{idioma === 'es' ? 'Bandeja vacía' : 'Empty inbox'}</h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">{idioma === 'es' ? 'No hay eventos registrados en el sistema.' : 'No events registered in the system.'}</p>
          </div>
        ) : (
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50">
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500 w-16"></th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Detalle del evento' : 'Event detail'}</th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Fecha y hora' : 'Date and time'}</th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">{idioma === 'es' ? 'Estado' : 'Status'}</th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-500 text-right">{idioma === 'es' ? 'Acción' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {notificaciones.map((notif) => {
                  const Estilo = getEstiloNotificacion(notif.tipo);
                  const Icono = Estilo.icon;
                  const textoTitulo = obtenerTexto(notif.titulo, idioma);
                  const textoMensaje = obtenerTexto(notif.mensaje, idioma);
                  const fechaAtomica = formatearFecha(notif.timestamp, idioma);

                  return (
                    <tr key={notif.id} className={`hover:bg-slate-50/80 transition-colors group ${!notif.leido ? 'bg-cyan-50/10' : ''}`}>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className={`h-10 w-10 rounded-full ${Estilo.bg} ${Estilo.color} flex items-center justify-center border border-white shadow-sm ring-1 ring-slate-100`}>
                          <Icono className="h-5 w-5" />
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className={`text-sm mb-0.5 tracking-tight ${!notif.leido ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'}`}>{textoTitulo}</p>
                        <p className="text-xs font-medium text-slate-500 fx-texto">{textoMensaje}</p>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-500">
                        {fechaAtomica}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {notif.leido ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider border border-slate-200">
                            <CheckCircle2 className="h-3 w-3" /> {idioma === 'es' ? 'Leída' : 'Read'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-100 px-2.5 py-1 text-[10px] font-bold text-cyan-700 uppercase tracking-wider border border-cyan-200">
                            <Bell className="h-3 w-3" /> {idioma === 'es' ? 'Nueva' : 'New'}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right">
                        <GloboInfo comoEtiqueta texto={notif.leido ? (idioma === 'es' ? 'Marcar como no leída' : 'Mark as unread') : (idioma === 'es' ? 'Marcar como leída' : 'Mark as read')}>{(propiedades) => (<button {...propiedades} 
                          onClick={(e) => toggleLeido(notif.id, e, notif.leido)} 
                          className={`p-2 rounded-xl transition-all active:scale-95 border ${notif.leido ? 'text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 border-transparent hover:border-cyan-100' : 'text-cyan-600 bg-cyan-50 border-cyan-100 hover:bg-cyan-100'}`}
                        >
                          {notif.leido ? <Mail className="h-4.5 w-4.5" /> : <MailOpen className="h-4.5 w-4.5" />}
                        </button>)}</GloboInfo>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
