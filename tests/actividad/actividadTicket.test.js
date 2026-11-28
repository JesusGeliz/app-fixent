// Verificación de Actividad y del Seguimiento del ticket (RD-064): qué pasó, en qué ticket, quién y el motivo tal
// como lo escribió la persona; las opciones fijas de pausa y bloqueo con tono profesional; y el orden de la lista.
// Datos construidos a mano con marcas de tiempo numéricas. No usan Firebase. Se ejecutan con `npm run test:unidad`.
process.env.TZ = 'America/Bogota';

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MOTIVOS_POR_TIPO, motivoLegible, resumenSuspension, tituloSuspension } from '../../src/utils/suspension.js';
import { enriquecerEventoDeTicket, lineaDeTiempo, nombreDePersonal } from '../../src/utils/actividadInicio.js';
import { seguimientoDeTicket } from '../../src/utils/seguimientoTicket.js';
import { motivoDeEvento, quienDeEvento, textoDeEvento } from '../../src/components/panel/inicio/eventos.js';

const HORA = 3600000;
const AHORA = Date.UTC(2026, 10, 24, 20, 0, 0);
const PERSONAL = [{ uidAuth: 'uAna', nombre: 'Ana Torres' }, { uidAuth: 'uAdmin', nombre: 'Admin Demo' }];

const ticket = (extra = {}) => ({
  id: 'k1', Estado: 'En Progreso', Creado_En: AHORA - 6 * HORA, Reportante_Nombre: 'Marta Ríos',
  ID_Tecnico: 't1', Tecnico_Nombre: 'Ana Torres', Asignado_En: AHORA - 5 * HORA, Asignado_Por: 'uAdmin', Origen_Asignacion: 'MANUAL',
  Iniciado_En: AHORA - 4 * HORA, Iniciado_Por: 'uAna', ...extra,
});

describe('Títulos de pausas y bloqueos', () => {
  it('cada motivo fijo tiene un título profesional en español e inglés', () => {
    for (const tipo of ['PAUSA', 'BLOQUEO']) {
      for (const codigo of MOTIVOS_POR_TIPO[tipo]) {
        for (const idioma of ['es', 'en']) {
          const titulo = tituloSuspension(tipo, codigo, idioma);
          assert.ok(titulo && !titulo.includes('·'), `${tipo}/${codigo}/${idioma} sin título propio: «${titulo}»`);
        }
      }
    }
  });

  it('reescribe las pausas sin primera persona', () => {
    assert.equal(tituloSuspension('PAUSA', 'DESCANSO'), 'Pausa por descanso');
    assert.equal(tituloSuspension('PAUSA', 'OTRA_URGENCIA'), 'Pausa por atender otra urgencia');
    assert.equal(tituloSuspension('BLOQUEO', 'FALTA_REPUESTO'), 'Bloqueo por falta de repuesto o material');
    assert.equal(motivoLegible('OTRA_URGENCIA'), 'Atención de otra urgencia');
    assert.equal(resumenSuspension({ Suspension_Tipo: 'PAUSA', Suspension_Motivo: 'OTRA_URGENCIA' }), 'Pausada · Atención de otra urgencia');
  });

  it('sin código o con un código desconocido no inventa texto', () => {
    assert.equal(tituloSuspension('PAUSA', null), 'Pausa');
    assert.equal(tituloSuspension('BLOQUEO', undefined, 'en'), 'Block');
    assert.equal(tituloSuspension('PAUSA', 'NUEVO_CODIGO'), 'Pausa · NUEVO_CODIGO');
  });
});

describe('Cada novedad dice qué pasó, quién y el motivo', () => {
  const bloqueado = ticket({
    Suspension_Tipo: 'BLOQUEO', Suspension_Motivo: 'FALTA_REPUESTO', Suspension_Detalle: 'Falta la válvula de 1/2 pulgada; el proveedor entrega mañana',
    Suspension_Desde: AHORA - HORA, Suspension_Por: 'uAna',
  });
  const eventos = lineaDeTiempo({ tickets: [bloqueado], auditoria: null, desde: 0, hasta: AHORA, personal: PERSONAL });
  const deTipo = (tipo) => eventos.find((e) => e.tipo === tipo);

  it('el bloqueo trae el título profesional, quién lo reportó y el texto del técnico sin tocarlo', () => {
    const e = deTipo('BLOQUEO');
    assert.equal(textoDeEvento(e, 'es'), 'Ticket bloqueado: falta repuesto o material');
    assert.equal(quienDeEvento(e, 'es'), 'Por Ana Torres');
    assert.equal(motivoDeEvento(e), 'Falta la válvula de 1/2 pulgada; el proveedor entrega mañana');
  });

  it('la asignación manual dice quién asignó; el reporte nuevo, quién lo reportó', () => {
    assert.equal(textoDeEvento(deTipo('ASIGNADO'), 'es'), 'Ticket asignado a Ana Torres');
    assert.equal(quienDeEvento(deTipo('ASIGNADO'), 'es'), 'Por Admin Demo');
    assert.equal(textoDeEvento(deTipo('NUEVO'), 'es'), 'Ticket creado');
    assert.equal(quienDeEvento(deTipo('NUEVO'), 'es'), 'Reportado por Marta Ríos');
  });

  it('quien empezó a trabajar va en el título y no se repite como «Por»', () => {
    const e = deTipo('INICIADO');
    assert.equal(textoDeEvento(e, 'es'), 'Ticket iniciado por Ana Torres');
    assert.equal(quienDeEvento(e, 'es'), null);
  });

  it('un reporte sin nombre es anónimo; una asignación automática lo dice; tomar un ticket va en el título', () => {
    const anonimo = enriquecerEventoDeTicket({ tipo: 'NUEVO', ticket: ticket({ Reportante_Nombre: '' }) }, nombreDePersonal(PERSONAL));
    assert.equal(quienDeEvento(anonimo, 'es'), 'Anónimo (QR público)');
    const auto = enriquecerEventoDeTicket({ tipo: 'ASIGNADO', ticket: ticket({ Origen_Asignacion: 'AUTO' }) }, nombreDePersonal(PERSONAL));
    assert.equal(quienDeEvento(auto, 'es'), 'Automático');
    const tomado = enriquecerEventoDeTicket({ tipo: 'ASIGNADO', ticket: ticket({ Origen_Asignacion: 'TECNICO' }) }, nombreDePersonal(PERSONAL));
    assert.equal(textoDeEvento(tomado, 'es'), 'Ticket tomado por Ana Torres');
    assert.equal(quienDeEvento(tomado, 'es'), null);
  });

  it('la cancelación muestra la justificación escrita; una pausa de descanso sin detalle no inventa motivo', () => {
    const cancelado = lineaDeTiempo({
      tickets: [ticket({ Estado: 'Cancelado', Cancelado_En: AHORA - HORA, Cancelado_Por: 'uAdmin', Justificacion_Cancelacion: 'Duplicado del reporte anterior' })],
      auditoria: null, desde: 0, hasta: AHORA, personal: PERSONAL,
    }).find((e) => e.tipo === 'CANCELADO');
    assert.equal(textoDeEvento(cancelado, 'es'), 'Ticket cancelado');
    assert.equal(motivoDeEvento(cancelado), 'Duplicado del reporte anterior');
    assert.equal(quienDeEvento(cancelado, 'es'), 'Por Admin Demo');
    const pausa = lineaDeTiempo({
      tickets: [ticket({ Suspension_Tipo: 'PAUSA', Suspension_Motivo: 'DESCANSO', Suspension_Desde: AHORA - HORA, Suspension_Por: 'uAna' })],
      auditoria: null, desde: 0, hasta: AHORA, personal: PERSONAL,
    }).find((e) => e.tipo === 'PAUSA');
    assert.equal(textoDeEvento(pausa, 'es'), 'Ticket pausado: descanso o alimentación');
    assert.equal(motivoDeEvento(pausa), null);
  });

  it('una novedad de la bitácora con el motivo guardado en la auditoría usa ese motivo, no el actual del ticket', () => {
    const auditoria = [{ id: 'a1', ID_Ticket: 'k1', Tipo: 'PAUSA', Creado_En: AHORA - 2 * HORA, Motivo_Codigo: 'CAMBIO_TURNO', Detalle: 'Entrega a Luis', Origen: 'MANUAL', Actor_Nombre: 'Ana Torres' }];
    const e = lineaDeTiempo({ tickets: [ticket({ Suspension_Tipo: 'BLOQUEO', Suspension_Motivo: 'FALTA_REPUESTO', Suspension_Desde: AHORA - HORA })], auditoria, desde: 0, hasta: AHORA, personal: PERSONAL })
      .find((x) => x.tipo === 'PAUSA');
    assert.equal(textoDeEvento(e, 'es'), 'Ticket pausado: cambio de turno');
    assert.equal(motivoDeEvento(e), 'Entrega a Luis');
  });

  it('en inglés los impactos y los títulos también se traducen', () => {
    assert.equal(textoDeEvento({ tipo: 'IMPACTO', impactoAnterior: 'Medio', impactoNuevo: 'Crítico' }, 'en'), 'Impact: Medium → Critical');
    assert.equal(textoDeEvento({ tipo: 'PAUSA', motivoCodigo: 'DESCANSO' }, 'en'), 'Ticket paused: break or meal');
  });
});

describe('Títulos de Novedades (con quién lo hizo)', () => {
  const nombreDe = nombreDePersonal(PERSONAL);
  it('creado, asignado, iniciado y pausado dicen «Ticket …» y la persona cuando se sabe', () => {
    const k = ticket({ Suspension_Tipo: 'PAUSA', Suspension_Motivo: 'DESCANSO', Suspension_Desde: AHORA - HORA, Suspension_Por: 'uAna' });
    const deTipo = (tipo) => enriquecerEventoDeTicket({ tipo, ticket: k }, nombreDe);
    assert.equal(textoDeEvento(deTipo('NUEVO'), 'es', { conActor: true }), 'Ticket creado por Marta Ríos');
    assert.equal(textoDeEvento(deTipo('ASIGNADO'), 'es', { conActor: true }), 'Ticket asignado a Ana Torres');
    assert.equal(textoDeEvento(deTipo('INICIADO'), 'es', { conActor: true }), 'Ticket iniciado por Ana Torres');
    assert.equal(textoDeEvento(deTipo('PAUSA'), 'es', { conActor: true }), 'Ticket pausado por Ana Torres');
  });

  it('sin dato de quién no se inventa persona: el cierre sin «Cerrado_Por» queda «Ticket cerrado»', () => {
    const cerrado = enriquecerEventoDeTicket({ tipo: 'CERRADO', ticket: ticket({ Estado: 'Cerrado', Cerrado_En: AHORA - HORA }) }, nombreDe);
    assert.equal(textoDeEvento(cerrado, 'es', { conActor: true }), 'Ticket cerrado');
    const conAutor = enriquecerEventoDeTicket({ tipo: 'CERRADO', ticket: ticket({ Estado: 'Cerrado', Cerrado_En: AHORA - HORA, Cerrado_Por: 'uAna' }) }, nombreDe);
    assert.equal(textoDeEvento(conAutor, 'es', { conActor: true }), 'Ticket cerrado por Ana Torres');
    assert.equal(textoDeEvento(conAutor, 'es'), 'Ticket cerrado');
  });

  it('en inglés mantiene el mismo patrón', () => {
    assert.equal(textoDeEvento({ tipo: 'NUEVO', actor: 'Marta' }, 'en', { conActor: true }), 'Ticket created by Marta');
    assert.equal(textoDeEvento({ tipo: 'ASIGNADO', tecnicoNuevo: 'Ana' }, 'en'), 'Ticket assigned to Ana');
  });
});

describe('Orden de la línea de tiempo', () => {
  const tickets = [ticket({ id: 'a', Creado_En: AHORA - 5 * HORA }), ticket({ id: 'b', Creado_En: AHORA - 3 * HORA, Asignado_En: null, ID_Tecnico: null, Iniciado_En: null })];

  it('por defecto lo más reciente primero y con «antiguo» exactamente al revés', () => {
    const base = { tickets, auditoria: null, desde: 0, hasta: AHORA, personal: PERSONAL };
    const reciente = lineaDeTiempo(base);
    const antiguo = lineaDeTiempo({ ...base, orden: 'antiguo' });
    assert.ok(reciente.length >= 4);
    for (let i = 1; i < reciente.length; i += 1) assert.ok(reciente[i - 1].ts >= reciente[i].ts, 'la lista por defecto no baja de más reciente a más antiguo');
    assert.deepEqual(antiguo.map((e) => e.clave), reciente.map((e) => e.clave).reverse());
  });

  it('en un empate de hora, lo más avanzado del ticket va primero (asignado antes que reportado)', () => {
    const [primero, segundo] = lineaDeTiempo({ tickets: [ticket({ id: 'c', Asignado_En: AHORA - 6 * HORA, Iniciado_En: null })], auditoria: null, desde: 0, hasta: AHORA, personal: PERSONAL });
    assert.equal(primero.tipo, 'ASIGNADO');
    assert.equal(segundo.tipo, 'NUEVO');
  });
});

describe('Seguimiento de un ticket', () => {
  const k = ticket({ Suspension_Tipo: 'PAUSA', Suspension_Motivo: 'DESCANSO', Suspension_Desde: AHORA - HORA, Suspension_Por: 'uAna' });
  const lista = seguimientoDeTicket({ ticket: k, auditoria: null, personal: PERSONAL });

  it('va de lo más reciente a lo más antiguo y usa el mismo vocabulario que Actividad', () => {
    assert.deepEqual(lista.map((e) => e.tipo), ['PAUSA', 'INICIADO', 'ASIGNADO', 'NUEVO']);
    assert.equal(textoDeEvento(lista[0], 'es'), 'Ticket pausado: descanso o alimentación');
    assert.equal(quienDeEvento(lista[2], 'es'), 'Por Admin Demo');
  });
});
