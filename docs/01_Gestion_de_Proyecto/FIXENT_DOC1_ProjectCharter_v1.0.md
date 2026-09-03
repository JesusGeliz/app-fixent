# Acta de Constitución de Proyecto (Project Charter) - Fixent

**Fecha de Aprobación:** 21/03/2026[cite: 2]

## 1. Información General del Proyecto
* **Nombre del proyecto:** Plataforma Integral de Gestión Operativa "Fixent" (Fase 1: MMP)[cite: 2].
* **Patrocinador del proyecto:** Junta Directiva / Asamblea General de la Cooperativa[cite: 2].
* **Dependencias de soporte:** Dirección de Operaciones, Mantenimiento y TI[cite: 2].
* **Oficina / Dirección del patrocinador:** Gerencia General de la Cooperativa[cite: 2].

## 2. Descripción del Proyecto
### 2.1 Descripción de la Necesidad
La ausencia de un enrutamiento logístico centralizado y la dependencia de reportes informales generan tiempos de inactividad prolongados en los activos físicos, pérdida de trazabilidad, imposibilidad de medir el rendimiento técnico y una exposición constante a riesgos legales en materia de Seguridad y Salud en el Trabajo (SST)[cite: 2].

### 2.2 Propósito / Justificación
Fixent transformará el modelo de mantenimiento reactivo en un ecosistema digital auditable y proactivo[cite: 2]. Estandarizará el ciclo de vida del mantenimiento mediante validación espacial (QR), garantizando la transparencia, la responsabilidad compartida y la optimización del patrimonio colectivo de la cooperativa[cite: 2].

### 2.3 Objetivo General
Desarrollar, probar e implementar el Producto Mínimo Comercializable (MMP) de la plataforma Fixent, dotando a la cooperativa de un sistema de gestión de tickets centralizado con funcionamiento offline-first y enrutamiento automatizado en un plazo de 12 a 16 semanas[cite: 2].

### 2.4 Objetivos Específicos
1. Reducir el Tiempo Promedio de Resolución (MTTR) en un mínimo del 25% tras los primeros 90 días de despliegue[cite: 2].
2. Alcanzar un índice de Satisfacción del Cliente Interno (CSAT) superior a 4.0 sobre 5.0[cite: 2].
3. Canalizar el 100% de los reportes de mantenimiento por la plataforma oficial, eliminando el uso de canales informales[cite: 2].

## 3. Marco Teórico y Antecedentes
El proyecto se fundamenta en la necesidad de cumplimiento de la normativa vigente de Seguridad y Salud en el Trabajo (SST)[cite: 2]. Actualmente, el personal técnico asume intervenciones que no corresponden a su especialidad sin un registro formal de asunción de riesgos, lo que expone a la cooperativa a demandas laborales[cite: 2]. Además, los antecedentes operativos muestran una pérdida del 30% de la información en zonas sin conectividad (sótanos), lo que justifica técnicamente la implementación de una arquitectura Offline-First[cite: 2].

## 4. Alcance del Proyecto
*Nota Arquitectónica:* El diseño corporativo UI/UX de alta fidelidad y la implementación de marcos visuales avanzados quedan fuera del alcance del desarrollo lógico inicial (MMP)[cite: 2]. Estos se abordarán de forma exclusiva en el Sprint de Refactorización Visual, posterior a la validación de la arquitectura de datos[cite: 2].

### Entregables Incluidos (Componentes de la Solución)
| Módulo | Descripción del Entregable |
| :--- | :--- |
| **Módulo 0: Seguridad y Cimientos** | Sistema de autenticación global nominal y gestión de roles (Administrador, Socio, Técnico, Empleado Base)[cite: 2]. |
| **Módulo 1: Captura y Mapeo** | Interfaz para escaneo público de QR, reporte manual, prevención de duplicados, nomenclatura automática y modo de captura Offline-First[cite: 2]. |
| **Módulo 2: Gestión Gerencial** | Bandeja central estandarizada, motor algorítmico de auto-asignación por especialidad y exportación analítica a Excel/CSV[cite: 2]. |
| **Módulo 3: Ejecución Técnica** | Bandejas de trabajo (personal y abierta), gestión de bloqueos con justificación, cierre evidenciado con foto y descargo de responsabilidad SST[cite: 2]. |
| **Módulo 4: Funciones Transversales**| Historial de comentarios internos, telefonía cruzada, sistema de alertas por inactividad (SLA) y encuestas de calidad (CSAT)[cite: 2]. |

### Fuera de Alcance (Que NO incluye)
* Módulo de gestión de inventarios y control de stock de repuestos[cite: 2].
* Módulo financiero (facturación, nóminas o pagos a contratistas externos)[cite: 2].
* Geolocalización satelital (GPS) en tiempo real para personal en exteriores[cite: 2].

### Factores de Éxito (Supuestos)
Disponibilidad de la infraestructura en la nube; adopción proactiva de la herramienta por parte del personal técnico y operativo; financiamiento ininterrumpido de los costos mensuales de servidores[cite: 2].

### Hitos del Proyecto
| Descripción del Hito | Fecha Planificada | Responsable |
| :--- | :--- | :--- |
| Aprobación Arquitectura Lógica (BPMN/ERD) | Sprint 0[cite: 2] | Jesus Ariel Geliz Nuñez[cite: 2]. |
| Liberación Versión Alfa (Captura/Seguridad) | Por definir en Planificación[cite: 2] | Jesus Ariel Geliz Nuñez[cite: 2]. |
| Liberación Versión Beta (Asignación/Offline) | Por definir en Planificación[cite: 2] | Jesus Ariel Geliz Nuñez[cite: 2]. |
| Despliegue en Producción (Go-Live) | Por definir en Planificación[cite: 2] | Jesus Ariel Geliz Nuñez[cite: 2]. |

## 5. Principales Riesgos del Proyecto
| Impacto | Estrategia de Mitigación | Responsable de la Estrategia |
| :--- | :--- | :--- |
| **Crítico**[cite: 2] | Modal de asunción de responsabilidad (SST) obligatorio en la app[cite: 2]. | Director de Proyecto[cite: 2]. |
| **Alto**[cite: 2] | Arquitectura Offline-First con sincronización en segundo plano[cite: 2]. | Arquitecto de Software[cite: 2]. |
| **Medio**[cite: 2] | Temporizadores SLA de escalamiento automático[cite: 2]. | Administrador del Sistema[cite: 2]. |

## 6. Presupuesto y Costos Operativos
* **Desarrollo (CAPEX):** Costo optimizado a $0 al ser asumido internamente por el desarrollador fundador (Jesus Ariel Geliz Nuñez)[cite: 2].
* **Infraestructura y Servicios (OPEX):** Estimado de $230 a $450 USD mensuales para pago de servidores (AWS/Azure/Firebase), dominios y servicios de terceros (notificaciones push/email)[cite: 2].

## 7. Gobernanza y Autoridad del Director de Proyecto
Se nombra formalmente a **Jesus Ariel Geliz Nuñez** como director del Proyecto, Arquitecto y Desarrollador Principal[cite: 2]. Posee la autoridad ejecutiva para tomar decisiones sobre arquitectura técnica, priorización del backlog y aprobación de entregables en la Fase 1[cite: 2].