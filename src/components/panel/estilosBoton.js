// Estilos de botón únicos de Fixent (los mismos de Configuración y de los botones «Añadir»).

/** Botón secundario de Fixent (mismo que Configuración). */
export const CLASE_BOTON_SECUNDARIO = 'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50';
/** Botón primario de Fixent (mismo que Configuración y los botones «Añadir»). */
export const CLASE_BOTON_PRIMARIO = 'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-400 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-cyan-500/10 transition-all hover:-translate-y-0.5 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 disabled:grayscale disabled:shadow-none';

/**
 * Texto tocable (el título de una fila, el nombre de un técnico, un código de ticket, el nombre de la empresa): se pone cian al
 * pasar el cursor o al enfocarlo con el teclado, sin subrayado (RD-067). `group-hover` lo hace reaccionar también cuando el
 * cursor está en cualquier parte de la fila o tarjeta tocable que lo contiene (la que lleva la clase `group`). La transición
 * se apaga sola con «Animaciones» apagado o con «reducir movimiento» (regla global de index.css).
 */
export const CLASE_TEXTO_TOCABLE = 'transition-colors hover:text-cyan-700 focus-visible:text-cyan-700 group-hover:text-cyan-700';
/** Como CLASE_TEXTO_TOCABLE, pero solo reacciona al cursor o al foco del propio texto (no a toda la fila que lo contiene). */
export const CLASE_TEXTO_TOCABLE_SOLO = 'transition-colors hover:text-cyan-700 focus-visible:text-cyan-700';
