# Product Backlog Maestro (Fase 1)

**Control de versiones:** 05/09/2026 — se certifica HU-00, se sella el registro de cuenta corporativa y se aísla el dato operativo por `idCuenta`.

| ID | Título | Rol | Descripción | Estado MMP |
| :--- | :--- | :--- | :--- | :--- |
| **HU-00** | Autenticación, Registro Corporativo y Seguridad | Administrador / Socio | Quiero ingresar, recuperar acceso o registrar la cuenta de mi empresa para operar un espacio de trabajo virgen, con sesión Firebase Auth y perfil en `usuarios`. | Certificada |
| **HU-01** | Escaneo Público, Validación QR y Nomenclatura Automática | Usuario No Autenticado | Quiero escanear un QR y que el sistema valide su estado. Si está activo, abrirá el formulario (Vínculo, Categoría, Impacto y Comentario), detectará si ya hay un reporte abierto para ese QR (Evitar Duplicados) y generará un título automático. Si no está configurado, me redirigirá al reporte manual. | Pendiente |
| **HU-02** | Reporte Manual Autenticado y Nomenclatura Automática | Empleado Base | Quiero reportar un daño seleccionando obligatoriamente la ubicación exacta (Sede > Piso > Zona), Categoría, Impacto y comentarios, para que el sistema genere una descripción estandarizada. | Pendiente |
| **HU-03** | Bandeja Central Estandarizada | Administrador / Socio | Quiero ver todos los tickets con sus títulos autogenerados, ordenados por impacto y fecha, para una lectura rápida y profesional. | Pendiente |
| **HU-04** | Motor de Auto-Asignación y Reasignación | Administrador / Socio | Quiero que el sistema asigne tickets por Especialidad automáticamente, pero manteniendo la potestad de reasignar o liberar tickets pausados para que otros técnicos los retomen. | Pendiente |
| **HU-05** | Gestión de Cuentas y Especialidades | Administrador / Socio | Quiero registrar técnicos, empleados y socios en el equipo de mi cuenta, asignar especialidades y enviarles un correo real de Firebase Auth para que creen su clave. El equipo inicia vacío. | En curso |
| **HU-06** | Dashboard Analítico y Exportación Directiva | Administrador / Socio | Quiero ver métricas de MTTR, Alertas y CSAT (Satisfacción), con capacidad de exportar los datos a Excel/CSV para rendición de cuentas en Asamblea. | Pendiente |
| **HU-09** | Cierre Evidenciado Offline | Técnico | Quiero cerrar el ticket con foto de evidencia (incluso offline) para finalizar el ciclo de medición de tiempo. | Pendiente |
| **HU-13** | Aprovisionamiento y Activación de QRs | Administrador / Socio | Quiero registrar nuevos QRs desde la web, persistirlos en `Ubicaciones_QR` con el `idCuenta` de mi empresa e imprimir una etiqueta vectorial con el nombre corporativo real. | En curso |
| **HU-14** | Proactividad y Asunción de Riesgo SST | Técnico | Quiero reportar daños detectados en sitio; si el daño no es de mi especialidad, el sistema me exigirá aceptar un descargo de responsabilidad (SST) para proceder. | Pendiente |
| **HU-15** | Modo Offline-First para Captura | Actor de Campo | Quiero llenar reportes y capturar fotos sin internet, para que el sistema los sincronice automáticamente al recuperar señal, evitando pérdida de datos en zonas ciegas. | Pendiente |
