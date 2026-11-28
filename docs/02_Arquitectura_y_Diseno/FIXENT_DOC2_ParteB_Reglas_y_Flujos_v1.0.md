# Documento de Arquitectura Lógica: Reglas de Negocio y Flujo BPMN - Fixent

**Proyecto:** Plataforma Integral de Gestión Operativa "Fixent" (Fase 1: MMP)[cite: 4]
**Fecha de Aprobación:** 22 de marzo de 2026[cite: 4]
**Aprobado por:** Jesus Ariel Geliz Nuñez (director de Proyecto / Desarrollador Principal)[cite: 4]

## Control de Versiones
| Versión | Fecha | Autor | Rol | Descripción de cambios |
| :--- | :--- | :--- | :--- | :--- |
| **1.0** | 22 de marzo de 2026[cite: 4] | Jesus Ariel Geliz Nuñez[cite: 4] | Director de Proyecto / Arquitecto[cite: 4] | Creación del documento base para la Fase 1 (MMP)[cite: 4]. |

## 1. Información General del Proceso
* **Nombre del Macro-Proceso:** Ciclo de Vida del Mantenimiento Cooperativo (End-to-End)[cite: 4].
* **Objetivo:** Automatizar la captura, asignación algorítmica y cierre evidenciado de reportes de infraestructura, garantizando la trazabilidad de tiempos (SLA) y el cumplimiento normativo (SST)[cite: 4].
* **Alcance Lógico:** Desde el escaneo del código QR por un actor de campo hasta la generación de la encuesta de satisfacción (CSAT) tras el cierre de la tarea[cite: 4].

## 2. Roles y Actores del Sistema
| Actor | Nivel de Acceso y Funciones |
| :--- | :--- |
| **Actor de Campo (No Autenticado)** | Empleado o visitante que reporta una falla pública mediante QR[cite: 4]. |
| **Empleado Base (Autenticado)** | Personal de la cooperativa que reporta mediante formulario manual[cite: 4]. |
| **Técnico Especialista** | Encargado de la ejecución operativa, bloqueos y cierres con evidencia[cite: 4]. |
| **Administrador / Socio** | Encargado de la parametrización, reasignaciones y auditoría del Dashboard[cite: 4]. |
| **Sistema Fixent** | El motor de software que valida reglas, asigna y detona alertas en segundo plano[cite: 4]. |

## 3. Diagrama de Flujo de Trabajo (BPMN)
*Nota del Sistema: El diagrama visual SVG original ha sido migrado a sintaxis "Diagrams as Code" (Mermaid.js). Para consultar el flujo, refiérase al archivo contiguo `FIXENT_DOC2_Diagrama_BPMN_Flujo_v1.0.md`.*[cite: 4]

## 4. Matriz de Reglas de Negocio (Business Rules)
*Las siguientes directrices son inmutables a nivel de código[cite: 4]. Toda validación debe ocurrir en el Backend para evitar manipulaciones[cite: 4].*

| ID Regla | Módulo | Tipo de Regla | Descripción Técnica Inquebrantable |
| :--- | :--- | :--- | :--- |
| **RN-001** | Seguridad | Restricción | El sistema debe denegar el acceso a las bandejas internas a cualquier usuario sin un token de sesión (JWT/Cookie) válido[cite: 4]. |
| **RN-002** | Seguridad | Infraestructura | Los correos transaccionales (recuperación de acceso e invitación de colaboradores) se envían por Firebase Authentication. En producción el dominio de envío debe validarse (SPF/DKIM) en la consola de Firebase; la aplicación nunca muestra ni persiste contraseñas. |
| **RN-003** | Seguridad | Aislamiento | Todo documento operativo (`tecnicos`, `matriz_especialidades`, `notificaciones`, `Ubicaciones_QR`, `registros_turno`) debe incluir `idCuenta`. Las reglas de Firestore niegan lectura y escritura si el campo no coincide con el perfil de sesión. |
| **RN-004** | Identidad | Alta | El registro de cuenta corporativa crea, en una sola transacción de cliente: usuario Auth, documento `cuentas/{uid}` y perfil `usuarios/{uid}` con rol socio. El equipo operativo nace vacío. |
| **RN-005** | Identidad | Invitación | El alta de un colaborador crea (o reutiliza) la cuenta Auth en una instancia secundaria, dispara `sendPasswordResetEmail` y persiste el registro en `tecnicos` con el `idCuenta` del administrador. |
| **RN-101** | Captura | Validación | Si existe un ticket previo en estado "Abierto" o "En Progreso" para un ID_QR específico, se bloqueará la creación de un nuevo reporte[cite: 4]. |
| **RN-102** | Captura | Estructura | Todo ID generado en modo Offline debe utilizar el estándar UUID para prevenir colisiones de bases de datos al sincronizar[cite: 4]. |
| **RN-201** | Gestión | Decisión | El motor solo auto-asignará un ticket si el ID_Categoria_Falla coincide exactamente con el ID_Especialidad de un Técnico activo[cite: 4]. |
| **RN-301** | Ejecución | Restricción | El botón/petición de estado "Cerrado" estará inhabilitado si la variable Evidencia_Foto_Final es nula o está vacía[cite: 4]. |
| **RN-302** | SST | Validación | Si el Técnico inicia un ticket fuera de su especialidad, debe marcar obligatoriamente el booleano Asuncion_Riesgo_SST = True[cite: 4]. |
| **RN-401** | Calidad | Auditoría | Los campos Creado_En, Iniciado_En y Cerrado_En deben poblarse usando el Timestamp del servidor, no el del dispositivo cliente[cite: 4]. |

## 5. Matriz de Manejo de Excepciones y Fallos
*Define la acción exacta de la interfaz de usuario (UI) cuando una regla de negocio no se cumple[cite: 4].*

| ID Regla Rota | Evento Disparador (Error) | Acción del Sistema / Mensaje de UI (User Interface) |
| :--- | :--- | :--- |
| **Excepción RN-001** | Intento de acceso sin login[cite: 4]. | Redirigir a /login con mensaje: "Su sesión es inválida o ha expirado"[cite: 4]. |
| **Excepción RN-001.A** | Intento de login con ambos campos vacíos[cite: 4]. | Interrumpir flujo[cite: 4]. Mostrar error: "Por favor, ingrese su correo electrónico y contraseña."[cite: 4] |
| **Excepción RN-001.B** | Intento de login con campo de correo vacío[cite: 4]. | Interrumpir flujo[cite: 4]. Mostrar error: "Por favor, ingrese su correo electrónico corporativo."[cite: 4] |
| **Excepción RN-001.C** | Intento de login con campo de contraseña vacío[cite: 4]. | Interrumpir flujo[cite: 4]. Mostrar error: "Por favor, ingrese su contraseña."[cite: 4] |
| **Excepción RN-101** | Intento de duplicar ticket QR[cite: 4]. | Interrumpir flujo[cite: 4]. Mostrar modal: "Este daño ya fue reportado y está siendo atendido"[cite: 4]. |
| **Excepción RN-201** | Falla sin técnico especialista[cite: 4]. | Enviar a "Bandeja Abierta"[cite: 4]. Detonar alerta Push a Administradores[cite: 4]. |
| **Excepción RN-301** | Intento de cierre sin foto[cite: 4]. | Bloquear acción[cite: 4]. Mostrar error: "La fotografía de evidencia es obligatoria para auditar el cierre"[cite: 4]. |
| **Excepción RN-302** | Omisión de firma SST[cite: 4]. | Botón "Iniciar Tarea" permanece bloqueado (gris) hasta marcar el Checkbox[cite: 4]. |