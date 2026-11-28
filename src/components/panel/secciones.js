import { Users, Inbox, QrCode, Bell, Settings, LayoutDashboard, PieChart, FileDown, PlusCircle, ClipboardList, AlertTriangle, History, CalendarDays } from 'lucide-react';

// === MAPA DE SECCIONES (navegación de primer nivel) ===
// Cada entrada del sidebar y la miga de pan se derivan de aquí, de modo que añadir
// un módulo nuevo (HU-01, HU-03...) sea una sola entrada en este mapa.
export const SECCIONES = {
  inicio: { es: 'Inicio', en: 'Home', icono: LayoutDashboard },
  // «Requieren atención» se abre desde Inicio (no tiene entrada en el menú lateral); Actividad sí la tiene (RD-067).
  atencion: { es: 'Requieren atención', en: 'Needs attention', icono: AlertTriangle },
  actividad: { es: 'Actividad', en: 'Activity', icono: History },
  estadisticas: { es: 'Estadísticas', en: 'Analytics', icono: PieChart },
  exportacion: { es: 'Exportación administrativa', en: 'Administrative export', icono: FileDown },
  equipo: { es: 'Equipo y especialidades', en: 'Team and specialties', icono: Users },
  nuevo: { es: 'Nuevo ticket', en: 'New ticket', icono: PlusCircle },
  mistareas: { es: 'Mis tareas', en: 'My tasks', icono: ClipboardList },
  tickets: { es: 'Bandejas de tickets', en: 'Ticket inboxes', icono: Inbox },
  agenda: { es: 'Agenda', en: 'Agenda', icono: CalendarDays },
  qrs: { es: 'Configuración y QR', en: 'Settings and QR codes', icono: QrCode },
  configuracion: { es: 'Configuración', en: 'Settings', icono: Settings },
  notificaciones: { es: 'Centro de notificaciones', en: 'Notifications center', icono: Bell },
};
