// Punto de entrada de las Cloud Functions de Fixent.
// Cada función se declara en su propio módulo para que el despliegue siga
// siendo legible conforme crezcan las fases (claims, evidencia, alertas).
export { invitarPersonal } from './src/invitarPersonal.js';
