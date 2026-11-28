import { useEffect, useRef, useState } from 'react';
import {
  COLECCIONES,
  asignarTecnicoAutomatico,
  numerarDocumento,
  vincularEspecialidadTecnico,
} from '../firebase';
import { cubreEspecialidad, idsDeEspecialidad } from '../utils/especialidadesTecnico';
import { MOTIVO_ASIGNACION } from '../utils/asignacionPorSede';
import { planificarAsignaciones } from '../utils/planAsignacion';

// Motor de tickets (sesión del administrador, RD-009). Sin servidor (plan Spark) lo ejecuta
// quien administra la cuenta mientras tiene el panel abierto; las reglas de Firestore validan
// cada escritura, así que un cliente alterado no puede saltarse ninguna condición.
//   1. Enlaza a técnicos anteriores (solo con el nombre de la especialidad) por ID.
//      Un técnico puede tener varias especialidades: cubre un ticket si una de ellas es su categoría.
//   2. Numera tickets, etiquetas, equipo y especialidades sin número, en orden de llegada
//      (TCK-001, QR-001, TEC-001, ESP-001).
//   3. RN-201 y RD-104: asigna cada ticket abierto, sin técnico y con categoría, a un técnico activo de esa
//      especialidad: primero el de la misma sede base del ticket y, entre ellos, el de menos tareas abiertas, sin pasar
//      del límite de carga de la empresa (`planificarAsignaciones`). Sin técnicos que la cubran, o con todos en el
//      límite, el ticket queda en la Bandeja abierta y avisa al administrador.

const ROLES_ADMIN = ['administrador', 'socio'];
const CLAVE_AVISADOS = 'fixent_sin_tecnico_avisado';

const milis = (valor) => (typeof valor === 'number' ? valor : valor?.toMillis?.() ?? 0);
const porLlegada = (a, b) => milis(a.Creado_En) - milis(b.Creado_En);

const leerAvisados = () => {
  try { return new Set(JSON.parse(localStorage.getItem(CLAVE_AVISADOS) ?? '[]')); } catch { return new Set(); }
};
const guardarAvisado = (id) => {
  try {
    const actuales = [...leerAvisados(), id].slice(-200);
    localStorage.setItem(CLAVE_AVISADOS, JSON.stringify(actuales));
  } catch { /* sin almacenamiento: el aviso puede repetirse, no es crítico */ }
};

export function useMotorTickets({
  idCuenta, uid, rol, isOffline, cargando, autoAsignacion, limiteCarga = Infinity,
  tickets, ubicaciones, personal, especialidades, avisarSinTecnico, avisarCargaCompleta,
}) {
  const [ciclo, setCiclo] = useState(0);
  const ocupadoRef = useRef(false);
  const intentadosRef = useRef(new Set());
  const avisarRef = useRef(avisarSinTecnico);
  const avisarCargaRef = useRef(avisarCargaCompleta);
  useEffect(() => { avisarRef.current = avisarSinTecnico; avisarCargaRef.current = avisarCargaCompleta; });

  const activo = Boolean(idCuenta && uid && ROLES_ADMIN.includes(rol) && !isOffline && !cargando);

  useEffect(() => {
    if (!activo || ocupadoRef.current) return;

    const tareas = [];

    // 1. Técnicos anteriores sin ID de especialidad. El texto «General» de las cuentas antiguas era el valor por
    // defecto de «sin especialidad»: no se enlaza solo con la especialidad real «General» (la administración la elige).
    personal
      .filter((p) => (p.rol || 'tecnico') === 'tecnico' && idsDeEspecialidad(p).length === 0 && p.especialidad && p.especialidad !== 'General')
      .forEach((p) => {
        const especialidad = especialidades.find((e) => cubreEspecialidad(p, e));
        if (especialidad) tareas.push({ clave: `vinc:${p.id}`, ejecutar: () => vincularEspecialidadTecnico(p.id, especialidad.id) });
      });

    // 2. Numeración consecutiva (orden de llegada).
    [...tickets].filter((t) => !Number.isInteger(t.Numero)).sort(porLlegada).forEach((t) =>
      tareas.push({ clave: `tk:${t.id}`, ejecutar: () => numerarDocumento(idCuenta, 'TK', COLECCIONES.TICKETS, t.id) }));
    [...ubicaciones].filter((u) => !Number.isInteger(u.Numero)).sort(porLlegada).forEach((u) =>
      tareas.push({ clave: `qr:${u.id}`, ejecutar: () => numerarDocumento(idCuenta, 'QR', COLECCIONES.UBICACIONES_QR, u.id) }));

    // 2b. Numeración del equipo (TEC/EMP/SOC) y de las especialidades (ESP).
    const porCreacion = (a, b) => milis(a.fechaCreacion) - milis(b.fechaCreacion);
    const CLAVE_ROL = { tecnico: 'TEC', empleado: 'EMP', socio: 'SOC', administrador: 'SOC' };
    [...personal].filter((p) => !Number.isInteger(p.Numero)).sort(porCreacion).forEach((p) =>
      tareas.push({ clave: `per:${p.id}`, ejecutar: () => numerarDocumento(idCuenta, CLAVE_ROL[p.rol || 'tecnico'] ?? 'TEC', COLECCIONES.PERSONAL, p.id) }));
    [...especialidades].filter((e) => !Number.isInteger(e.Numero)).sort(porCreacion).forEach((e) =>
      tareas.push({ clave: `esp:${e.id}`, ejecutar: () => numerarDocumento(idCuenta, 'ESP', COLECCIONES.ESPECIALIDADES, e.id) }));

    // 3. RN-201: asignación automática. Espera a que termine el enlace de técnicos anteriores:
    // sin él, un técnico válido parecería no existir y se avisaría en falso.
    const enlacesPendientes = tareas.some((tarea) => tarea.clave.startsWith('vinc:') && !intentadosRef.current.has(tarea.clave));
    if (autoAsignacion && !enlacesPendientes) {
      planificarAsignaciones({ tickets, ubicaciones, personal, especialidades, limiteCarga }).forEach(({ ticket: t, especialidad, tecnico, motivo }) => {
        if (tecnico) {
          tareas.push({ clave: `asg:${t.id}`, ejecutar: () => asignarTecnicoAutomatico(t.id, tecnico, uid, idCuenta) });
          return;
        }
        // Nadie puede recibirlo: sin técnicos de la especialidad, o todos en el límite de carga. En ambos casos el ticket queda en
        // la Bandeja abierta y se avisa una sola vez por ticket (y por dispositivo); si luego hay cupo, la próxima pasada lo asigna.
        const sinCupo = motivo === MOTIVO_ASIGNACION.LIMITE_ALCANZADO;
        // «Sin técnicos» conserva su marca anterior (el ID del ticket) para no repetir avisos que ya se dieron.
        const marcaDeAviso = sinCupo ? `lim:${t.id}` : t.id;
        tareas.push({
          clave: `${sinCupo ? 'lim' : 'sin'}:${t.id}`,
          ejecutar: async () => {
            if (leerAvisados().has(marcaDeAviso)) return;
            guardarAvisado(marcaDeAviso);
            if (sinCupo) avisarCargaRef.current?.(t, especialidad, limiteCarga);
            else avisarRef.current?.(t, especialidad);
          },
        });
      });
    }

    const pendientes = tareas.filter((tarea) => !intentadosRef.current.has(tarea.clave));
    if (pendientes.length === 0) return;

    ocupadoRef.current = true;
    (async () => {
      for (const tarea of pendientes) {
        intentadosRef.current.add(tarea.clave);
        try {
          await tarea.ejecutar();
        } catch (error) {
          // Un fallo no se reintenta en bucle: se informa en consola y se sigue con lo demás.
          console.error(`[Fixent][Motor] No se pudo completar ${tarea.clave}:`, error);
        }
      }
      ocupadoRef.current = false;
      setCiclo((n) => n + 1);
    })();
  }, [activo, idCuenta, uid, autoAsignacion, limiteCarga, tickets, ubicaciones, personal, especialidades, ciclo]);
}
