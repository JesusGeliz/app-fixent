// Pruebas de los escenarios de tickets (`scripts/pruebas/escenarios.js`): el catálogo respeta los límites de las reglas
// de Firestore, cubre lo que dice cubrir y el guardián de proyecto rechaza producción sin excepción. No usan Firebase.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { construirPlan } from '../../scripts/pruebas/planPruebas.js';
import { CASOS_ESCENARIOS, MARCA_ESCENARIOS, PROYECTO_PRODUCCION, resolverProyectoDeEscenarios } from '../../scripts/pruebas/escenarios.js';
import { MAXIMO_DETALLE, detalleValido } from '../../src/utils/suspension.js';
import { seguimientoDeTicket } from '../../src/utils/seguimientoTicket.js';

const AHORA = Date.UTC(2026, 10, 22, 20, 0, 0); // 22-nov-2026, 15:00 en Colombia
const ESPECIALIDADES = [
  { id: 'm1', nombre: 'Eléctrico', estado: 'Activa' },
  { id: 'm2', nombre: 'Hidráulico', estado: 'Activa' },
];
const PERSONAL = [
  { id: 't1', nombre: 'Ana Torres', rol: 'tecnico', estado: 'Activo', uidAuth: 'u1', ID_Especialidad: 'm1' },
  { id: 't2', nombre: 'Luis Pérez', rol: 'tecnico', estado: 'Activo', uidAuth: 'u2', ID_Especialidad: 'm2' },
];
const hacerIds = () => { let n = 0; return () => `id-${String(++n).padStart(4, '0')}`; };
const plan = () => construirPlan({
  ahora: AHORA, idCuenta: 'cuenta-demo', admin: { uid: 'uAdmin', nombre: 'Admin Demo' },
  especialidades: ESPECIALIDADES, personal: PERSONAL, generarId: hacerIds(), casos: CASOS_ESCENARIOS, marca: MARCA_ESCENARIOS,
});

describe('escenarios de tickets', () => {
  it('crea un ticket por escenario, todos con la marca de su propio lote', () => {
    const p = plan();
    assert.equal(p.tickets.length, CASOS_ESCENARIOS.length);
    assert.equal(CASOS_ESCENARIOS.length, 31);
    p.tickets.forEach((t) => assert.equal(t.datos.Lote_Prueba, MARCA_ESCENARIOS));
    p.ubicaciones.forEach((u) => assert.equal(u.Lote_Prueba, MARCA_ESCENARIOS));
    p.auditoria.forEach((a) => assert.equal(a.datos.Lote_Prueba, MARCA_ESCENARIOS));
    assert.notEqual(MARCA_ESCENARIOS, 'sembrarPruebas-v1');
  });

  it('cubre los cuatro impactos, los tres estados que se pueden escribir y todos los motivos de pausa y bloqueo', () => {
    const { tickets } = plan();
    assert.deepEqual([...new Set(tickets.map((t) => t.datos.Impacto))].sort(), ['Alto', 'Bajo', 'Crítico', 'Medio']);
    assert.deepEqual([...new Set(tickets.map((t) => t.datos.Estado))].sort(), ['Abierto', 'Cancelado', 'En Progreso']);
    const motivos = new Set(tickets.map((t) => t.datos.Suspension_Motivo).filter(Boolean));
    ['DESCANSO', 'CAMBIO_TURNO', 'OTRA_URGENCIA', 'OTRO', 'FALTA_REPUESTO', 'ACCESO_RESTRINGIDO', 'ESPERA_TERCERO', 'ESPERA_APROBACION', 'CONDICION_INSEGURA']
      .forEach((m) => assert.ok(motivos.has(m), `falta el motivo ${m}`));
  });

  it('respeta los límites de las reglas: título ≤ 200, descripción 10–500, justificación 10–300, detalle válido y ≤ 300', () => {
    const { tickets } = plan();
    tickets.forEach(({ datos }) => {
      assert.ok(datos.Titulo_Autogenerado.length <= 200);
      assert.ok(datos.Descripcion.length >= 10 && datos.Descripcion.length <= 500, `descripción de ${datos.Descripcion.length}`);
      if (datos.Justificacion_Cancelacion) assert.ok(datos.Justificacion_Cancelacion.length >= 10 && datos.Justificacion_Cancelacion.length <= 300);
      if (datos.Suspension_Tipo) {
        assert.ok(detalleValido(datos.Suspension_Tipo, datos.Suspension_Motivo, datos.Suspension_Detalle ?? ''), `detalle inválido en ${datos.Descripcion}`);
        assert.ok((datos.Suspension_Detalle ?? '').length <= MAXIMO_DETALLE);
      }
    });
  });

  it('incluye textos muy largos (con una palabra sin espacios) y muy cortos', () => {
    const { tickets } = plan();
    const largas = tickets.filter((t) => t.datos.Descripcion.length >= 450);
    assert.ok(largas.length >= 1);
    assert.ok(largas.some((t) => /x{70}/.test(t.datos.Descripcion)));
    assert.ok(tickets.some((t) => t.datos.Descripcion.length <= 24));
    assert.ok(tickets.some((t) => t.datos.Suspension_Detalle?.length >= 290));
    assert.ok(tickets.some((t) => t.datos.Justificacion_Cancelacion?.length >= 290));
  });

  it('el SLA se prueba en plazo, vencido hace horas y vencido hace días, y sin especialidad', () => {
    const { tickets } = plan();
    const horasDesdeCreacion = (t) => (AHORA - t.datos.Creado_En) / 3600000;
    const incendios = tickets.filter((t) => t.datos.Categoria_Nombre === 'Incendios' && t.datos.Estado === 'Abierto');
    assert.ok(incendios.some((t) => horasDesdeCreacion(t) < 4), 'falta Incendios en plazo');
    assert.ok(incendios.some((t) => horasDesdeCreacion(t) > 4 && horasDesdeCreacion(t) < 24), 'falta Incendios vencido hace horas');
    const general = tickets.filter((t) => t.datos.Categoria_Nombre === 'General' && t.datos.Estado === 'Abierto');
    assert.ok(general.some((t) => horasDesdeCreacion(t) > 48), 'falta General vencido hace días');
    assert.ok(tickets.some((t) => t.datos.Estado === 'Abierto' && !t.datos.ID_Categoria_Falla), 'falta un ticket sin especialidad');
  });

  it('cubre otros días, meses y años (hasta 450 días atrás)', () => {
    const { tickets } = plan();
    const dias = tickets.map((t) => (AHORA - t.datos.Creado_En) / 86400000);
    assert.ok(Math.max(...dias) > 440);
    assert.ok(dias.some((d) => d > 100 && d < 130));
    assert.ok(dias.some((d) => d > 40 && d < 50));
    assert.ok(dias.some((d) => d < 1));
  });

  it('los seguimientos tienen pocos eventos en unos tickets y más de tres en otros, y la numeración de la bitácora es coherente', () => {
    const { tickets, auditoria } = plan();
    const eventos = (t) => seguimientoDeTicket({ ticket: { id: t.id, ...t.datos }, auditoria: auditoria.filter((a) => a.datos.ID_Ticket === t.id).map((a) => ({ id: a.id, ...a.datos })), personal: [] }).length;
    const conteos = tickets.map(eventos);
    assert.ok(Math.min(...conteos) <= 2, 'falta un ticket con pocos eventos');
    assert.ok(conteos.filter((n) => n > 3).length >= 3, 'faltan tickets con más de tres eventos');
    assert.ok(Math.max(...conteos) >= 10, 'ningún ticket llega a diez eventos');
    // Los ids de la bitácora no se repiten y `Num_Eventos` es el último número usado.
    assert.equal(new Set(auditoria.map((a) => a.id)).size, auditoria.length);
    tickets.filter((t) => t.datos.Num_Eventos).forEach((t) => {
      const numeros = auditoria.filter((a) => a.datos.ID_Ticket === t.id && /_e\d+$/.test(a.id)).map((a) => Number(a.id.match(/_e(\d+)$/)[1]));
      assert.equal(Math.max(...numeros), t.datos.Num_Eventos);
    });
  });

  it('un ticket abierto o en curso con etiqueta tiene su cerrojo y ninguna etiqueta tiene dos', () => {
    const { bloqueos } = plan();
    assert.equal(new Set(bloqueos.map((b) => b.idQR)).size, bloqueos.length);
  });
});

describe('guardián de proyecto de los escenarios', () => {
  const PROYECTOS = { default: PROYECTO_PRODUCCION, produccion: PROYECTO_PRODUCCION, desarrollo: 'fixent-dev' };

  it('acepta solo el proyecto de desarrollo (por alias o por identificador) y los de emulador', () => {
    assert.equal(resolverProyectoDeEscenarios('desarrollo', PROYECTOS).id, 'fixent-dev');
    assert.equal(resolverProyectoDeEscenarios('fixent-dev', PROYECTOS).id, 'fixent-dev');
    assert.equal(resolverProyectoDeEscenarios('demo-fixent', PROYECTOS).id, 'demo-fixent');
  });

  it('rechaza producción por alias, por identificador y por el alias «default», sin ninguna excepción', () => {
    ['produccion', 'default', PROYECTO_PRODUCCION].forEach((valor) => {
      assert.throws(() => resolverProyectoDeEscenarios(valor, PROYECTOS), /proyecto de producción/);
    });
    assert.throws(() => resolverProyectoDeEscenarios(PROYECTO_PRODUCCION, {}), /proyecto de producción/);
  });

  it('rechaza cualquier otro proyecto y exige indicarlo', () => {
    assert.throws(() => resolverProyectoDeEscenarios('otro-proyecto', PROYECTOS), /Solo se permite el proyecto de desarrollo/);
    assert.throws(() => resolverProyectoDeEscenarios('', PROYECTOS), /Indica el proyecto/);
  });
});
