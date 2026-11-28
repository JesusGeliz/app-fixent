import { defineSecret } from 'firebase-functions/params';
import { ErrorCorreo } from './errores.js';

export const RESEND_API_KEY = defineSecret('RESEND_API_KEY');

const URL_API = 'https://api.resend.com/emails';
const MS_LIMITE = 15000;
const REINTENTOS = 2;
const ESPERA_BASE_MS = 600;

const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

const clasificarEstado = (estado) => estado === 429 || estado >= 500;

/**
 * Adaptador de Resend sobre su API REST (sin SDK adicional: menos superficie
 * de dependencias). Reintenta con espera creciente solo ante 429/5xx o fallo
 * de red; un 4xx es un rechazo definitivo y no se repite.
 */
export const crearProveedorResend = ({ clave = RESEND_API_KEY.value(), url = URL_API } = {}) => ({
  nombre: 'resend',

  async enviar({ para, asunto, html, texto, remitente, responderA, claveIdempotencia }) {
    if (!clave) {
      throw new ErrorCorreo('RESEND_API_KEY no está configurada.', { codigo: 'sin-credencial' });
    }

    const cuerpo = {
      from: remitente,
      to: [para],
      subject: asunto,
      html,
      text: texto,
      ...(responderA ? { reply_to: responderA } : {}),
    };

    let ultimoError = null;

    for (let intento = 0; intento <= REINTENTOS; intento += 1) {
      const control = new AbortController();
      const temporizador = setTimeout(() => control.abort(), MS_LIMITE);

      try {
        const respuesta = await fetch(url, {
          method: 'POST',
          signal: control.signal,
          headers: {
            Authorization: `Bearer ${clave}`,
            'Content-Type': 'application/json',
            // La misma clave evita duplicados si un reintento llega tras un
            // envío que sí se completó.
            ...(claveIdempotencia ? { 'Idempotency-Key': claveIdempotencia } : {}),
          },
          body: JSON.stringify(cuerpo),
        });

        const datos = await respuesta.json().catch(() => ({}));

        if (respuesta.ok) {
          return { proveedor: 'resend', idMensaje: datos.id ?? null };
        }

        ultimoError = new ErrorCorreo(datos.message || `Resend respondió ${respuesta.status}`, {
          codigo: datos.name || 'rechazo-proveedor',
          estado: respuesta.status,
          reintentable: clasificarEstado(respuesta.status),
        });
      } catch (error) {
        ultimoError = new ErrorCorreo(
          error.name === 'AbortError' ? 'Tiempo de espera agotado con Resend.' : `Fallo de red con Resend: ${error.message}`,
          { codigo: 'red', reintentable: true },
        );
      } finally {
        clearTimeout(temporizador);
      }

      if (!ultimoError.reintentable || intento === REINTENTOS) break;
      await esperar(ESPERA_BASE_MS * 2 ** intento);
    }

    throw ultimoError;
  },
});
