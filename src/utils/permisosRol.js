// Vistas por rol (principio transversal del Plan): cada rol ve solo las secciones que necesita.
// La interfaz oculta lo que no corresponde; las reglas de Firestore lo impiden en el servidor.

const GERENCIAL = ['inicio', 'atencion', 'actividad', 'estadisticas', 'exportacion', 'tickets', 'agenda', 'nuevo', 'equipo', 'qrs', 'configuracion', 'notificaciones'];

// Dos niveles de administración. «Administrador principal» se guarda como rol 'socio' (código
// histórico: las cuentas existentes no necesitan migración); «Administrador» es 'administrador'.
// Solo el principal configura la empresa y nombra o retira administradores (las reglas de
// Firestore lo exigen en el servidor; la interfaz solo evita ofrecer lo que sería rechazado).
export const ROL_PRINCIPAL = 'socio';
export const ROL_ADMINISTRADOR = 'administrador';

export const SECCIONES_POR_ROL = {
  socio: GERENCIAL,
  administrador: GERENCIAL,
  tecnico: ['mistareas', 'nuevo', 'configuracion', 'notificaciones'],
  empleado: ['nuevo', 'configuracion', 'notificaciones'],
};

export const esRolGerencial = (rol) => rol === ROL_PRINCIPAL || rol === ROL_ADMINISTRADOR;

export const esPrincipal = (rol) => rol === ROL_PRINCIPAL;

/** La jornada (turno activo, pausa, finalizar) es del personal que ejecuta trabajo en campo. */
export const tieneJornada = (rol) => rol === 'tecnico';

/** Secciones que existen solo mientras la empresa tiene activo «Servicios en campo» (RD-099). */
export const SECCIONES_DE_SERVICIOS_EN_CAMPO = ['agenda'];

/**
 * Sin rol resuelto (perfil cargando o dato legado) no se muestra nada de gestión. `serviciosEnCampo` es el interruptor de la
 * empresa: con él apagado (o sin saberse todavía) la Agenda no se ofrece; las reglas de Firestore no cambian, porque la Agenda
 * solo lee tickets que la administración ya puede leer.
 */
export const seccionesPermitidas = (rol, { serviciosEnCampo = false } = {}) => (SECCIONES_POR_ROL[rol] ?? SECCIONES_POR_ROL.empleado)
  .filter((seccion) => serviciosEnCampo === true || !SECCIONES_DE_SERVICIOS_EN_CAMPO.includes(seccion));

export const seccionInicial = (rol) => seccionesPermitidas(rol)[0];
