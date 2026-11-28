// Verificación de las cifras de Inicio (RD-063): cada número que muestra la pantalla se compara con un conteo
// independiente hecho a mano sobre los mismos tickets. Los tickets salen del plan de datos de prueba con el que se
// siembra la cuenta de desarrollo (`scripts/pruebas/planPruebas.js`), así que las pruebas cubren los mismos casos
// que el Director ve en pantalla. No usan Firebase. Se ejecutan con `npm run test:unidad`.
process.env.TZ = 'America/Bogota';

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { construirPlan } from '../../scripts/pruebas/planPruebas.js';
import { cargaPorTecnico, estaAbierto, minutosMediosDeResolucion, resumenDelDia } from '../../src/utils/metricasTickets.js';
import { evaluarSalud } from '../../src/utils/saludEmpresa.js';
import { coincideConEstado } from '../../src/utils/bandejaTickets.js';
import { lecturaTendencia, tendencia } from '../../src/utils/tendenciaInicio.js';
import { novedadesEnVentana } from '../../src/utils/novedadesInicio.js';

const HORA = 3600000;
const DIA = 24 * HORA;
// 22-nov-2026, 15:00 en Colombia (20:00 UTC). Medianoche de Colombia = 05:00 UTC.
const AHORA = Date.UTC(2026, 10, 22, 20, 0, 0);
const INICIO_HOY = Date.UTC(2026, 10, 22, 5, 0, 0);
const INICIO_AYER = INICIO_HOY - DIA;
const SIN_ASIGNAR_MIN = 30;

const ESPECIALIDADES = [
  { id: 'm1', nombre: 'Eléctrico', estado: 'Activa', sla_base: 4 },
  { id: 'm2', nombre: 'Hidráulico', estado: 'Activa', sla_base: 8 },
  { id: 'm3', nombre: 'HVAC', estado: 'Activa', sla_base: 24 },
];
const PERSONAL = [
  { id: 't1', nombre: 'Ana Torres', rol: 'tecnico', estado: 'Activo', uidAuth: 'u1', ID_Especialidad: 'm1' },
  { id: 't2', nombre: 'Luis Pérez', rol: 'tecnico', estado: 'Activo', uidAuth: 'u2', ID_Especialidades: ['m2', 'm3'], ID_Especialidad: 'm2' },
  { id: 't3', nombre: 'Rosa Medina', rol: 'tecnico', estado: 'Activo', uidAuth: 'u3', ID_Especialidades: ['m1', 'm3'], ID_Especialidad: 'm1' },
  { id: 't4', nombre: 'Marta Ríos', rol: 'tecnico', estado: 'Inactivo', uidAuth: 'u4', ID_Especialidad: 'm2' },
];

let contador = 0;
const plan = construirPlan({
  ahora: AHORA, idCuenta: 'cuenta-demo', nombreEmpresa: 'Empresa Demo', admin: { uid: 'uAdmin', nombre: 'Admin Demo' },
  especialidades: ESPECIALIDADES, personal: PERSONAL, generarId: () => `id-${String(++contador).padStart(4, '0')}`,
});
// Los tickets tal como los entrega Firestore al Panel: el documento más su id.
const TICKETS = plan.tickets.map((t) => ({ id: t.id, ...t.datos }));
const ms = (valor) => (typeof valor === 'number' ? valor : (valor?.toMillis?.() ?? 0));
const ESPECIALIDADES_TODAS = [...ESPECIALIDADES, ...plan.especialidadesNuevas.map((e) => ({ ...e, sla_base: 4 }))];

describe('el conjunto de prueba es útil', () => {
  it('trae tickets de hoy y de ayer en varios estados', () => {
    const hoy = TICKETS.filter((t) => ms(t.Creado_En) >= INICIO_HOY);
    const ayer = TICKETS.filter((t) => ms(t.Creado_En) >= INICIO_AYER && ms(t.Creado_En) < INICIO_HOY);
    assert.ok(hoy.length >= 10, `hoy: ${hoy.length}`);
    assert.ok(ayer.length >= 5, `ayer: ${ayer.length}`);
    assert.ok(new Set(TICKETS.map((t) => t.Estado)).size >= 3);
  });
});

describe('cifras del día (Abiertos, En progreso, Cerrados, Resolución media)', () => {
  it('«hoy»: Abiertos y En progreso son el conteo directo por estado; Cerrados, lo cerrado desde las 00:00', () => {
    const r = resumenDelDia(TICKETS, 'hoy', AHORA);
    assert.equal(r.abiertos, TICKETS.filter((t) => t.Estado === 'Abierto').length);
    assert.equal(r.enProgreso, TICKETS.filter((t) => t.Estado === 'En Progreso').length);
    assert.equal(r.cerrados, TICKETS.filter((t) => t.Estado === 'Cerrado' && ms(t.Cerrado_En) >= INICIO_HOY && ms(t.Cerrado_En) < INICIO_HOY + DIA).length);
  });

  it('«ayer»: Abiertos es lo que seguía esperando técnico durante ese día y En progreso, lo que se estaba trabajando', () => {
    const r = resumenDelDia(TICKETS, 'ayer', AHORA);
    // Esperaba ayer: nació antes de que terminara ayer y no había sido iniciado, cancelado ni cerrado antes de que ayer empezara.
    const esperabaAyer = (t) => {
      const creado = ms(t.Creado_En);
      const salidas = [t.Iniciado_En, t.Cancelado_En, t.Cerrado_En].map(ms).filter((m) => m > 0);
      const salio = t.Estado === 'Abierto' ? Infinity : (salidas.length ? Math.min(...salidas) : 0);
      return creado > 0 && creado < INICIO_HOY && salio > INICIO_AYER;
    };
    // Se trabajaba ayer: se inició antes de que terminara ayer y no se había cerrado antes de que ayer empezara.
    const trabajabaseAyer = (t) => {
      const iniciado = ms(t.Iniciado_En);
      const termino = t.Estado === 'En Progreso' ? Infinity : (t.Estado === 'Cerrado' ? ms(t.Cerrado_En) : 0);
      return iniciado > 0 && iniciado < INICIO_HOY && termino > INICIO_AYER;
    };
    assert.equal(r.abiertos, TICKETS.filter(esperabaAyer).length);
    assert.equal(r.enProgreso, TICKETS.filter(trabajabaseAyer).length);
    assert.equal(r.cerrados, TICKETS.filter((t) => t.Estado === 'Cerrado' && ms(t.Cerrado_En) >= INICIO_AYER && ms(t.Cerrado_En) < INICIO_HOY).length);
  });

  it('Resolución media es el promedio real de creación a cierre de lo cerrado ese día (o null si no hubo cierres)', () => {
    const cerradosHoy = TICKETS.filter((t) => t.Estado === 'Cerrado' && ms(t.Cerrado_En) >= INICIO_HOY && ms(t.Cerrado_En) < INICIO_HOY + DIA);
    const esperado = cerradosHoy.length ? cerradosHoy.reduce((suma, t) => suma + (ms(t.Cerrado_En) - ms(t.Creado_En)) / 60000, 0) / cerradosHoy.length : null;
    const real = resumenDelDia(TICKETS, 'hoy', AHORA).minutosResolucion;
    if (esperado === null) assert.equal(real, null); else assert.ok(Math.abs(real - esperado) < 1e-6);
    assert.equal(minutosMediosDeResolucion([]), null);
  });
});

describe('tarjetas hacia la Bandeja: la cifra y la lista salen del mismo criterio', () => {
  it('cada estado de la Bandeja devuelve exactamente la cantidad que muestra su cifra', () => {
    const r = resumenDelDia(TICKETS, 'hoy', AHORA);
    const cuenta = (estado) => TICKETS.filter((t) => coincideConEstado(t, estado, AHORA, { especialidades: ESPECIALIDADES_TODAS, sinAsignarMin: SIN_ASIGNAR_MIN })).length;
    assert.equal(cuenta('abiertos'), r.abiertos);
    assert.equal(cuenta('enprogreso'), r.enProgreso);
    assert.equal(cuenta('cerradosHoy'), r.cerrados);
  });
});

describe('motivos de salud del saludo (chips)', () => {
  const evaluacion = evaluarSalud({ tickets: TICKETS, especialidades: ESPECIALIDADES_TODAS, ahora: AHORA, umbrales: { sinAsignarMin: SIN_ASIGNAR_MIN } });
  const contexto = { especialidades: ESPECIALIDADES_TODAS, sinAsignarMin: SIN_ASIGNAR_MIN };

  // El reloj se detiene mientras haya un bloqueo justificado de un tercero (RD-110): a la hora límite se le suma lo que lleva el bloqueo.
  const DETIENEN = ['ESPERA_TERCERO', 'FALTA_REPUESTO', 'ACCESO_RESTRINGIDO', 'ESPERA_APROBACION'];
  const detenidoAhora = (t) => (t.Suspension_Tipo === 'BLOQUEO' && DETIENEN.includes(t.Suspension_Motivo) ? Math.max(0, AHORA - ms(t.Suspension_Desde)) : 0);

  it('SLA vencido: abiertos cuya hora límite (creación + horas de su especialidad + tiempo detenido por un tercero) ya pasó', () => {
    const esperado = TICKETS.filter((t) => {
      if (!estaAbierto(t)) return false;
      const especialidad = ESPECIALIDADES_TODAS.find((e) => e.id === t.ID_Categoria_Falla);
      return Boolean(especialidad) && ms(t.Creado_En) + especialidad.sla_base * HORA + detenidoAhora(t) < AHORA;
    }).length;
    const sinDescontar = TICKETS.filter((t) => {
      if (!estaAbierto(t)) return false;
      const especialidad = ESPECIALIDADES_TODAS.find((e) => e.id === t.ID_Categoria_Falla);
      return Boolean(especialidad) && ms(t.Creado_En) + especialidad.sla_base * HORA < AHORA;
    }).length;
    assert.ok(sinDescontar > esperado, 'el conjunto debe traer un bloqueo de tercero que evita un vencimiento, para probar el descuento');
    assert.equal(evaluacion.senales.sla.cantidad, esperado);
    assert.equal(TICKETS.filter((t) => coincideConEstado(t, 'slaVencido', AHORA, contexto)).length, esperado);
  });

  it('Esperando técnico: abiertos sin técnico con al menos el tiempo configurado', () => {
    const esperado = TICKETS.filter((t) => estaAbierto(t) && !t.ID_Tecnico && AHORA - ms(t.Creado_En) >= SIN_ASIGNAR_MIN * 60000).length;
    assert.equal(evaluacion.senales.sinAsignar.cantidad, esperado);
    assert.equal(TICKETS.filter((t) => coincideConEstado(t, 'sinTecnico', AHORA, contexto)).length, esperado);
  });

  it('Bloqueados: abiertos detenidos por un bloqueo (una pausa no cuenta)', () => {
    const esperado = TICKETS.filter((t) => estaAbierto(t) && t.Suspension_Tipo === 'BLOQUEO').length;
    assert.equal(evaluacion.senales.bloqueadas.cantidad, esperado);
    assert.equal(TICKETS.filter((t) => coincideConEstado(t, 'bloqueados', AHORA, contexto)).length, esperado);
    assert.ok(TICKETS.some((t) => t.Suspension_Tipo === 'PAUSA'), 'el conjunto debe traer pausas para comprobar que no cuentan');
  });
});

describe('Tendencia', () => {
  const datos = tendencia(TICKETS, 'hoy', AHORA);

  it('Recibidos y Cerrados del día suman las barras y coinciden con el conteo directo', () => {
    const recibidos = TICKETS.filter((t) => ms(t.Creado_En) >= INICIO_HOY && ms(t.Creado_En) < INICIO_HOY + DIA);
    const cerrados = TICKETS.filter((t) => t.Estado === 'Cerrado' && ms(t.Cerrado_En) >= INICIO_HOY && ms(t.Cerrado_En) < INICIO_HOY + DIA);
    assert.equal(datos.recibidos, recibidos.length);
    assert.equal(datos.cerrados, cerrados.length);
    assert.equal(datos.puntos.reduce((s, p) => s + p.recibidos, 0), recibidos.length);
    assert.equal(datos.abiertosDeLosQueEntraron, recibidos.filter((t) => t.Estado === 'Abierto' || t.Estado === 'En Progreso').length);
  });

  it('cada barra cuenta los reportes de su hora', () => {
    datos.puntos.forEach((punto, hora) => {
      const esperado = TICKETS.filter((t) => ms(t.Creado_En) >= INICIO_HOY + hora * HORA && ms(t.Creado_En) < INICIO_HOY + (hora + 1) * HORA).length;
      assert.equal(punto.recibidos, esperado, `hora ${hora}`);
    });
  });

  it('«hoy» solo se dibuja hasta la hora actual (15:00 → 16 barras; de madrugada, mínimo 8) y «ayer» tiene las 24', () => {
    assert.equal(datos.horasVisibles, 16);
    assert.equal(tendencia(TICKETS, 'hoy', INICIO_HOY + 30 * 60000).horasVisibles, 8);
    assert.equal(tendencia(TICKETS, 'ayer', AHORA).horasVisibles, 24);
  });

  it('la línea de alcance dice de cuántos tickets recibidos, cuántos aún no se cierran, con singular y plural correctos', () => {
    const l = (recibidos, pendientes, cerrados = 0, dia = 'hoy', idioma = 'es') => lecturaTendencia({ recibidos, cerrados, abiertosDeLosQueEntraron: pendientes }, dia, idioma);
    assert.equal(l(20, 18), 'De los 20 tickets recibidos en este periodo, 18 aún no se cierran');
    assert.equal(l(20, 1), 'De los 20 tickets recibidos en este periodo, 1 aún no se cierra');
    assert.equal(l(5, 5), 'Los 5 tickets recibidos en este periodo aún no se cierran');
    assert.equal(l(5, 0), 'Los 5 tickets recibidos en este periodo ya se cerraron');
    assert.equal(l(1, 1), 'El único ticket recibido en este periodo aún no se cierra');
    assert.equal(l(1, 0), 'El único ticket recibido en este periodo ya se cerró');
    assert.equal(l(0, 0, 3), 'No han entrado tickets nuevos');
    assert.equal(l(0, 0, 3, 'ayer'), 'No entraron tickets nuevos');
    assert.equal(l(20, 18, 0, 'hoy', 'en'), 'Of the 20 tickets received in this period, 18 are not closed yet');
    assert.equal(l(20, 1, 0, 'hoy', 'en'), 'Of the 20 tickets received in this period, 1 is not closed yet');
    assert.equal(l(5, 0, 0, 'hoy', 'en'), 'All 5 tickets received in this period have been closed');
    // La palabra «abiertos» queda para la tarjeta de cifras: la línea no la usa.
    assert.ok(!/abiert/i.test(l(20, 18)));
    // Con los datos reales de la prueba, la frase menciona las cifras del conteo directo.
    const frase = lecturaTendencia(datos, 'hoy', 'es');
    assert.ok(frase.includes(String(datos.recibidos)) || datos.recibidos <= 1, frase);
  });
});

describe('Novedades y Equipo', () => {
  it('el total de «Ver todo» es el número de tickets con alguna novedad en el día', () => {
    const { total } = novedadesEnVentana(TICKETS, { desde: INICIO_HOY, hasta: AHORA }, 3);
    const marcas = (t) => [t.Creado_En, t.Iniciado_En, t.Estado === 'Cerrado' ? t.Cerrado_En : 0, t.ID_Tecnico ? t.Asignado_En : 0, t.Cancelado_En, t.Suspension_Tipo ? t.Suspension_Desde : 0].map(ms);
    const esperado = TICKETS.filter((t) => marcas(t).some((m) => m >= INICIO_HOY && m <= AHORA)).length;
    assert.equal(total, esperado);
  });

  it('la carga de cada técnico son sus tickets abiertos o en progreso; la suma coincide con los asignados', () => {
    const carga = cargaPorTecnico(TICKETS, PERSONAL, 'hoy', AHORA);
    carga.forEach((c) => {
      const esperado = TICKETS.filter((t) => t.ID_Tecnico === c.id && (t.Estado === 'Abierto' || t.Estado === 'En Progreso')).length;
      assert.equal(c.abiertos, esperado, c.nombre);
    });
    assert.equal(carga.length, PERSONAL.filter((p) => p.estado === 'Activo').length);
  });
});
