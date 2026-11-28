// Verificación del «plazo vencido» con servicios en campo (RD-098): una sola respuesta para la salud de Inicio, Atención,
// Estadísticas, el desempeño del equipo y el filtro de la Bandeja; las dos alertas nuevas de servicios agendados y la espera
// «desde cuándo» en lugar de «desde que se creó». Sin Firebase ni navegador. Se ejecuta con `npm run test:unidad`.
process.env.TZ = 'America/Bogota';

import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TIPO_SERVICIO_CAMPO } from '../../src/utils/servicioCampo.js';
import { plazoVencido } from '../../src/utils/puntualidad.js';
import { detallePara, evaluarSalud } from '../../src/utils/saludEmpresa.js';
import { asuntosDeAtencion } from '../../src/utils/atencionInicio.js';
import { coincideConEstado } from '../../src/utils/bandejaTickets.js';
import { desempenoEquipo } from '../../src/utils/desempenoEquipo.js';

const MIN = 60000;
const HORA = 3600000;
const PROGRAMADO = Date.UTC(2026, 10, 24, 19, 0, 0); // 2:00 p. m. en Colombia
const ts = (ms) => ({ toMillis: () => ms });
const ESPECIALIDADES = [{ id: 'esp1', nombre: 'Eléctrico', estado: 'Activa', sla_base: 4 }];

let contador = 0;
const interno = (extra = {}) => ({
  id: `i${++contador}`, Estado: 'Abierto', Impacto: 'Medio', Creado_En: ts(PROGRAMADO - 1 * HORA), ID_Categoria_Falla: 'esp1', ID_Tecnico: 't1', ...extra,
});
const visita = (extra = {}) => ({
  id: `v${++contador}`, Estado: 'Abierto', Impacto: 'Medio', Tipo: TIPO_SERVICIO_CAMPO, Cliente: 'Clínica', Direccion: 'Calle 10',
  Creado_En: ts(PROGRAMADO - 48 * HORA), Programado_Para: ts(PROGRAMADO), ID_Categoria_Falla: 'esp1', ID_Tecnico: 't1', ...extra,
});
const tecnico = (id) => ({ id, nombre: `Técnico ${id}`, rol: 'tecnico', estado: 'Activo', uidAuth: `u-${id}`, ID_Especialidad: 'esp1' });

describe('«Plazo vencido»: una sola respuesta para internos y visitas', () => {
  it('un ticket interno vence por el SLA de su especialidad; una visita, por su hora más la tolerancia', () => {
    const internoViejo = interno({ Creado_En: ts(PROGRAMADO - 6 * HORA) });
    assert.equal(plazoVencido(internoViejo, ESPECIALIDADES, PROGRAMADO, 15), true);
    assert.equal(plazoVencido(interno(), ESPECIALIDADES, PROGRAMADO, 15), false);

    const v = visita();
    assert.equal(plazoVencido(v, ESPECIALIDADES, PROGRAMADO + 15 * MIN, 15), false);
    assert.equal(plazoVencido(v, ESPECIALIDADES, PROGRAMADO + 16 * MIN, 15), true);
    assert.equal(plazoVencido(v, ESPECIALIDADES, PROGRAMADO + 16 * MIN, 30), false, 'con tolerancia de 30 aún está a tiempo');
  });

  it('una visita creada hace días no vence por el SLA de su especialidad', () => {
    const lejana = visita({ Programado_Para: ts(PROGRAMADO + 5 * 24 * HORA) });
    assert.equal(plazoVencido(lejana, ESPECIALIDADES, PROGRAMADO, 15), false);
  });

  it('sin tolerancia informada usa la de por defecto (15)', () => {
    assert.equal(plazoVencido(visita(), ESPECIALIDADES, PROGRAMADO + 16 * MIN), true);
    assert.equal(plazoVencido(visita(), ESPECIALIDADES, PROGRAMADO + 10 * MIN), false);
  });

  it('una visita que ya salió, ya inició o está cerrada no está vencida', () => {
    assert.equal(plazoVencido(visita({ En_Camino_En: ts(PROGRAMADO - 5 * MIN) }), ESPECIALIDADES, PROGRAMADO + 2 * HORA, 15), false);
    assert.equal(plazoVencido(visita({ Estado: 'En Progreso', Iniciado_En: ts(PROGRAMADO + 40 * MIN) }), ESPECIALIDADES, PROGRAMADO + 2 * HORA, 15), false);
    assert.equal(plazoVencido(visita({ Estado: 'Cerrado' }), ESPECIALIDADES, PROGRAMADO + 2 * HORA, 15), false);
  });
});

describe('Salud de la empresa con visitas', () => {
  const ahora = PROGRAMADO + 30 * MIN;

  it('una visita con la hora vencida suma a la señal de plazo; con la tolerancia a tiempo, no', () => {
    const tickets = [visita(), interno()];
    assert.equal(evaluarSalud({ tickets, especialidades: ESPECIALIDADES, ahora, umbrales: { sinAsignarMin: 60, toleranciaMin: 15 } }).senales.sla.cantidad, 1);
    assert.equal(evaluarSalud({ tickets, especialidades: ESPECIALIDADES, ahora, umbrales: { sinAsignarMin: 60, toleranciaMin: 60 } }).senales.sla.cantidad, 0);
  });

  it('sin tolerancia en los umbrales sigue funcionando con la de por defecto', () => {
    const evaluacion = evaluarSalud({ tickets: [visita()], especialidades: ESPECIALIDADES, ahora, umbrales: { sinAsignarMin: 60 } });
    assert.equal(evaluacion.senales.sla.cantidad, 1);
  });

  it('«sin técnico» de una visita cuenta desde su hora y el más antiguo se mide igual', () => {
    const sinTecnico = visita({ ID_Tecnico: null });
    const antes = evaluarSalud({ tickets: [sinTecnico], especialidades: ESPECIALIDADES, ahora: PROGRAMADO + 30 * MIN, umbrales: { sinAsignarMin: 60, toleranciaMin: 15 } });
    assert.equal(antes.senales.sinAsignar.cantidad, 0);
    const despues = evaluarSalud({ tickets: [sinTecnico], especialidades: ESPECIALIDADES, ahora: PROGRAMADO + 90 * MIN, umbrales: { sinAsignarMin: 60, toleranciaMin: 15 } });
    assert.equal(despues.senales.sinAsignar.cantidad, 1);
    assert.equal(despues.senales.sinAsignar.masAntiguoMin, 90, 'se cuentan 90 min desde la hora, no 48 h desde la creación');
  });

  it('el texto habla de plazo y no de SLA', () => {
    const evaluacion = evaluarSalud({ tickets: [visita()], especialidades: ESPECIALIDADES, ahora, umbrales: { sinAsignarMin: 60, toleranciaMin: 15 } });
    assert.equal(detallePara(evaluacion, 'es', { sinAsignarMin: 60 })[0].texto, '1 ticket tiene el plazo vencido');
    assert.equal(detallePara(evaluacion, 'en', { sinAsignarMin: 60 })[0].texto, '1 ticket is past its deadline');
  });
});

describe('Atención: servicios agendados', () => {
  const asuntos = (tickets, ahora, toleranciaMin = 15) => asuntosDeAtencion({
    tickets, especialidades: ESPECIALIDADES, personal: [tecnico('t1')], jornadaPorTecnico: new Map(), ahora, umbrales: { sinAsignarMin: 60, toleranciaMin },
  });
  const delTicket = (lista, ticket) => lista.find((a) => a.clave === `ticket:${ticket.id}`);

  it('una visita con la hora vencida y técnico es «horaVencida», con la espera medida desde su hora', () => {
    const v = visita();
    const asunto = delTicket(asuntos([v], PROGRAMADO + 45 * MIN), v);
    assert.deepEqual(asunto.motivos, ['horaVencida']);
    assert.equal(asunto.esperaMs, 45 * MIN);
  });

  it('sin técnico y pasada la espera configurada suma «sinTecnico»', () => {
    const v = visita({ ID_Tecnico: null });
    const asunto = delTicket(asuntos([v], PROGRAMADO + 90 * MIN), v);
    assert.deepEqual(asunto.motivos, ['horaVencida', 'sinTecnico']);
    assert.equal(asunto.esperaMs, 90 * MIN);
  });

  it('una visita sin técnico a menos de 24 h es «proximoSinTecnico»; a más de 24 h no es un asunto', () => {
    const cercana = visita({ ID_Tecnico: null });
    assert.deepEqual(delTicket(asuntos([cercana], PROGRAMADO - 6 * HORA), cercana).motivos, ['proximoSinTecnico']);
    const lejana = visita({ ID_Tecnico: null });
    assert.equal(delTicket(asuntos([lejana], PROGRAMADO - 25 * HORA), lejana), undefined);
  });

  it('una visita con técnico y a tiempo, o ya en camino, no es un asunto', () => {
    const aTiempo = visita();
    assert.equal(delTicket(asuntos([aTiempo], PROGRAMADO - 2 * HORA), aTiempo), undefined);
    const enCamino = visita({ En_Camino_En: ts(PROGRAMADO - 10 * MIN) });
    assert.equal(delTicket(asuntos([enCamino], PROGRAMADO + 2 * HORA), enCamino), undefined);
  });

  it('un ticket interno se comporta como antes: SLA vencido y sin técnico desde que se creó', () => {
    const viejo = interno({ Creado_En: ts(PROGRAMADO - 6 * HORA), ID_Tecnico: null });
    const asunto = delTicket(asuntos([viejo], PROGRAMADO), viejo);
    assert.deepEqual(asunto.motivos, ['sla', 'sinTecnico']);
    assert.equal(asunto.esperaMs, 6 * HORA);
  });

  it('cada motivo tiene su texto y su icono en español e inglés en la tarjeta', () => {
    const fuente = readFileSync(new URL('../../src/components/panel/inicio/TarjetaAsunto.jsx', import.meta.url), 'utf8');
    const motivos = [...fuente.matchAll(/^\s+motivos: \{([^}]*)\},$/gm)].map((coincidencia) => coincidencia[1]);
    assert.equal(motivos.length, 2, 'un bloque de motivos por idioma');
    ['sla', 'horaVencida', 'proximoSinTecnico', 'sinTecnico', 'bloqueo', 'pausa'].forEach((motivo) => {
      motivos.forEach((bloque) => assert.ok(new RegExp(`\\b${motivo}: '`).test(bloque), `${motivo} debe tener texto en cada idioma`));
      assert.ok(new RegExp(`ICONO_MOTIVO = \\{[^}]*\\b${motivo}:`).test(fuente), `${motivo} debe tener icono`);
    });
    assert.ok(motivos[0].includes("'Hora vencida sin iniciar'") && motivos[0].includes("'Servicio próximo sin técnico'"));
    assert.ok(motivos[1].includes("'Scheduled time passed, not started'") && motivos[1].includes("'Upcoming service without technician'"));
  });
});

describe('Bandeja: el filtro «Plazo vencido» cuadra con la cifra', () => {
  const ahora = PROGRAMADO + 40 * MIN;
  const tickets = [visita(), visita({ En_Camino_En: ts(PROGRAMADO) }), interno({ Creado_En: ts(PROGRAMADO - 6 * HORA) }), interno()];

  it('la lista del filtro y la cifra de la salud salen de la misma función', () => {
    const contexto = { especialidades: ESPECIALIDADES, sinAsignarMin: 60, toleranciaMin: 15 };
    const enLista = tickets.filter((t) => coincideConEstado(t, 'slaVencido', ahora, contexto)).length;
    const cifra = evaluarSalud({ tickets, especialidades: ESPECIALIDADES, ahora, umbrales: { sinAsignarMin: 60, toleranciaMin: 15 } }).senales.sla.cantidad;
    assert.equal(enLista, 2, 'la visita sin salir y el interno viejo');
    assert.equal(enLista, cifra);
  });

  it('la tolerancia de la empresa cambia el resultado igual en la lista y en la cifra', () => {
    const contexto = { especialidades: ESPECIALIDADES, sinAsignarMin: 60, toleranciaMin: 60 };
    assert.equal(tickets.filter((t) => coincideConEstado(t, 'slaVencido', ahora, contexto)).length, 1);
  });

  it('«sin técnico» de la Bandeja usa la misma espera que la salud', () => {
    const sinTecnico = visita({ ID_Tecnico: null });
    const contexto = { especialidades: ESPECIALIDADES, sinAsignarMin: 60, toleranciaMin: 15 };
    assert.equal(coincideConEstado(sinTecnico, 'sinTecnico', PROGRAMADO + 30 * MIN, contexto), false);
    assert.equal(coincideConEstado(sinTecnico, 'sinTecnico', PROGRAMADO + 60 * MIN, contexto), true);
  });
});

describe('Desempeño del equipo con visitas', () => {
  it('las alertas por técnico cuentan las visitas con la hora vencida, según la tolerancia', () => {
    const tickets = [visita({ ID_Tecnico: 't1' }), interno({ ID_Tecnico: 't1' })];
    const calcular = (toleranciaMin) => desempenoEquipo({
      tickets, personal: [tecnico('t1')], especialidades: ESPECIALIDADES, dias: 7, ahora: PROGRAMADO + 40 * MIN, toleranciaMin,
    });
    assert.equal(calcular(15).filas[0].slaVencidos, 1);
    assert.equal(calcular(15).equipo.slaVencidos, 1);
    assert.equal(calcular(60).filas[0].slaVencidos, 0);
  });
});
