// Plantillas transaccionales ES/EN. Todo valor dinámico se escapa: el nombre y
// la empresa los escribe un usuario y terminan dentro de HTML.

const escapar = (valor) =>
  String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const ROLES = {
  es: { tecnico: 'Técnico', empleado: 'Empleado', administrador: 'Administrador', socio: 'Administrador principal' },
  en: { tecnico: 'Technician', empleado: 'Employee', administrador: 'Administrator', socio: 'Principal administrator' },
};

const TEXTOS = {
  es: {
    asunto: (empresa) => `${empresa} le invita a Fixent`,
    saludo: (nombre) => `Estimado/a ${nombre}:`,
    cuerpo: (empresa, rol) =>
      `${empresa} le ha registrado en Fixent con el perfil de ${rol}. Para activar su acceso, defina su clave personal desde el siguiente enlace.`,
    boton: 'Definir mi clave de acceso',
    alterno: 'Si el botón no funciona, copie y pegue esta dirección en su navegador:',
    vigencia: 'Por seguridad, el enlace es de un solo uso y caduca en una hora. Si caduca, solicite a su administrador que le reenvíe la invitación.',
    ignorar: 'Si no esperaba este mensaje, puede ignorarlo: no se activará ninguna cuenta sin que usted defina su clave.',
    pie: 'Fixent · Gestión de mantenimiento y servicio en campo · Nexus Dynamics',
  },
  en: {
    asunto: (empresa) => `${empresa} has invited you to Fixent`,
    saludo: (nombre) => `Dear ${nombre},`,
    cuerpo: (empresa, rol) =>
      `${empresa} has registered you on Fixent as ${rol}. To activate your access, set your personal password using the link below.`,
    boton: 'Set my access password',
    alterno: 'If the button does not work, copy and paste this address into your browser:',
    vigencia: 'For security, the link is single-use and expires in one hour. If it expires, ask your administrator to resend the invitation.',
    ignorar: 'If you were not expecting this message you can ignore it: no account is activated until you set a password.',
    pie: 'Fixent · Maintenance and field service management · Nexus Dynamics',
  },
};

export const normalizarIdioma = (idioma) => (idioma === 'en' ? 'en' : 'es');

/**
 * Invitación de incorporación de personal. Devuelve { asunto, html, texto }.
 */
export const plantillaInvitacion = ({ idioma, nombre, empresa, rol, enlace }) => {
  const lang = normalizarIdioma(idioma);
  const t = TEXTOS[lang];
  const nombreRol = ROLES[lang][rol] || rol;

  const e = escapar(empresa);
  const r = escapar(nombreRol);
  const url = escapar(enlace);

  const html = `<!doctype html>
<html lang="${lang}">
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="560" cellspacing="0" cellpadding="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:12px;border:1px solid #e2e8f0;">
        <tr><td style="padding:28px 32px 8px;font-size:20px;font-weight:700;color:#0f172a;">Fixent</td></tr>
        <tr><td style="padding:8px 32px 0;font-size:15px;line-height:1.6;">
          <p style="margin:0 0 12px;">${escapar(t.saludo(nombre))}</p>
          <p style="margin:0 0 20px;">${t.cuerpo(e, r)}</p>
        </td></tr>
        <tr><td align="center" style="padding:4px 32px 20px;">
          <a href="${url}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 28px;border-radius:8px;">${t.boton}</a>
        </td></tr>
        <tr><td style="padding:0 32px 8px;font-size:13px;line-height:1.5;color:#475569;">
          <p style="margin:0 0 6px;">${t.alterno}</p>
          <p style="margin:0 0 16px;word-break:break-all;"><a href="${url}" style="color:#4f46e5;">${url}</a></p>
          <p style="margin:0 0 8px;">${t.vigencia}</p>
          <p style="margin:0 0 20px;">${t.ignorar}</p>
        </td></tr>
        <tr><td style="padding:16px 32px 24px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;">${t.pie}</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const texto = [
    t.saludo(nombre),
    '',
    t.cuerpo(empresa, nombreRol),
    '',
    `${t.boton}: ${enlace}`,
    '',
    t.vigencia,
    t.ignorar,
    '',
    t.pie,
  ].join('\n');

  return { asunto: t.asunto(empresa), html, texto };
};

export { escapar };
