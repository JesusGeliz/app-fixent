erDiagram
    Cuentas {
        UUID ID_Cuenta PK
        varchar NombreEmpresa
        varchar EmailAdmin
        UUID UID_Fundador
        timestamp FechaCreacion
    }

    Usuarios {
        UUID ID_Usuario PK
        UUID ID_Cuenta FK
        varchar Nombre_Completo
        varchar Email
        varchar Rol
        varchar EstadoTurno
        timestamp FechaCreacion
    }

    Especialidades {
        UUID ID_Especialidad PK
        UUID ID_Cuenta FK
        varchar Nombre
        varchar SLA_Base
        varchar Tipo_Ruteo
        varchar Estado
    }
    
    Ubicaciones_QR {
        varchar ID_QR PK
        UUID ID_Cuenta FK
        varchar Sede
        varchar Piso
        varchar Zona
        varchar Equipo
        boolean Estado_Configuracion
        varchar NombreEmpresa
    }
    
    Encuestas_CSAT {
        UUID ID_Encuesta PK
        UUID ID_Ticket FK
        int Puntuacion
        timestamp Timestamp
    }
    
    Personal {
        UUID ID_Personal PK
        UUID ID_Cuenta FK
        UUID UID_Auth FK
        varchar Nombre
        varchar Email
        varchar Rol
        varchar Especialidad
        varchar Departamento
        varchar Estado
        int Tickets
    }
    
    Tickets {
        UUID ID_Ticket PK
        varchar Titulo_Autogenerado
        varchar Estado
        varchar Impacto
        varchar ID_QR FK
        UUID ID_Categoria_Falla FK
        UUID ID_Reportante FK
        UUID ID_Tecnico FK
        varchar Evidencia_Foto_Inicial
        varchar Evidencia_Foto_Final
        text Justificacion_Bloqueo
        boolean Asuncion_Riesgo_SST
        timestamp Creado_En
        timestamp Iniciado_En
        timestamp Cerrado_En
    }
    
    Comentarios {
        UUID ID_Comentario PK
        UUID ID_Ticket FK
        UUID ID_Usuario FK
        text Mensaje
        timestamp Timestamp
    }

    Cuentas ||--o{ Usuarios : "agrupa"
    Cuentas ||--o{ Personal : "emplea"
    Cuentas ||--o{ Especialidades : "parametriza"
    Cuentas ||--o{ Ubicaciones_QR : "inventaria"
    Especialidades ||--o{ Personal : "clasifica a"
    Ubicaciones_QR ||--o{ Tickets : "origina"
    Usuarios ||--o{ Tickets : "reporta / atiende"
    Usuarios ||--o{ Comentarios : "redacta"
    Tickets ||--o{ Comentarios : "registra"
    Tickets ||--o| Encuestas_CSAT : "evalúa"

Nota de implementación MMP (05/09/2026):
- `Cuentas` y `Usuarios` son la frontera de identidad. `Password_Hash` no se persiste en Firestore: Firebase Auth es la única autoridad de credenciales.
- `Personal` se materializa en la colección `tecnicos`, siempre con `idCuenta`. Técnicos, empleados y socios se discriminan por `rol`.
- Toda consulta operativa filtra por `idCuenta`. Una cuenta nueva no hereda notificaciones, equipo ni etiquetas de otra organización.