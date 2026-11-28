# Fixent

Plataforma operativa de Nexus Dynamics para la gestión de mantenimiento y de servicio en campo: reportes por código QR, asignación por especialidad, SLA, cierre con evidencia y estadísticas. Fase 1: Producto Mínimo Comercializable (MMP). Es multiempresa: cada documento operativo lleva el `idCuenta` de su empresa y las reglas de Firestore lo exigen.

## Stack

- React 19 + Vite + Tailwind CSS 4, en español e inglés
- Firebase Authentication y Firestore (caché persistente, Offline-First), plan Spark: sin Cloud Functions ni Storage hasta pasar a Blaze
- PWA (`vite-plugin-pwa`)
- Alojamiento en Vercel (`vercel.json`: rutas de la aplicación, cabeceras de seguridad y política de contenido en modo solo reporte)

## Arranque local

```bash
npm install
npm run dev
```

Las variables de Firebase van en un archivo `.env.*` que no se versiona: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID` y `VITE_FIREBASE_APP_ID`. Opcionales: `VITE_INVITACION_SERVIDOR=true` (alta de personal con la Cloud Function, solo con Blaze) y `VITE_EVIDENCIA_CONTROLADOR` (dónde se guarda la foto de cierre; por defecto Firestore, que funciona en Spark).

## Comandos

| Comando | Qué hace |
| :--- | :--- |
| `npm run dev` | Servidor local. |
| `npm run build` | Compila a `dist/`. |
| `npm run lint` | ESLint. |
| `npm run test:unidad` | Pruebas de unidad y de contrato (no usan Firebase). |
| `npm run test:reglas` | Pruebas de las reglas de Firestore con el emulador (necesita Java). |
| `npm run reglas:dev` | Publica `firestore.rules` en `fixent-dev`. |
| `npm run reglas:prod` | Publica `firestore.rules` en producción (`fixent-b6102`). |
| `npm run escenarios:dev` | Siembra escenarios de prueba en `fixent-dev` (usa credenciales de servicio guardadas fuera del proyecto). |

La integración continua (`.github/workflows/ci.yml`) corre lint, build, pruebas de unidad y pruebas de reglas en cada cambio.

## Entornos y reglas

- Desarrollo: `fixent-dev` (alias `desarrollo`). Producción: `fixent-b6102` (alias `produccion`).
- **`.firebaserc` deja producción como proyecto por defecto**, así que un `firebase deploy` sin `--project` publica en producción. Usa siempre los scripts de arriba.
- Al cambiar `firestore.rules`: `npm run test:reglas`, luego `npm run reglas:dev`, probar la aplicación contra `fixent-dev` y solo después `npm run reglas:prod`. Sin esa publicación, el aislamiento entre empresas no rige en el servidor.

## Contrato de datos (fuente única)

| Colección | Propósito |
| :--- | :--- |
| `cuentas` | Empresa. El ID es el UID del fundador; guarda la configuración y los contadores. |
| `usuarios` | Perfil de sesión, claveado por UID de Auth (empresa y rol). |
| `tecnicos` | Equipo de la empresa (técnicos, empleados y administradores), filtrado por `idCuenta`. |
| `matriz_especialidades` | Especialidades de la empresa y su SLA. |
| `Ubicaciones_QR` | Etiquetas físicas. El ID del documento es el UUID impreso. |
| `tickets` | Reportes, tickets manuales y servicios en campo. |
| `tickets_activos` | Cerrojo de una etiqueta con un ticket abierto (un solo ticket activo por etiqueta). |
| `evidencias_tickets` | Foto final del cierre (controlador de piloto en Spark). |
| `auditoria_tickets` | Bitácora inmutable de asignaciones, pausas, bloqueos, cierres y cambios de prioridad. |
| `notificaciones` | Avisos de la empresa. Una empresa nueva inicia en cero. |
| `registros_turno` | Auditoría de jornada. |

Las colecciones `registro_correos` y `limites_invitacion` las escribe solo la Cloud Function de invitación (las reglas niegan todo acceso desde el navegador).

## Identidad

- El administrador principal crea su cuenta desde **Registrar cuenta corporativa**; después da de alta técnicos, empleados y administradores desde Equipo.
- Con el plan Spark, el navegador crea la identidad y Firebase Auth envía el correo para que la persona defina su clave (ruta transitoria). Con Blaze, lo hace la Cloud Function `invitarPersonal` (`functions/`), con correo propio por Resend. La interfaz no muestra contraseñas.
- En producción, configurar el dominio de correo (SPF y DKIM) según RN-002.
