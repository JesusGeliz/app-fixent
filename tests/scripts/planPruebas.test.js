// Pruebas del plan de datos de prueba (`scripts/pruebas/planPruebas.js`). No usan Firebase: el plan es una función
// pura. Se ejecutan con `node --test tests/scripts`.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CASOS, MARCA_LOTE, PREFIJO, construirPlan, inicioDelDiaColombia, resumirPlan } from '../../scripts/pruebas/planPruebas.js';
import { cubreEspecialidad } from '../../src/utils/especialidadesTecnico.js';

// 22-nov-2026, 15:00 en Colombia (20:00 UTC).
const AHORA = Date.UTC(2026, 10, 22, 20, 0, 0);
const INICIO_HOY = Date.UTC(2026, 10, 22, 5, 0, 0);

const ESPECIALIDADES = [
  { id: 'm1', nombre: 'Eléctrico', estado: 'Activa' },
  { id: 'm2', nombre: 'Hidráulico', estado: 'Activa' },
  { id: 'm3', nombre: 'HVAC', estado: 'Activa' },
];
const PERSONAL = [
  { id: 't1', nombre: 'Ana Torres', rol: 'tecnico', estado: 'Activo', uidAuth: 'u1', ID_Especialidad: 'm1' },
  { id: 't2', nombre: 'Luis Pérez', rol: 'tecnico', estado: 'Activo', uidAuth: 'u2', ID_Especialidades: ['m2', 'm3'], ID_Especialidad: 'm2' },
  { id: 't3', nombre: 'Rosa Medina', rol: 'tecnico', estado: 'Activo', uidAuth: 'u3', ID_Especialidades: ['m1', 'm3'], ID_Especialidad: 'm1' },
  { id: 't4', nombre: 'Marta Ríos', rol: 'tecnico', estado: 'Inactivo', uidAuth: 'u4', ID_Especialidad: 'm2' },
  { id: 'e1', nombre: 'Pablo Gómez', rol: 'empleado', estado: 'Activo' },
];
const ADMIN = { uid: 'uAdmin', nombre: 'Admin Demo' };

const hacerIds = () => { let n = 0; return () => `id-${String(++n).padStart(4, '0')}`; };
const plan = (cambios = {}) => construirPlan({
  ahora: AHORA, idCuenta: 'cuenta-demo', nombreEmpresa: 'Empresa Demo', admin: ADMIN,
  especialidades: ESPECIALIDADES, personal: PERSONAL, generarId: hacerIds(), ...cambios,
});

describe('plan de datos de prueba', () => {
  it('crea 54 tickets repartidos por periodo: 20 hoy, 10 ayer, 8 de 2–6 días, 8 de 8–29 y 8 de 31–89', () => {
    const r = resumirPlan(plan());
    assert.equal(CASOS.length, 54);
    assert.equal(r.tickets, 54);
    assert.deepEqual(r.porVentana, { hoy: 20, ayer: 10, sem: 8, mes: 8, trim: 8 });
  });

  it('cubre los cuatro impactos, ambos orígenes y todos los estados menos «Cerrado»', () => {
    const r = resumirPlan(plan());
    assert.deepEqual(Object.keys(r.porImpacto).sort(), ['Alto', 'Bajo', 'Crítico', 'Medio']);
    assert.deepEqual(Object.keys(r.porOrigen).sort(), ['MANUAL', 'QR_PUBLICO']);
    assert.deepEqual(Object.keys(r.porEstado).sort(), ['Abierto', 'Cancelado', 'En Progreso']);
    assert.equal(plan().tickets.some((t) => t.datos.Estado === 'Cerrado' || t.datos.Cerrado_En), false);
  });

  it('crea «General» e «Incendios» solo si faltan (sin distinguir mayúsculas ni tildes)', () => {
    assert.deepEqual(plan().especialidadesNuevas.map((e) => e.nombre), ['General', 'Incendios']);
    const conVariantes = plan({ especialidades: [...ESPECIALIDADES, { id: 'g', nombre: 'GENERAL', estado: 'Activa' }, { id: 'i', nombre: 'incéndios', estado: 'Activa' }] });
    assert.equal(conVariantes.especialidadesNuevas.length, 0);
    const soloUna = plan({ especialidades: [...ESPECIALIDADES, { id: 'g', nombre: 'general', estado: 'Activa' }] });
    assert.deepEqual(soloUna.especialidadesNuevas.map((e) => e.nombre), ['Incendios']);
  });

  it('toda especialidad (incluidas General e Incendios) recibe tickets', () => {
    const p = plan();
    const nombres = [...ESPECIALIDADES.map((e) => e.nombre), ...p.especialidadesNuevas.map((e) => e.nombre)];
    const r = resumirPlan(p);
    nombres.forEach((n) => assert.ok((r.porEspecialidad[n] ?? 0) >= 2, `${n} tiene menos de 2 tickets`));
    assert.ok((r.porEspecialidad['Sin categoría'] ?? 0) >= 3);
  });

  it('todo lleva la marca del lote y el prefijo «Prueba»', () => {
    const p = plan();
    p.tickets.forEach((t) => {
      assert.equal(t.datos.Lote_Prueba, MARCA_LOTE);
      assert.ok(t.datos.Descripcion.startsWith(`${PREFIJO} · `));
      assert.ok(t.datos.Titulo_Autogenerado.startsWith(`${PREFIJO} · `));
    });
    p.ubicaciones.forEach((u) => { assert.equal(u.Lote_Prueba, MARCA_LOTE); assert.ok(u.Equipo.startsWith(`${PREFIJO} · `)); });
    p.bloqueos.forEach((b) => assert.equal(b.datos.Lote_Prueba, MARCA_LOTE));
    p.auditoria.forEach((a) => assert.equal(a.datos.Lote_Prueba, MARCA_LOTE));
  });

  it('las marcas de tiempo son coherentes: nunca en el futuro y en orden de flujo', () => {
    plan().tickets.forEach(({ datos: d }) => {
      const orden = [d.Creado_En, d.Asignado_En, d.Iniciado_En, d.Suspension_Desde].filter((x) => x !== undefined);
      orden.forEach((x, i) => { assert.ok(x <= AHORA, 'en el futuro'); if (i) assert.ok(x >= orden[i - 1], 'fuera de orden'); });
      if (d.Cancelado_En !== undefined) { assert.ok(d.Cancelado_En >= d.Creado_En); assert.ok(d.Cancelado_En <= AHORA); }
    });
  });

  it('los tickets de hoy nacen hoy y los de ayer, ayer (día de Colombia)', () => {
    plan().tickets.forEach((t) => {
      if (t.ventana === 'hoy') assert.ok(t.datos.Creado_En >= INICIO_HOY);
      if (t.ventana === 'ayer') {
        assert.ok(t.datos.Creado_En >= INICIO_HOY - 24 * 3600000 && t.datos.Creado_En < INICIO_HOY);
        [t.datos.Asignado_En, t.datos.Iniciado_En, t.datos.Suspension_Desde, t.datos.Cancelado_En].filter(Boolean)
          .forEach((x) => assert.ok(x < INICIO_HOY, 'un evento de ayer cayó hoy'));
      }
    });
  });

  it('hay al menos ocho tickets de hoy sin asignar con más de 1 h de espera', () => {
    const esperan = plan().tickets.filter((t) => t.ventana === 'hoy' && t.datos.Estado === 'Abierto' && !t.datos.ID_Tecnico && AHORA - t.datos.Creado_En > 3600000);
    assert.ok(esperan.length >= 8, `solo ${esperan.length}`);
  });

  it('RN-101: un cerrojo por etiqueta, solo de tickets abiertos o en curso, y ninguna etiqueta mezcla cerrojo y otros tickets', () => {
    const p = plan();
    const ids = p.bloqueos.map((b) => b.idQR);
    assert.equal(new Set(ids).size, ids.length, 'etiqueta con dos cerrojos');
    p.bloqueos.forEach((b) => {
      const t = p.tickets.find((x) => x.id === b.datos.ID_Ticket);
      assert.ok(t && ['Abierto', 'En Progreso'].includes(t.datos.Estado));
      assert.equal(t.datos.ID_QR, b.idQR);
      assert.equal(p.tickets.filter((x) => x.datos.ID_QR === b.idQR).length, 1, 'etiqueta con cerrojo usada por otro ticket');
    });
    p.tickets.filter((t) => t.datos.ID_QR && ['Abierto', 'En Progreso'].includes(t.datos.Estado))
      .forEach((t) => assert.ok(ids.includes(t.datos.ID_QR), 'ticket activo con etiqueta sin cerrojo'));
    p.tickets.filter((t) => t.datos.Estado === 'Cancelado').forEach((t) => assert.ok(!ids.includes(t.datos.ID_QR)));
  });

  it('la categoría del ticket con etiqueta coincide con la de la etiqueta y las etiquetas existen antes de su primer ticket', () => {
    const p = plan();
    p.tickets.filter((t) => t.datos.ID_QR).forEach((t) => {
      const u = p.ubicaciones.find((x) => x.ID_QR === t.datos.ID_QR);
      assert.ok(u, 'ticket con etiqueta inexistente');
      assert.equal(u.ID_Especialidad ?? null, t.datos.ID_Categoria_Falla ?? null);
      assert.ok(u.Creado_En < t.datos.Creado_En);
    });
  });

  it('un técnico asignado cubre la especialidad del ticket, está activo y, si inició, ya tiene cuenta de acceso', () => {
    const p = plan();
    const asignados = p.tickets.filter((t) => t.datos.ID_Tecnico);
    assert.ok(asignados.length >= 15);
    asignados.forEach(({ datos: d }) => {
      const tec = PERSONAL.find((x) => x.id === d.ID_Tecnico);
      assert.ok(tec && tec.estado === 'Activo' && tec.rol === 'tecnico');
      assert.ok(cubreEspecialidad(tec, { id: d.ID_Categoria_Falla, nombre: d.Categoria_Nombre }));
      if (d.Estado === 'En Progreso') { assert.equal(d.Iniciado_Por, tec.uidAuth); }
      assert.equal(d.Asignado_Por, d.Origen_Asignacion === 'TECNICO' ? tec.uidAuth : ADMIN.uid);
    });
    p.tickets.filter((t) => t.datos.Estado === 'En Progreso').forEach((t) => assert.ok(t.datos.ID_Tecnico && t.datos.Iniciado_En));
  });

  it('un técnico con varias especialidades recibe tickets de cualquiera de ellas', () => {
    const p = plan();
    const deRosa = p.tickets.filter((t) => t.datos.ID_Tecnico === 't3').map((t) => t.datos.ID_Categoria_Falla);
    assert.ok(deRosa.length > 0);
    deRosa.forEach((id) => assert.ok(['m1', 'm3'].includes(id)));
  });

  it('respeta los límites que validan las reglas y la interfaz', () => {
    const p = plan();
    p.tickets.forEach(({ datos: d }) => {
      assert.ok(d.Descripcion.length >= 10 && d.Descripcion.length <= 500);
      assert.ok(d.Titulo_Autogenerado.length <= 200);
      if (d.Tecnico_Nombre) assert.ok(d.Tecnico_Nombre.length <= 80);
      if (d.Justificacion_Cancelacion) assert.ok(d.Justificacion_Cancelacion.length >= 10);
      if (d.Suspension_Tipo === 'BLOQUEO') assert.ok(d.Suspension_Detalle.length >= 10 && d.Suspension_Detalle.length <= 300);
      assert.ok(['Bajo', 'Medio', 'Alto', 'Crítico'].includes(d.Impacto));
    });
    p.ubicaciones.forEach((u) => {
      assert.ok(u.Equipo.length <= 80 && u.Sede.length <= 40 && u.Piso.length <= 40 && u.Zona.length <= 60);
      assert.equal(u.ID_QR.length <= 36, true);
    });
    p.especialidadesNuevas.forEach((e) => assert.ok(e.id.length <= 40));
  });

  it('la bitácora refleja el flujo real: asignaciones, cancelaciones, pausas y bloqueos', () => {
    const p = plan();
    const porTipo = (tipo) => p.auditoria.filter((a) => a.datos.Tipo === tipo);
    assert.equal(porTipo('CANCELACION').length, p.tickets.filter((t) => t.datos.Estado === 'Cancelado').length);
    assert.equal(porTipo('ASIGNACION').length, p.tickets.filter((t) => t.datos.ID_Tecnico && t.datos.Origen_Asignacion !== 'TECNICO').length);
    const suspendidos = p.tickets.filter((t) => t.datos.Suspension_Tipo);
    assert.ok(suspendidos.length >= 3);
    suspendidos.forEach((t) => {
      assert.equal(t.datos.Num_Eventos, 1);
      const evento = p.auditoria.find((a) => a.id === `${t.id}_e1`);
      assert.ok(evento);
      assert.equal(evento.datos.Tipo, t.datos.Suspension_Tipo);
      assert.equal(evento.datos.Motivo_Codigo, t.datos.Suspension_Motivo);
    });
    const ids = p.auditoria.map((a) => a.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it('sin técnicos activos no se asigna a nadie y se avisa', () => {
    const p = plan({ personal: [] });
    assert.ok(p.avisos.some((a) => a.includes('No hay técnicos activos')));
    assert.equal(p.tickets.filter((t) => t.datos.ID_Tecnico).length, 0);
    assert.equal(p.tickets.filter((t) => t.datos.Estado === 'En Progreso').length, 0);
    assert.equal(p.tickets.length, 54);
  });

  it('un técnico sin cuenta de acceso no inicia tickets', () => {
    const p = plan({ personal: PERSONAL.map((t) => ({ ...t, uidAuth: undefined })) });
    assert.equal(p.tickets.filter((t) => t.datos.Estado === 'En Progreso').length, 0);
    assert.ok(p.avisos.some((a) => a.includes('aún no entraron')));
  });

  it('avisa si el día en Colombia acaba de empezar', () => {
    const p = plan({ ahora: INICIO_HOY + 90 * 60000 });
    assert.ok(p.avisos.some((a) => a.includes('menos de 3 h')));
    p.tickets.filter((t) => t.ventana === 'hoy').forEach((t) => assert.ok(t.datos.Creado_En >= INICIO_HOY && t.datos.Creado_En < INICIO_HOY + 90 * 60000));
  });

  it('es determinista con los mismos datos', () => {
    assert.deepEqual(plan(), plan());
  });

  it('el día de Colombia empieza a las 05:00 UTC', () => {
    assert.equal(inicioDelDiaColombia(AHORA), INICIO_HOY);
    assert.equal(inicioDelDiaColombia(INICIO_HOY), INICIO_HOY);
    assert.equal(inicioDelDiaColombia(INICIO_HOY - 1), INICIO_HOY - 24 * 3600000);
  });
});
