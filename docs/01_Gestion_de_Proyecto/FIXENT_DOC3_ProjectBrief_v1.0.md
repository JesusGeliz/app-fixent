# Project Brief (Resumen Ejecutivo del Proyecto) - Fixent

**Proyecto:** Plataforma Integral de Gestión Operativa "Fixent" (Fase 1: MMP)[cite: 3].
**Autor:** Jesus Ariel Geliz Nuñez (director de Proyecto / Product Owner)[cite: 3].
**Fecha de Aprobación:** 22 de Marzo de 2026[cite: 3].

## 1. Resumen Ejecutivo y Antecedentes
La cooperativa requiere modernizar y asegurar sus procesos de mantenimiento de infraestructura[cite: 3]. Actualmente, la captura de daños, la asignación de técnicos y la medición de tiempos de respuesta carecen de un sistema centralizado e inmutable[cite: 3]. Fixent nace como la solución de software para automatizar la gestión operativa, eliminando la ambigüedad, previniendo la duplicidad de reportes y garantizando el cumplimiento de las normativas de Seguridad y Salud en el Trabajo (SST), incluso en zonas sin cobertura de internet[cite: 3].

## 2. Objetivos y Metas del Proyecto
* **Automatización:** Reducir el tiempo de asignación de tareas a cero mediante un motor algorítmico basado en la especialidad del técnico[cite: 3].
* **Trazabilidad (SLA):** Medir con precisión de servidor el Tiempo Medio de Reparación (MTTR) desde la creación hasta el cierre evidenciado[cite: 3].
* **Disponibilidad Continua:** Lograr un 100% de retención de reportes en zonas ciegas mediante una arquitectura Offline-First[cite: 3].
* **Satisfacción:** Implementar un ciclo de retroalimentación constante (Feedback Loop) con encuestas CSAT post-servicio[cite: 3].

## 3. Alcance del Proyecto (Scope) - MVP
El Producto Mínimo Viable (Fase 1) se limitará estrictamente a los siguientes módulos funcionales detallados en el Product Backlog[cite: 3]:

| Componente | Descripción |
| :--- | :--- |
| **Módulo 0** | Autenticación de usuarios por roles[cite: 3]. |
| **Módulo 1** | Captura de datos vía escaneo de QRs públicos y formularios manuales jerarquizados[cite: 3]. |
| **Módulo 2** | Bandejas de gestión, motor de auto-asignación y exportación de analíticas (CSV/Excel)[cite: 3]. |
| **Módulo 3** | Ejecución operativa técnica (inicio, pausas justificadas y cierres con evidencia fotográfica obligatoria)[cite: 3]. |
| **Módulo 4** | Sistema de prevención de duplicados, alertas y encuestas de calidad (CSAT)[cite: 3]. |
| **Fuera del Alcance (Fase 1)** | Módulos de facturación, inteligencia artificial predictiva y gestión de inventarios de repuestos (se evaluarán para la Fase 2)[cite: 3]. |

## 4. Audiencia y Usuarios Finales
| Perfil | Rol y Necesidad |
| :--- | :--- |
| **Actor de Campo (No Autenticado)** | Usuarios externos que reportan incidencias escaneando QRs públicos[cite: 3]. Necesitan inmediatez y cero fricción (sin login)[cite: 3]. |
| **Empleado Base** | Personal interno que reporta daños detallando la ubicación exacta[cite: 3]. |
| **Técnico Especialista** | Ejecutores operativos[cite: 3]. Su necesidad principal es un flujo de trabajo ágil, capacidad de pausar tareas y operación funcional sin conexión a internet[cite: 3]. |
| **Administrador / Socio** | Directivos que requieren visibilidad total, control de reasignaciones y datos exportables para rendición de cuentas[cite: 3]. |

## 5. Requerimientos Técnicos y Diseño
* **Arquitectura Offline-First:** Es mandatorio que la aplicación permita la lectura y escritura de datos en una caché local cuando no haya red, sincronizando automáticamente al recuperar conexión (uso de UUIDs)[cite: 3].
* **Escaneo en Dispositivo:** Integración de librerías para lectura de códigos QR usando la cámara nativa del celular[cite: 3].
* **Frontend:** Interfaz web progresiva (PWA) construida en JavaScript (React.js)[cite: 3].
* **Backend / Base de Datos:** Plataforma Serverless (Firebase de Google) para resolver nativamente la sincronización Offline-First y la Autenticación[cite: 3].
* **Diseño Visual:** Interfaz sobria, corporativa y adaptativa (Mobile-First), priorizando botones grandes y lectura de alto contraste para los técnicos en campo[cite: 3]. (Nota: Durante la construcción de los Hitos 1 al 5 se utilizará un diseño funcional "en obra gris"[cite: 3]. El diseño corporativo de alta fidelidad se ejecutará exclusivamente durante el Hito 6)[cite: 3].

## 6. Cronograma y Hitos (Metodología Ágil)
El desarrollo se ejecutará en Sprints semanales con los siguientes hitos de entrega[cite: 3]:

| Etapa | Entregables del Hito |
| :--- | :--- |
| **Hito 1** | Configuración de entorno, Base de Datos y Autenticación (HU-00, HU-05)[cite: 3]. |
| **Hito 2** | Captura Pública y Módulo Offline (HU-01, HU-02, HU-13, HU-15)[cite: 3]. |
| **Hito 3** | Motor de Asignación y Bandejas de Gestión (HU-03, HU-04, HU-07)[cite: 3]. |
| **Hito 4** | Ejecución Técnica, Seguridad SST y Telefonía (HU-08, HU-09, HU-10, HU-14)[cite: 3]. |
| **Hito 5** | Calidad, Dashboard y Lanzamiento QA (HU-06, HU-11, HU-12, HU-16)[cite: 3]. |
| **Hito 6** | Sprint de Refactorización Visual (UI/UX) - Integración de framework de diseño, paleta corporativa y pulido estético (Agendado post-lanzamiento funcional)[cite: 3]. |

## 7. Presupuesto y Partes Interesadas
* **Desarrollo:** Inversión de tiempo y recursos internos liderada por el equipo fundador[cite: 3].
* **Product Owner / Arquitecto de Software:** Jesus Ariel Geliz Nuñez[cite: 3].
* **Infraestructura Técnica:** Nivel gratuito/inicial de servicios en la nube (BaaS) durante la fase de validación MMP[cite: 3].