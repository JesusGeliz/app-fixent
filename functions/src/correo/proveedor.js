import { RESEND_API_KEY, crearProveedorResend } from './resend.js';
import { ErrorCorreo } from './errores.js';

/**
 * Contrato de proveedor de correo transaccional (RN-002).
 *
 *   enviar({ para, asunto, html, texto, remitente, responderA })
 *     -> Promise<{ proveedor: string, idMensaje: string | null }>
 *
 * Un fallo se reporta lanzando `ErrorCorreo` (ver errores.js). Ningún otro módulo conoce a
 * Resend: para migrar a Amazon SES o Postmark basta registrar aquí un nuevo
 * adaptador con la misma firma y apuntar `MAIL_PROVIDER` a él.
 */
const ADAPTADORES = {
  resend: { crear: crearProveedorResend, secretos: [RESEND_API_KEY] },
};

export const secretosDeCorreo = Object.values(ADAPTADORES).flatMap((a) => a.secretos);

export const obtenerProveedorCorreo = (nombre = process.env.MAIL_PROVIDER || 'resend') => {
  const adaptador = ADAPTADORES[nombre];
  if (!adaptador) {
    throw new ErrorCorreo(`Proveedor de correo no soportado: ${nombre}`, { codigo: 'proveedor-invalido' });
  }
  return adaptador.crear();
};
