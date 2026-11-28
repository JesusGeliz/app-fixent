// Verificación de la señal «servicio próximo sin técnico» en la salud de Inicio (RD-102): la frase de salud, el chip de Inicio,
// la tarjeta de Atención y el filtro de la Bandeja salen de la misma función, así que la cifra y la lista siempre coinciden.
// Sin Firebase ni navegador. Se ejecuta con `npm run test:unidad`.
process.env.TZ = 'America/Bogota';

import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TIPO_SERVICIO_CAMPO } from '../../src/utils/servicioCampo.js';
import { detallePara, evaluarSalud, frasePara } from '../../src/utils/saludEmpresa.js';
import { asuntosDeAtencion } from '../../src/utils/atencionInicio.js';
import { ESTADOS_BANDEJA, coincideConEstado } from '../../src/utils/bandejaTickets.js';

const MIN = 60000;
const HORA = 3600000;
const PROGRAMADO = Date.UTC(2026, 10, 24, 19, 0, 0); // 2:00 p. m. en Colombia
const ts = (ms) => ({ toMillis: () => ms });
const ESPECIALIDADES = [{ id: 'esp1', nombre: 'Eléctrico', estado: 'Activa', sla_base: 4 }];
const UMBRALES = { sinAsignarMin: 60, toleranciaMin: 15 };

let contador = 0;
const interno = (extra = {}) => ({
  id: `i${++contador}`, Estado: 'Abierto', Impacto: 'Medio', Creado_En: ts(PROGRAMADO - 10 * HORA), ID_Categoria_Falla: 'esp1', ID_Tecnico: null, ...extra,
});
const visita = (extra = {}) => ({
  id: `v${++contador}`, Estado: 'Abierto', Impacto: 'Medio', Tipo: TIPO_SERVICIO_CAMPO, Cliente: 'Clínica', Direccion: 'Calle 10',
  Creado_En: ts(PROGRAMADO - 48 * HORA), Programado_Para: ts(PROGRAMADO), ID_Categoria_Falla: 'esp1', ID_Tecnico: null, ...extra,
});
const salud = (tickets, ahora, umbrales = UMBRALES) => evaluarSalud({ tickets, especialidades: ESPECIALIDADES, ahora, umbrales });

describe('Salud: servicios próximos sin técnico', () => {
  it('un servicio sin técnico a menos de 24 horas cuenta; con técnico, a más de 24 horas o ya en camino no', () => {
    const ahora = PROGRAMADO - 2 * HORA;
    assert.equal(salud([visita()], ahora).senales.proximosSinTecnico.cantidad, 1);
    assert.equal(salud([visita({ ID_Tecnico: 't1' })], ahora).senales.proximosSinTecnico.cantidad, 0);
    assert.equal(salud([visita()], PROGRAMADO - 25 * HORA).senales.proximosSinTecnico.cantidad, 0);
    assert.equal(salud([visita({ En_Camino_En: ts(PROGRAMADO - 30 * MIN) })], ahora).senales.proximosSinTecnico.cantidad, 1, 'sin técnico asignado sigue sin técnico');
  });

  it('un servicio sin hora y un ticket interno no cuentan', () => {
    const ahora = PROGRAMADO - 2 * HORA;
    assert.equal(salud([visita({ Programado_Para: null })], ahora).senales.proximosSinTecnico.cantidad, 0);
    assert.equal(salud([interno()], ahora).senales.proximosSinTecnico.cantidad, 0);
  });

  it('un servicio cerrado o cancelado no cuenta', () => {
    const ahora = PROGRAMADO - 2 * HORA;
    assert.equal(salud([visita({ Estado: 'Cerrado' }), visita({ Estado: 'Cancelado' })], ahora).senales.proximosSinTecnico.cantidad, 0);
  });

  it('pasada la tolerancia deja de ser «próximo» y lo cubre el plazo vencido: nunca cuenta dos veces como próximo', () => {
    const v = visita();
    assert.equal(salud([v], PROGRAMADO + 10 * MIN).senales.proximosSinTecnico.cantidad, 1);
    const tarde = salud([v], PROGRAMADO + 20 * MIN);
    assert.equal(tarde.senales.proximosSinTecnico.cantidad, 0);
    assert.equal(tarde.senales.sla.cantidad, 1);
  });

  it('antes de la señal una empresa con solo este servicio salía «en orden»; ahora pide atención', () => {
    const evaluacion = salud([visita()], PROGRAMADO - 2 * HORA);
    assert.equal(evaluacion.estado, 'atencion');
    assert.equal(evaluacion.puntaje, 1);
    assert.equal(frasePara(evaluacion, 'es'), 'Tu operación necesita atención');
  });

  it('con tres o más servicios próximos sin técnico la señal es grave y suma al puntaje como las demás', () => {
    const tickets = [visita(), visita(), visita()];
    const evaluacion = salud(tickets, PROGRAMADO - 2 * HORA);
    assert.equal(evaluacion.senales.proximosSinTecnico.gravedad, 2);
    assert.equal(evaluacion.estado, 'atencion');
    const conOtra = salud([...tickets, interno({ Creado_En: ts(PROGRAMADO - 20 * HORA) })], PROGRAMADO - 2 * HORA);
    assert.equal(conOtra.senales.sla.cantidad, 1);
    assert.equal(conOtra.estado, 'riesgo', '2 de esta señal + 1 de plazo = 3');
  });

  it('una empresa sin servicios en campo no cambia: el resultado es el de antes', () => {
    const tickets = [interno(), interno({ ID_Tecnico: 't1' })];
    const evaluacion = salud(tickets, PROGRAMADO);
    assert.equal(evaluacion.senales.proximosSinTecnico.cantidad, 0);
    assert.equal(evaluacion.senales.proximosSinTecnico.gravedad, 0);
  });

  it('el detalle de la frase lo dice en español e inglés, en singular y en plural', () => {
    const uno = salud([visita()], PROGRAMADO - 2 * HORA);
    const dos = salud([visita(), visita()], PROGRAMADO - 2 * HORA);
    const texto = (evaluacion, idioma) => detallePara(evaluacion, idioma, UMBRALES).find((p) => p.clave === 'proximosSinTecnico').texto;
    assert.equal(texto(uno, 'es'), '1 servicio próximo no tiene técnico asignado');
    assert.equal(texto(dos, 'es'), '2 servicios próximos no tienen técnico asignado');
    assert.equal(texto(uno, 'en'), '1 upcoming service has no assigned technician');
    assert.equal(texto(dos, 'en'), '2 upcoming services have no assigned technician');
  });

  it('sin la señal el detalle sigue diciendo que todo está bien', () => {
    const evaluacion = salud([visita({ ID_Tecnico: 't1' })], PROGRAMADO - 2 * HORA);
    assert.equal(detallePara(evaluacion, 'es', UMBRALES)[0].clave, 'todoBien');
  });
});

describe('Una sola respuesta: salud, Atención y Bandeja', () => {
  const ahora = PROGRAMADO - 3 * HORA;
  const tickets = [
    visita(), visita(), visita({ ID_Tecnico: 't1' }),
    visita({ Programado_Para: ts(PROGRAMADO + 40 * HORA) }), interno(),
  ];
  const contexto = { especialidades: ESPECIALIDADES, sinAsignarMin: 60, toleranciaMin: 15 };

  it('la lista del filtro, la cifra de la salud y los asuntos de Atención coinciden', () => {
    const enLista = tickets.filter((t) => coincideConEstado(t, 'proximoSinTecnico', ahora, contexto)).length;
    const cifra = salud(tickets, ahora).senales.proximosSinTecnico.cantidad;
    const enAtencion = asuntosDeAtencion({
      tickets, especialidades: ESPECIALIDADES, personal: [], jornadaPorTecnico: new Map(), ahora, umbrales: UMBRALES,
    }).filter((a) => a.tipo === 'ticket' && a.motivos.includes('proximoSinTecnico')).length;
    assert.equal(enLista, 2);
    assert.equal(enLista, cifra);
    assert.equal(enLista, enAtencion);
  });

  it('la tolerancia de la empresa cambia el resultado igual en la lista y en la cifra', () => {
    const v = visita();
    const tarde = PROGRAMADO + 20 * MIN;
    assert.equal(coincideConEstado(v, 'proximoSinTecnico', tarde, { ...contexto, toleranciaMin: 15 }), false);
    assert.equal(coincideConEstado(v, 'proximoSinTecnico', tarde, { ...contexto, toleranciaMin: 30 }), true);
    assert.equal(salud([v], tarde, { ...UMBRALES, toleranciaMin: 30 }).senales.proximosSinTecnico.cantidad, 1);
  });

  it('el estado existe en la lista de la Bandeja', () => {
    assert.ok(ESTADOS_BANDEJA.includes('proximoSinTecnico'));
  });
});

describe('Pantallas: chip de Inicio y filtro de la Bandeja', () => {
  const inicio = readFileSync(new URL('../../src/components/panel/SeccionInicio.jsx', import.meta.url), 'utf8');
  const bandeja = readFileSync(new URL('../../src/components/BandejaTickets.jsx', import.meta.url), 'utf8');

  it('el chip de Inicio solo aparece con servicios en campo y lleva al estado de la Bandeja', () => {
    assert.match(inicio, /tickets\.some\(esServicioEnCampo\)\s*\?\s*\[\{ clave: 'proximos'/);
    assert.match(inicio, /alBandeja\('proximoSinTecnico'\)/);
  });

  it('la Bandeja etiqueta el estado en español e inglés y lo oculta sin servicios en campo', () => {
    assert.match(bandeja, /proximoSinTecnico: 'Servicio próximo sin técnico'/);
    assert.match(bandeja, /proximoSinTecnico: 'Upcoming service without a technician'/);
    assert.match(bandeja, /hayServicios \|\| valor !== 'proximoSinTecnico'/);
  });

  it('los textos del chip existen en los dos idiomas, con singular y plural, sin exclamaciones ni guillemets en inglés', () => {
    const es = inicio.match(/proximos: \(n\) => \(n === 1 \? '([^']+)' : '([^']+)'\), proximosInfo: '([^']+)'/g);
    assert.equal(es?.length, 2, 'una línea por idioma');
    for (const linea of es) assert.ok(!linea.includes('!'));
    assert.ok(!es[1].includes('«') && !es[1].includes('»'));
    assert.match(es[0], /servicio próximo sin técnico/);
    assert.match(es[1], /upcoming service without a technician/);
  });
});
