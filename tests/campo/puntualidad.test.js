// Verificación de la puntualidad de los servicios en campo (RD-097): llegada a tiempo, antes o tarde con la tolerancia de la
// empresa, tiempo de viaje, «hora vencida», «próximo sin técnico», porcentaje de puntualidad, «desde cuándo espera» y la
// exclusión de las visitas del SLA por especialidad. También que la tolerancia sea un campo de la cuenta en el cliente y en
// las reglas. Sin Firebase ni navegador: las marcas de tiempo son dobles de prueba. Se ejecuta con `npm run test:unidad`.
process.env.TZ = 'America/Bogota';

import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TIPO_SERVICIO_CAMPO } from '../../src/utils/servicioCampo.js';
import {
  desdeCuandoEspera, programadoPara, requierenAtencion, sinTecnicoEnEspera, slaVencido, vencimientoSla,
} from '../../src/utils/metricasTickets.js';
import {
  HORIZONTE_SIN_TECNICO_MS, esServicioAgendado, etiquetaPuntualidad, porcentajePuntualidad, puntualidadDeVisita,
  servicioProximoSinTecnico, tiempoDeViaje, visitaVencida,
} from '../../src/utils/puntualidad.js';
import { duracionCorta } from '../../src/utils/formatoDuracion.js';
import {
  TOLERANCIA_PUNTUALIDAD_DEFECTO, TOLERANCIA_PUNTUALIDAD_OPCIONES, leerConfiguracion, umbralesDeSalud,
} from '../../src/utils/configuracionCuenta.js';

const MIN = 60000;
const HORA = 3600000;
const PROGRAMADO = Date.UTC(2026, 10, 24, 19, 0, 0); // 2:00 p. m. en Colombia
const ts = (ms) => ({ toMillis: () => ms });

const visita = (extra = {}) => ({
  id: 'v1', Estado: 'Abierto', Impacto: 'Medio', Tipo: TIPO_SERVICIO_CAMPO, Cliente: 'Clínica', Direccion: 'Calle 10',
  Creado_En: ts(PROGRAMADO - 48 * HORA), Programado_Para: ts(PROGRAMADO), ID_Categoria_Falla: 'esp1', ...extra,
});
const interno = (extra = {}) => ({ id: 'i1', Estado: 'Abierto', Impacto: 'Medio', Creado_En: ts(PROGRAMADO - 5 * HORA), ID_Categoria_Falla: 'esp1', ...extra });
const iniciada = (minutosDespues, extra = {}) => visita({ Estado: 'En Progreso', Iniciado_En: ts(PROGRAMADO + minutosDespues * MIN), ...extra });

describe('Puntualidad: cómo llegó el técnico', () => {
  it('hasta la tolerancia después de la hora cuenta como a tiempo (el límite es inclusivo)', () => {
    assert.deepEqual(puntualidadDeVisita(iniciada(0), 15), { estado: 'aTiempo', minutos: 0, puntual: true });
    assert.deepEqual(puntualidadDeVisita(iniciada(10), 15), { estado: 'aTiempo', minutos: 0, puntual: true });
    assert.equal(puntualidadDeVisita(iniciada(15), 15).estado, 'aTiempo');
  });

  it('pasada la tolerancia es tarde, con los minutos contados desde la hora programada y redondeados hacia arriba', () => {
    assert.deepEqual(puntualidadDeVisita(iniciada(20), 15), { estado: 'tarde', minutos: 20, puntual: false });
    const pocoDespues = visita({ Estado: 'En Progreso', Iniciado_En: ts(PROGRAMADO + 15 * MIN + 30000) });
    assert.deepEqual(puntualidadDeVisita(pocoDespues, 15), { estado: 'tarde', minutos: 16, puntual: false });
  });

  it('llegar antes no se penaliza; menos de un minuto antes se lee «a tiempo»', () => {
    assert.deepEqual(puntualidadDeVisita(iniciada(-12), 15), { estado: 'antes', minutos: 12, puntual: true });
    assert.deepEqual(puntualidadDeVisita(iniciada(-1), 15), { estado: 'antes', minutos: 1, puntual: true });
    const segundosAntes = visita({ Estado: 'En Progreso', Iniciado_En: ts(PROGRAMADO - 30000) });
    assert.equal(puntualidadDeVisita(segundosAntes, 15).estado, 'aTiempo');
  });

  it('la misma llegada cambia de lectura según la tolerancia de la empresa', () => {
    assert.equal(puntualidadDeVisita(iniciada(25), 15).estado, 'tarde');
    assert.equal(puntualidadDeVisita(iniciada(25), 30).estado, 'aTiempo');
    assert.equal(puntualidadDeVisita(iniciada(55), 60).estado, 'aTiempo');
    assert.equal(puntualidadDeVisita(iniciada(65), 60).estado, 'tarde');
  });

  it('sin tolerancia válida usa la de por defecto (15)', () => {
    assert.equal(puntualidadDeVisita(iniciada(16), undefined).estado, 'tarde');
    assert.equal(puntualidadDeVisita(iniciada(14), 0).estado, 'aTiempo');
    assert.equal(puntualidadDeVisita(iniciada(16), 'x').estado, 'tarde');
  });

  it('no hay llegada que medir sin hora programada, sin inicio o en un ticket interno', () => {
    assert.equal(puntualidadDeVisita(visita({ Programado_Para: undefined, Iniciado_En: ts(PROGRAMADO) }), 15), null);
    assert.equal(puntualidadDeVisita(visita(), 15), null, 'todavía no inicia');
    assert.equal(puntualidadDeVisita(interno({ Programado_Para: ts(PROGRAMADO), Iniciado_En: ts(PROGRAMADO) }), 15), null);
  });

  it('las etiquetas salen en español e inglés con la duración legible', () => {
    assert.equal(etiquetaPuntualidad(puntualidadDeVisita(iniciada(0), 15), 'es'), 'Llegó a tiempo');
    assert.equal(etiquetaPuntualidad(puntualidadDeVisita(iniciada(-12), 15), 'es'), 'Llegó 12 min antes');
    assert.equal(etiquetaPuntualidad(puntualidadDeVisita(iniciada(20), 15), 'es'), 'Llegó 20 min tarde');
    assert.equal(etiquetaPuntualidad(puntualidadDeVisita(iniciada(0), 15), 'en'), 'Arrived on time');
    assert.equal(etiquetaPuntualidad(puntualidadDeVisita(iniciada(-12), 15), 'en'), 'Arrived 12 min early');
    assert.equal(etiquetaPuntualidad(puntualidadDeVisita(iniciada(20), 15), 'en'), 'Arrived 20 min late');
    assert.equal(etiquetaPuntualidad(puntualidadDeVisita(iniciada(90), 15), 'es'), 'Llegó 1 h 30 min tarde');
    assert.equal(etiquetaPuntualidad(null, 'es'), '');
  });
});

describe('Tiempo de viaje', () => {
  it('son los minutos entre «En camino» y «Iniciar tarea»', () => {
    const v = visita({ Estado: 'En Progreso', En_Camino_En: ts(PROGRAMADO - 25 * MIN), Iniciado_En: ts(PROGRAMADO + 5 * MIN) });
    assert.equal(tiempoDeViaje(v), 30);
    assert.equal(duracionCorta(tiempoDeViaje(v)), '30 min');
  });

  it('es null si falta una marca o están en orden inverso', () => {
    assert.equal(tiempoDeViaje(visita({ En_Camino_En: ts(PROGRAMADO) })), null);
    assert.equal(tiempoDeViaje(iniciada(0)), null);
    assert.equal(tiempoDeViaje(visita({ En_Camino_En: ts(PROGRAMADO + HORA), Iniciado_En: ts(PROGRAMADO) })), null);
  });
});

describe('«Desde cuándo espera»: una sola función', () => {
  it('un ticket interno espera desde que se creó; un servicio agendado, desde su hora', () => {
    assert.equal(desdeCuandoEspera(interno()), PROGRAMADO - 5 * HORA);
    assert.equal(desdeCuandoEspera(visita()), PROGRAMADO);
  });

  it('un servicio sin hora espera desde que se creó; un interno ignora un Programado_Para suelto', () => {
    assert.equal(desdeCuandoEspera(visita({ Programado_Para: undefined })), PROGRAMADO - 48 * HORA);
    assert.equal(desdeCuandoEspera(interno({ Programado_Para: ts(PROGRAMADO) })), PROGRAMADO - 5 * HORA);
    assert.equal(programadoPara(interno({ Programado_Para: ts(PROGRAMADO) })), 0);
  });

  it('«sin técnico» de un servicio agendado cuenta desde su hora, no desde que se creó', () => {
    const sinTecnico = visita();
    assert.equal(sinTecnicoEnEspera(sinTecnico, PROGRAMADO - 1 * HORA, 60), false, 'todavía no le toca');
    assert.equal(sinTecnicoEnEspera(sinTecnico, PROGRAMADO + 30 * MIN, 60), false);
    assert.equal(sinTecnicoEnEspera(sinTecnico, PROGRAMADO + 60 * MIN, 60), true);
    assert.equal(sinTecnicoEnEspera(interno(), PROGRAMADO, 60), true, 'un interno sigue contando desde que se creó');
    assert.equal(sinTecnicoEnEspera(visita({ ID_Tecnico: 't1' }), PROGRAMADO + 5 * HORA, 60), false);
  });

  it('«Requieren atención» ordena por desde cuándo espera, no por la fecha de creación', () => {
    const creadaPrimeroPeroProgramadaDespues = visita({ id: 'v', Creado_En: ts(PROGRAMADO - 72 * HORA), Programado_Para: ts(PROGRAMADO + 2 * HORA) });
    const creadaDespuesPeroEsperaDesdeAntes = interno({ id: 'i', Creado_En: ts(PROGRAMADO - 10 * HORA) });
    const orden = requierenAtencion([creadaPrimeroPeroProgramadaDespues, creadaDespuesPeroEsperaDesdeAntes], [], PROGRAMADO + 3 * HORA).map((t) => t.id);
    assert.deepEqual(orden, ['i', 'v']);
  });
});

describe('Un servicio agendado no tiene SLA por especialidad', () => {
  const especialidades = [{ id: 'esp1', sla_base: 2 }];

  it('el vencimiento es null y nunca queda «SLA vencido», por viejo que sea', () => {
    const v = visita();
    assert.equal(vencimientoSla(v, especialidades), null);
    assert.equal(slaVencido(v, especialidades, PROGRAMADO + 30 * 24 * HORA), false);
  });

  it('un ticket interno con la misma especialidad sí vence', () => {
    assert.equal(vencimientoSla(interno(), especialidades), PROGRAMADO - 5 * HORA + 2 * HORA);
    assert.equal(slaVencido(interno(), especialidades, PROGRAMADO), true);
  });
});

describe('«Hora vencida sin iniciar» y «Servicio próximo sin técnico»', () => {
  it('vence pasada la hora más la tolerancia, mientras siga abierto y sin salir', () => {
    assert.equal(visitaVencida(visita(), PROGRAMADO + 15 * MIN, 15), false, 'justo en el límite todavía está a tiempo');
    assert.equal(visitaVencida(visita(), PROGRAMADO + 15 * MIN + 1, 15), true);
    assert.equal(visitaVencida(visita(), PROGRAMADO + 20 * MIN, 30), false);
  });

  it('quien ya marcó «En camino», quien ya inició y un servicio sin hora no están vencidos', () => {
    assert.equal(visitaVencida(visita({ En_Camino_En: ts(PROGRAMADO - 5 * MIN) }), PROGRAMADO + 2 * HORA, 15), false);
    assert.equal(visitaVencida(iniciada(40), PROGRAMADO + 2 * HORA, 15), false);
    assert.equal(visitaVencida(visita({ Programado_Para: undefined }), PROGRAMADO + 2 * HORA, 15), false);
    assert.equal(visitaVencida(interno(), PROGRAMADO + 2 * HORA, 15), false);
  });

  it('un servicio sin técnico se avisa desde 24 h antes y hasta que pasa la tolerancia', () => {
    const sinTecnico = visita();
    assert.equal(servicioProximoSinTecnico(sinTecnico, PROGRAMADO - HORIZONTE_SIN_TECNICO_MS - MIN, 15), false, 'falta más de un día');
    assert.equal(servicioProximoSinTecnico(sinTecnico, PROGRAMADO - HORIZONTE_SIN_TECNICO_MS, 15), true);
    assert.equal(servicioProximoSinTecnico(sinTecnico, PROGRAMADO + 10 * MIN, 15), true);
    assert.equal(servicioProximoSinTecnico(sinTecnico, PROGRAMADO + 16 * MIN, 15), false, 'ya es «hora vencida»');
  });

  it('con técnico, sin hora o interno no hay aviso de «sin técnico»', () => {
    assert.equal(servicioProximoSinTecnico(visita({ ID_Tecnico: 't1' }), PROGRAMADO - HORA, 15), false);
    assert.equal(servicioProximoSinTecnico(visita({ Programado_Para: undefined }), PROGRAMADO - HORA, 15), false);
    assert.equal(servicioProximoSinTecnico(interno({ Programado_Para: ts(PROGRAMADO) }), PROGRAMADO - HORA, 15), false);
  });

  it('un servicio nunca está a la vez en las dos listas', () => {
    for (let desfase = -30 * 60; desfase <= 180; desfase += 7) {
      const ahora = PROGRAMADO + desfase * MIN;
      const v = visita();
      assert.equal(visitaVencida(v, ahora, 15) && servicioProximoSinTecnico(v, ahora, 15), false, `desfase ${desfase} min`);
    }
  });
});

describe('Porcentaje de puntualidad', () => {
  const AHORA = PROGRAMADO + 10 * HORA;

  it('cuenta a tiempo y antes como puntuales; tarde, no', () => {
    const lista = [iniciada(0), iniciada(-30), iniciada(10), iniciada(40)];
    assert.deepEqual(porcentajePuntualidad(lista, AHORA, 15), { total: 4, aTiempo: 3, porcentaje: 75 });
  });

  it('un servicio abierto cuya hora y tolerancia ya pasaron cuenta como tarde; uno todavía a tiempo, no cuenta', () => {
    const pasado = visita({ id: 'p' });
    const futuro = visita({ id: 'f', Programado_Para: ts(AHORA + 2 * HORA) });
    assert.deepEqual(porcentajePuntualidad([iniciada(0), pasado, futuro], AHORA, 15), { total: 2, aTiempo: 1, porcentaje: 50 });
  });

  it('no cuenta un servicio cancelado sin iniciar, uno sin hora ni un ticket interno', () => {
    const lista = [visita({ Estado: 'Cancelado' }), visita({ Programado_Para: undefined, Iniciado_En: ts(PROGRAMADO) }), interno(), iniciada(5)];
    assert.deepEqual(porcentajePuntualidad(lista, AHORA, 15), { total: 1, aTiempo: 1, porcentaje: 100 });
  });

  it('sin servicios que medir el porcentaje es null, no 0', () => {
    assert.deepEqual(porcentajePuntualidad([], AHORA, 15), { total: 0, aTiempo: 0, porcentaje: null });
    assert.deepEqual(porcentajePuntualidad([interno()], AHORA, 15), { total: 0, aTiempo: 0, porcentaje: null });
  });

  it('un servicio agendado se reconoce por tener hora', () => {
    assert.equal(esServicioAgendado(visita()), true);
    assert.equal(esServicioAgendado(visita({ Programado_Para: undefined })), false);
    assert.equal(esServicioAgendado(interno({ Programado_Para: ts(PROGRAMADO) })), false);
  });
});

describe('Tolerancia de puntualidad en la configuración de la cuenta', () => {
  it('viene en 15 y solo acepta 15, 30 o 60', () => {
    assert.equal(TOLERANCIA_PUNTUALIDAD_DEFECTO, '15');
    assert.deepEqual(TOLERANCIA_PUNTUALIDAD_OPCIONES, ['15', '30', '60']);
    assert.equal(leerConfiguracion(undefined).toleranciaPuntualidadMin, '15');
    assert.equal(leerConfiguracion({ toleranciaPuntualidadMin: 30 }).toleranciaPuntualidadMin, '30');
    assert.equal(leerConfiguracion({ toleranciaPuntualidadMin: 60 }).toleranciaPuntualidadMin, '60');
    assert.equal(leerConfiguracion({ toleranciaPuntualidadMin: 45 }).toleranciaPuntualidadMin, '15');
    assert.equal(leerConfiguracion({ toleranciaPuntualidadMin: 'mucho' }).toleranciaPuntualidadMin, '15');
  });

  it('los umbrales la entregan como número', () => {
    assert.equal(umbralesDeSalud(leerConfiguracion({ toleranciaPuntualidadMin: 30 })).toleranciaMin, 30);
    assert.equal(umbralesDeSalud(leerConfiguracion({})).toleranciaMin, 15);
  });

  it('las reglas y la escritura aceptan exactamente las mismas opciones que la pantalla', () => {
    const reglas = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');
    const escritura = readFileSync(new URL('../../src/firebase.js', import.meta.url), 'utf8');
    assert.match(reglas, /'toleranciaPuntualidadMin',/);
    const lista = TOLERANCIA_PUNTUALIDAD_OPCIONES.join(', ');
    assert.ok(reglas.includes(`d.get('toleranciaPuntualidadMin', 15) in [${lista}]`), 'la lista de las reglas coincide con la de la pantalla');
    assert.match(escritura, /permitido\.toleranciaPuntualidadMin = Number\(cambios\.toleranciaPuntualidadMin\)/);
  });
});
