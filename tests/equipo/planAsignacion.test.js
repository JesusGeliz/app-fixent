// Verificación del plan de la asignación automática (RN-201 y RD-104): qué ticket espera técnico, a quién se le asigna y qué pasa
// cuando nadie puede recibirlo. Es lo mismo que ejecuta el motor, sin Firebase ni navegador. `npm run test:unidad`.
process.env.TZ = 'America/Bogota';

import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MOTIVO_ASIGNACION } from '../../src/utils/asignacionPorSede.js';
import { esperaAsignacionAutomatica, planificarAsignaciones } from '../../src/utils/planAsignacion.js';
import { TIPO_SERVICIO_CAMPO } from '../../src/utils/servicioCampo.js';

const HORA = 3600000;
const T0 = Date.UTC(2026, 10, 24, 15, 0, 0);
const ts = (ms) => ({ toMillis: () => ms });
const ESPECIALIDADES = [
  { id: 'elec', nombre: 'Eléctrico', tipo_ruteo: 'automatico' },
  { id: 'plom', nombre: 'Plomería' }, // sin tipo_ruteo: automático por defecto
  { id: 'man', nombre: 'Manual', tipo_ruteo: 'manual' },
];
const UBICACIONES = [
  { id: 'q-norte', Sede: 'Sede Norte', Piso: '1', Zona: 'A' },
  { id: 'q-sur', Sede: 'Sede Sur', Piso: '1', Zona: 'B' },
];

const tecnico = (id, extra = {}) => ({ id, nombre: `Técnico ${id}`, rol: 'tecnico', estado: 'Activo', ID_Especialidades: ['elec'], ID_Especialidad: 'elec', ...extra });
let n = 0;
const ticket = (extra = {}) => {
  n += 1;
  return { id: `k${n}`, Estado: 'Abierto', Creado_En: ts(T0 + n * 1000), ID_Categoria_Falla: 'elec', ID_QR: 'q-norte', ID_Tecnico: null, ...extra };
};
const plan = (tickets, personal, extra = {}) =>
  planificarAsignaciones({ tickets, ubicaciones: UBICACIONES, personal, especialidades: ESPECIALIDADES, ...extra });
const quien = (resultado) => resultado.map((p) => [p.ticket.id, p.tecnico?.id ?? null]);

describe('Qué tickets espera el motor', () => {
  it('solo abiertos, sin técnico, sin origen de asignación, con categoría y que no sean servicios en campo', () => {
    assert.ok(esperaAsignacionAutomatica(ticket()));
    assert.ok(!esperaAsignacionAutomatica(ticket({ ID_Tecnico: 't1' })));
    assert.ok(!esperaAsignacionAutomatica(ticket({ Origen_Asignacion: 'TECNICO' })), 'lo tomó un técnico de la Bandeja');
    assert.ok(!esperaAsignacionAutomatica(ticket({ Origen_Asignacion: 'MANUAL' })));
    assert.ok(!esperaAsignacionAutomatica(ticket({ Estado: 'En Progreso' })));
    assert.ok(!esperaAsignacionAutomatica(ticket({ Estado: 'Cerrado' })));
    assert.ok(!esperaAsignacionAutomatica(ticket({ ID_Categoria_Falla: null })));
    assert.ok(!esperaAsignacionAutomatica(ticket({ Tipo: TIPO_SERVICIO_CAMPO, Cliente: 'Clínica', Direccion: 'Calle 1' })));
  });

  it('una especialidad de ruteo manual o desconocida no entra al plan', () => {
    const personal = [tecnico('t1', { ID_Especialidades: ['man'] })];
    assert.deepEqual(plan([ticket({ ID_Categoria_Falla: 'man' }), ticket({ ID_Categoria_Falla: 'no-existe' })], personal), []);
  });
});

describe('Plan: asignación por sede, carga y orden de llegada', () => {
  it('los tickets se atienden en orden de llegada, no en el de la lista', () => {
    const tarde = ticket({ Creado_En: ts(T0 + 9000) });
    const temprano = ticket({ Creado_En: ts(T0 + 1000) });
    const resultado = plan([tarde, temprano], [tecnico('a'), tecnico('b')]);
    assert.deepEqual(resultado.map((p) => p.ticket.id), [temprano.id, tarde.id]);
  });

  it('la carga sube con cada asignación del plan: el segundo ticket ya ve que el primero lo tomó', () => {
    const resultado = plan([ticket(), ticket(), ticket(), ticket()], [tecnico('a'), tecnico('b')]);
    assert.deepEqual(resultado.map((p) => p.tecnico.id), ['a', 'b', 'a', 'b']);
  });

  it('cuenta las tareas ya existentes, también las que están en progreso', () => {
    const enCurso = [1, 2, 3].map(() => ticket({ Estado: 'En Progreso', ID_Tecnico: 'a' }));
    const resultado = plan([...enCurso, ticket()], [tecnico('a'), tecnico('b')]);
    assert.equal(resultado[0].tecnico.id, 'b');
  });

  it('un ticket de la sede Norte va primero al técnico con sede base Norte, aunque otro tenga menos tareas', () => {
    const personal = [tecnico('norte', { sedeBase: 'Sede Norte' }), tecnico('sur', { sedeBase: 'Sede Sur' }), tecnico('libre')];
    const abiertas = [ticket({ Estado: 'En Progreso', ID_Tecnico: 'norte' }), ticket({ Estado: 'En Progreso', ID_Tecnico: 'norte' })];
    const resultado = plan([...abiertas, ticket({ ID_QR: 'q-norte' }), ticket({ ID_QR: 'q-sur' })], personal);
    assert.deepEqual(quien(resultado).map(([, t]) => t), ['norte', 'sur']);
    assert.deepEqual(resultado.map((p) => p.motivo), [MOTIVO_ASIGNACION.MISMA_SEDE, MOTIVO_ASIGNACION.MISMA_SEDE]);
  });

  it('un ticket sin etiqueta usa la sede que escribió quien lo registró', () => {
    const personal = [tecnico('norte', { sedeBase: 'sede  norte' }), tecnico('libre')];
    const manual = ticket({ ID_QR: undefined, Ubicacion_Manual: { Sede: 'Sede Norte', Piso: '2', Zona: 'C' } });
    assert.equal(plan([manual], personal)[0].tecnico.id, 'norte');
  });

  it('si la etiqueta del ticket ya no existe no se conoce la sede y se reparte solo por carga', () => {
    const personal = [tecnico('norte', { sedeBase: 'Sede Norte' }), tecnico('libre')];
    const huerfano = ticket({ ID_QR: 'borrada' });
    const resultado = plan([ticket({ Estado: 'En Progreso', ID_Tecnico: 'norte' }), huerfano], personal);
    assert.equal(resultado[0].tecnico.id, 'libre');
    assert.equal(resultado[0].motivo, MOTIVO_ASIGNACION.SOLO_CARGA);
  });

  it('la especialidad sigue siendo obligatoria: un técnico de la sede pero de otra especialidad no la recibe', () => {
    const personal = [tecnico('plomero', { ID_Especialidades: ['plom'], ID_Especialidad: 'plom', sedeBase: 'Sede Norte' }), tecnico('electricista', { sedeBase: 'Sede Sur' })];
    assert.equal(plan([ticket({ ID_QR: 'q-norte', ID_Categoria_Falla: 'elec' })], personal)[0].tecnico.id, 'electricista');
  });

  it('solo reciben los técnicos activos', () => {
    const personal = [tecnico('baja', { estado: 'Inactivo' }), { ...tecnico('admin'), rol: 'administrador' }, tecnico('ok')];
    assert.equal(plan([ticket()], personal)[0].tecnico.id, 'ok');
  });
});

describe('Plan: cuando nadie puede recibir el ticket', () => {
  it('sin técnicos de la especialidad: sin candidatos', () => {
    const resultado = plan([ticket({ ID_Categoria_Falla: 'plom' })], [tecnico('a')]);
    assert.deepEqual(resultado.map((p) => [p.tecnico, p.motivo]), [[null, MOTIVO_ASIGNACION.SIN_CANDIDATOS]]);
  });

  it('con todos los técnicos en el límite: queda sin asignar y el motivo es el límite', () => {
    const cargados = [1, 2].map(() => ticket({ Estado: 'Abierto', ID_Tecnico: 'a', Origen_Asignacion: 'AUTO' }));
    const resultado = plan([...cargados, ticket()], [tecnico('a')], { limiteCarga: 2 });
    assert.deepEqual(resultado.map((p) => [p.tecnico, p.motivo]), [[null, MOTIVO_ASIGNACION.LIMITE_ALCANZADO]]);
  });

  it('el límite se alcanza a mitad del plan: los primeros se asignan y el resto espera', () => {
    const resultado = plan([ticket(), ticket(), ticket(), ticket(), ticket()], [tecnico('a'), tecnico('b')], { limiteCarga: 2 });
    assert.deepEqual(quien(resultado).map(([, t]) => t), ['a', 'b', 'a', 'b', null]);
    assert.equal(resultado[4].motivo, MOTIVO_ASIGNACION.LIMITE_ALCANZADO);
  });

  it('sube el límite y el ticket que esperaba se asigna en la siguiente pasada', () => {
    const personal = [tecnico('a')];
    const tickets = [ticket({ ID_Tecnico: 'a', Origen_Asignacion: 'AUTO' }), ticket()];
    assert.equal(plan(tickets, personal, { limiteCarga: 1 })[0].tecnico, null);
    assert.equal(plan(tickets, personal, { limiteCarga: 4 })[0].tecnico.id, 'a');
  });

  it('un técnico del límite que ya cerró una tarea vuelve a tener cupo', () => {
    const personal = [tecnico('a')];
    const lleno = [ticket({ ID_Tecnico: 'a' }), ticket({ ID_Tecnico: 'a' })];
    assert.equal(plan([...lleno, ticket()], personal, { limiteCarga: 2 })[0].tecnico, null);
    const unoCerrado = [{ ...lleno[0], Estado: 'Cerrado' }, lleno[1]];
    assert.equal(plan([...unoCerrado, ticket()], personal, { limiteCarga: 2 })[0].tecnico.id, 'a');
  });
});

describe('Plan: equivalencia con la regla anterior', () => {
  // Antes: cada ticket iba al técnico con menos tickets abiertos y, a igualdad, al de menor nombre. Sin sede base en nadie y sin límite
  // debe dar lo mismo (aquí con tickets de carga solo «Abierto»: lo único que la regla anterior contaba).
  const anterior = (tickets, personal) => {
    const cargas = new Map();
    tickets.filter((t) => t.Estado === 'Abierto' && t.ID_Tecnico).forEach((t) => cargas.set(t.ID_Tecnico, (cargas.get(t.ID_Tecnico) ?? 0) + 1));
    return [...tickets].sort((a, b) => a.Creado_En.toMillis() - b.Creado_En.toMillis())
      .filter((t) => t.Estado === 'Abierto' && !t.ID_Tecnico && !t.Origen_Asignacion && t.ID_Categoria_Falla)
      .map((t) => {
        const candidatos = personal.filter((p) => p.estado === 'Activo' && p.ID_Especialidades.includes(t.ID_Categoria_Falla))
          .sort((a, b) => (cargas.get(a.id) ?? 0) - (cargas.get(b.id) ?? 0) || a.nombre.localeCompare(b.nombre));
        if (!candidatos.length) return [t.id, null];
        cargas.set(candidatos[0].id, (cargas.get(candidatos[0].id) ?? 0) + 1);
        return [t.id, candidatos[0].id];
      });
  };

  it('asigna igual que antes en 200 casos generados', () => {
    let semilla = 987;
    const azar = (m) => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla % m; };
    for (let caso = 0; caso < 200; caso += 1) {
      const personal = Array.from({ length: 1 + azar(5) }, (_, i) => tecnico(`t${caso}-${i}`, {
        nombre: `Persona ${String.fromCharCode(65 + azar(6))}${i}`, estado: azar(5) === 0 ? 'Inactivo' : 'Activo', ID_Especialidades: azar(3) === 0 ? ['plom'] : ['elec'],
      }));
      const tickets = Array.from({ length: 1 + azar(8) }, () => ticket({
        ID_Categoria_Falla: azar(4) === 0 ? 'plom' : 'elec', ID_QR: azar(2) ? 'q-norte' : 'q-sur',
        ID_Tecnico: azar(4) === 0 ? personal[azar(personal.length)].id : null,
      }));
      assert.deepEqual(quien(plan(tickets, personal)), anterior(tickets, personal), `caso ${caso}`);
    }
  });
});

describe('El motor y el Panel usan el plan', () => {
  const motor = readFileSync(new URL('../../src/hooks/useMotorTickets.js', import.meta.url), 'utf8');
  const panel = readFileSync(new URL('../../src/components/Panel.jsx', import.meta.url), 'utf8');

  it('el motor ejecuta el plan y ya no ordena por su cuenta', () => {
    assert.match(motor, /planificarAsignaciones\(\{ tickets, ubicaciones, personal, especialidades, limiteCarga \}\)/);
    assert.ok(!motor.includes('cargas.get(a.id)'), 'la regla de orden vive solo en asignacionPorSede');
    assert.match(motor, /clave: `asg:\$\{t\.id\}`/);
    assert.match(motor, /MOTIVO_ASIGNACION\.LIMITE_ALCANZADO/);
  });

  it('el aviso de límite se da una sola vez por ticket, con una marca distinta a la de «sin técnicos»', () => {
    assert.match(motor, /marcaDeAviso = sinCupo \? `lim:\$\{t\.id\}` : t\.id/);
  });

  it('un cambio del límite vuelve a evaluar los tickets que esperan', () => {
    assert.match(motor, /\[activo, idCuenta, uid, autoAsignacion, limiteCarga, /);
  });

  it('el Panel pasa el límite de la empresa y espera a todas las colecciones antes de asignar', () => {
    assert.match(panel, /cargando: cargandoDatos \|\| !cuenta/);
    assert.match(panel, /limiteCarga: Number\(configuracion\.limiteCargaTecnico\)/);
    assert.match(panel, /avisarCargaCompleta: \(ticket, especialidad, limite\) => lanzarToast\(/);
    assert.match(panel, /idUnico: `cargaCompleta_\$\{ticket\.id\}`/);
  });
});
