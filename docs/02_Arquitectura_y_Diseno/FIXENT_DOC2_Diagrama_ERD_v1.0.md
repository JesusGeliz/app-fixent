erDiagram
    Especialidades {
        UUID ID_Especialidad PK
        varchar Nombre
    }
    
    Ubicaciones_QR {
        varchar ID_QR PK
        varchar Sede
        varchar Piso
        varchar Zona
        varchar Equipo
        boolean Estado_Configuracion
    }
    
    Encuestas_CSAT {
        UUID ID_Encuesta PK
        UUID ID_Ticket FK
        int Puntuacion
        timestamp Timestamp
    }
    
    Usuarios {
        UUID ID_Usuario PK
        varchar Nombre_Completo
        varchar Email
        varchar Password_Hash
        varchar Rol
        UUID ID_Especialidad FK
        boolean Estado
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

    Especialidades ||--o{ Usuarios : "clasifica a"
    Ubicaciones_QR ||--o{ Tickets : "origina"
    Usuarios ||--o{ Tickets : "reporta / atiende"
    Usuarios ||--o{ Comentarios : "redacta"
    Tickets ||--o{ Comentarios : "registra"
    Tickets ||--o| Encuestas_CSAT : "evalúa"