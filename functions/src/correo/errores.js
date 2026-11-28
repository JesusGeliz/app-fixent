/**
 * Fallo de envío de correo. `reintentable` distingue caídas transitorias
 * (red, 429, 5xx) de rechazos definitivos (dirección inválida, dominio no
 * verificado, credencial incorrecta).
 */
export class ErrorCorreo extends Error {
  constructor(mensaje, { codigo = 'desconocido', estado = null, reintentable = false } = {}) {
    super(mensaje);
    this.name = 'ErrorCorreo';
    this.codigo = codigo;
    this.estado = estado;
    this.reintentable = reintentable;
  }
}
