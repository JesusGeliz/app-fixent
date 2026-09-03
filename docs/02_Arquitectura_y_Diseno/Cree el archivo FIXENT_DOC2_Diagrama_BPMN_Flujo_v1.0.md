---
config:
  theme: neutral
  themeVariables:
    primaryColor: '#ffffff'
    edgeLabelBackground: '#ffffff'
    tertiaryColor: '#f8fafc'
  look: neo
---
graph TD
    classDef inicio fill:#dcfce7,stroke:#166534,stroke-width:2px,shape:circle;
    classDef fin fill:#fee2e2,stroke:#991b1b,stroke-width:2px,shape:circle;
    classDef evento_intermedio fill:#fef3c7,stroke:#d97706,stroke-width:2px,shape:circle;
    classDef actividad fill:#f0f9ff,stroke:#0369a1,stroke-width:1px,shape:rect,rx:5,ry:5;
    classDef puerta fill:#fdf8e3,stroke:#b45309,stroke-width:2px,shape:diamond;
    classDef datos fill:#f1f5f9,stroke:#475569,stroke-width:1.5px,shape:cylinder;
    classDef artefacto fill:#ffffff,stroke:#94a3b8,stroke-width:1px,stroke-dasharray: 5 5;
    
    Art_HU13>HU-13 / HU-05: Admin aprovisiona QRs y Especialidades previamente]:::artefacto
    
    subgraph Carril_Usuario [Calle 1: Actor de Campo / Empleado]
        E_Inicio((Inicio)):::inicio
        P_Autenticado{¿Login válido?<br>HU-00}:::puerta
        A_QR(Escaneo Público<br>HU-01):::actividad
        A_Manual(Reporte Manual<br>HU-02):::actividad
        D_Offline[(Cache Local<br>Offline-First HU-15)]:::datos
        A_CSAT(Califica Servicio<br>HU-16):::actividad
        E_FinExito((Fin:<br>Solucionado)):::fin
    end
    
    subgraph Carril_Sistema [Calle 2: Sistema Fixent Motor]
        P_Duplicado{¿ID_QR ya tiene<br>ticket abierto? HU-12}:::puerta
        D_BD[(Base de Datos<br>Central)]:::datos
        A_Asignar(Motor Algorítmico<br>HU-04):::actividad
        P_Match{¿Match Especialidad?}:::puerta
        E_AlertaSLA((Alerta de<br>Tiempo HU-11)):::evento_intermedio
        A_MTTR(Calcula MTTR en<br>Dashboard HU-06):::actividad
    end
    
    subgraph Carril_Admin [Calle 3: Administrador / Socio]
        A_Bandeja(Supervisa Bandeja<br>Central HU-03):::actividad
        A_Reasignar(Reasignación<br>Manual HU-04):::actividad
    end
    
    subgraph Carril_Tecnico [Calle 4: Técnico Especialista]
        A_Recibe(Visualiza en<br>Bandejas HU-07):::actividad
        P_SST{¿Falla es de su<br>Especialidad?}:::puerta
        A_Firma(Acepta Riesgo<br>SST HU-14):::actividad
        A_Inicia(Inicia o Bloquea<br>Justificado HU-08):::actividad
        A_Comunica(Usa Telefonía<br>Directa HU-10):::actividad
        P_Foto{¿Sube Foto<br>Evidencia?}:::puerta
        A_Cierra(Cierre Evidenciado<br>HU-09):::actividad
    end
    
    Art_HU13 -.-> E_Inicio
    E_Inicio --> P_Autenticado
    
    P_Autenticado -- No --> A_QR
    P_Autenticado -- Sí --> A_Manual
    
    A_QR -.->|Sincroniza| D_Offline
    A_Manual -.->|Sincroniza| D_Offline
    
    A_QR --> P_Duplicado
    A_Manual --> P_Duplicado
    
    P_Duplicado -- Sí --> E_FinError((Fin:<br>Duplicado)):::fin
    P_Duplicado -- No --> A_Asignar
    
    A_Asignar --> D_BD
    A_Asignar --> P_Match
    
    P_Match -- Sí --> A_Recibe
    P_Match -- No --> A_Bandeja
    
    A_Bandeja --> A_Reasignar
    A_Reasignar --> A_Recibe
    
    A_Recibe --> P_SST
    P_SST -- No --> A_Firma
    A_Firma --> A_Inicia
    P_SST -- Sí --> A_Inicia
    
    A_Inicia --> A_Comunica
    A_Inicia -.->|Inactividad| E_AlertaSLA
    E_AlertaSLA -.->|Notifica| A_Bandeja
    
    A_Inicia --> P_Foto
    P_Foto -- No --> A_Inicia
    P_Foto -- Sí --> A_Cierra
    
    A_Cierra --> D_BD
    A_Cierra --> A_MTTR
    A_Cierra --> A_CSAT
    A_CSAT --> E_FinExito