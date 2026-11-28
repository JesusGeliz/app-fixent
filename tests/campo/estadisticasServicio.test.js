// Verificación de las estadísticas de servicios en campo (RD-101): selector de tipo, visitas del periodo por su hora programada,
// puntualidad con desglose, tiempo de viaje y duración, la exclusión de los servicios con hora de los promedios medidos desde
// la creación y la puntualidad por técnico. Sin Firebase ni navegador: las marcas de tiempo son dobles de prueba. Se ejecuta
// con `npm run test:unidad`.
process.env.TZ = 'America/Bogota';

import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TIPO_SERVICIO_CAMPO } from '../../src/utils/servicioCampo.js';
import {
  minutosHastaAsignar, minutosMediosDeResolucion, minutosMediosHastaAsignar, resumenDelDia, sinHoraProgramada,
} from '../../src/utils/metricasTickets.js';
import { desglosePuntualidad, duracionDeVisita, porcentajePuntualidad } from '../../src/utils/puntualidad.js';
import {
  TIPOS_ESTADISTICAS, filtrarPorTipo, resumenDeVisitas, visitasDelPeriodo,
} from '../../src/utils/estadisticasServicio.js';
import { desempenoEquipo, minutosHastaIniciar } from '../../src/utils/desempenoEquipo.js';

const MIN = 60000;
const HORA = 3600000;
const DIA = 86400000;
const AHORA = Date.UTC(2026, 10, 27, 20, 0, 0); // viernes 27-nov-2026, 3:00 p. m. en Colombia
const HOY_2PM = Date.UTC(2026, 10, 27, 19, 0, 0);
const ts = (ms) => ({ toMillis: () => ms });

const servicio = (extra = {}) => ({
  id: 's1', Estado: 'Abierto', Impacto: 'Medio', Tipo: TIPO_SERVICIO_CAMPO, Cliente: 'Clínica', Direccion: 'Calle 10',
  Creado_En: ts(HOY_2PM - 3 * DIA), Programado_Para: ts(HOY_2PM), ID_Tecnico: 't1', ...extra,
});
const interno = (extra = {}) => ({ id: 'i1', Estado: 'Abierto', Impacto: 'Medio', Creado_En: ts(AHORA - 5 * HORA), ...extra });
// Servicio ya iniciado `min` minutos después de su hora (negativo = antes).
const iniciado = (min, extra = {}) => servicio({ Estado: 'En Progreso', Iniciado_En: ts(HOY_2PM + min * MIN), ...extra });

describe('Tipo en Estadísticas', () => {
  it('ofrece todos, sedes y campo, y «todos» es el primero', () => {
    assert.deepEqual(TIPOS_ESTADISTICAS, ['todos', 'sedes', 'campo']);
  });

  it('filtra por tipo y trata cualquier otro valor como «todos»', () => {
    const lista = [interno(), servicio(), interno({ id: 'i2' })];
    assert.deepEqual(filtrarPorTipo(lista, 'sedes').map((t) => t.id), ['i1', 'i2']);
    assert.deepEqual(filtrarPorTipo(lista, 'campo').map((t) => t.id), ['s1']);
    assert.equal(filtrarPorTipo(lista, 'todos').length, 3);
    assert.equal(filtrarPorTipo(lista, 'otro').length, 3);
    assert.equal(filtrarPorTipo(lista, undefined).length, 3);
  });

  it('«sedes» y «campo» suman lo mismo que «todos»', () => {
    const lista = [interno(), servicio(), servicio({ id: 's2' }), interno({ id: 'i2' })];
    assert.equal(filtrarPorTipo(lista, 'sedes').length + filtrarPorTipo(lista, 'campo').length, filtrarPorTipo(lista, 'todos').length);
  });
});

describe('Visitas del periodo: por su hora programada', () => {
  it('un servicio creado hace días para hoy cuenta en «hoy»; uno creado hoy para la semana próxima, no', () => {
    const paraHoy = servicio({ id: 'hoy' });
    const paraLuego = servicio({ id: 'luego', Creado_En: ts(AHORA - HORA), Programado_Para: ts(HOY_2PM + 7 * DIA) });
    assert.deepEqual(visitasDelPeriodo([paraHoy, paraLuego], 1, AHORA).map((t) => t.id), ['hoy']);
  });

  it('un servicio sin hora cuenta en el día en que se creó', () => {
    const sinHora = servicio({ id: 'sin', Programado_Para: undefined, Creado_En: ts(AHORA - HORA) });
    const antiguo = servicio({ id: 'viejo', Programado_Para: undefined, Creado_En: ts(AHORA - 3 * DIA) });
    assert.deepEqual(visitasDelPeriodo([sinHora, antiguo], 1, AHORA).map((t) => t.id), ['sin']);
    assert.deepEqual(visitasDelPeriodo([sinHora, antiguo], 7, AHORA).map((t) => t.id).sort(), ['sin', 'viejo']);
  });

  it('no cuenta tickets internos', () => {
    assert.deepEqual(visitasDelPeriodo([interno()], 30, AHORA), []);
  });

  it('el periodo va del inicio del primer día al final del último (medianoche local, no UTC)', () => {
    const justoAntes = servicio({ id: 'antes', Programado_Para: ts(Date.UTC(2026, 10, 27, 4, 59, 59)) }); // 11:59:59 p. m. del 26
    const justoDespues = servicio({ id: 'despues', Programado_Para: ts(Date.UTC(2026, 10, 27, 5, 0, 0)) }); // 12:00 a. m. del 27
    const finalDelDia = servicio({ id: 'final', Programado_Para: ts(Date.UTC(2026, 10, 28, 4, 59, 59)) }); // 11:59:59 p. m. del 27
    const diaSiguiente = servicio({ id: 'siguiente', Programado_Para: ts(Date.UTC(2026, 10, 28, 5, 0, 0)) });
    assert.deepEqual(visitasDelPeriodo([justoAntes, justoDespues, finalDelDia, diaSiguiente], 1, AHORA).map((t) => t.id), ['despues', 'final']);
  });

  it('«ayer» termina el día anterior', () => {
    const ayer = servicio({ id: 'ayer', Programado_Para: ts(HOY_2PM - DIA) });
    assert.deepEqual(visitasDelPeriodo([ayer, servicio()], 1, AHORA - DIA).map((t) => t.id), ['ayer']);
  });
});

describe('Puntualidad con desglose', () => {
  const lista = [
    iniciado(0, { id: 'a' }), iniciado(-20, { id: 'b' }), iniciado(40, { id: 'c' }),
    servicio({ id: 'd', Programado_Para: ts(AHORA - 2 * HORA) }), // pasó hora y tolerancia sin iniciar
    servicio({ id: 'e', Programado_Para: ts(AHORA + 2 * HORA) }), // todavía no le toca
  ];

  it('separa a tiempo, antes, tarde y sin iniciar; puntuales = a tiempo + antes', () => {
    assert.deepEqual(desglosePuntualidad(lista, AHORA, 15), { total: 4, puntuales: 2, aTiempo: 1, antes: 1, tarde: 1, sinLlegar: 1, porcentaje: 50 });
  });

  it('una visita que todavía no le toca no cuenta, ni un cancelado sin iniciar, ni un servicio sin hora, ni un interno', () => {
    const extra = [
      ...lista,
      servicio({ id: 'f', Estado: 'Cancelado', Programado_Para: ts(AHORA - 3 * HORA) }),
      servicio({ id: 'g', Programado_Para: undefined }),
      interno(),
    ];
    assert.equal(desglosePuntualidad(extra, AHORA, 15).total, 4);
  });

  it('la tolerancia cambia el resultado', () => {
    assert.equal(desglosePuntualidad([iniciado(25)], AHORA, 15).tarde, 1);
    assert.equal(desglosePuntualidad([iniciado(25)], AHORA, 30).tarde, 0);
  });

  it('sin visitas que medir el porcentaje es null, no 0', () => {
    assert.deepEqual(desglosePuntualidad([], AHORA, 15), { total: 0, puntuales: 0, aTiempo: 0, antes: 0, tarde: 0, sinLlegar: 0, porcentaje: null });
  });

  it('porcentajePuntualidad conserva su forma y coincide con el desglose', () => {
    const desglose = desglosePuntualidad(lista, AHORA, 15);
    assert.deepEqual(porcentajePuntualidad(lista, AHORA, 15), { total: desglose.total, aTiempo: desglose.puntuales, porcentaje: desglose.porcentaje });
  });
});

describe('Duración de la visita', () => {
  it('es el tiempo entre iniciar y cerrar', () => {
    const cerrado = servicio({ Estado: 'Cerrado', Iniciado_En: ts(HOY_2PM), Cerrado_En: ts(HOY_2PM + 90 * MIN) });
    assert.equal(duracionDeVisita(cerrado), 90);
  });

  it('es null si falta el inicio o el cierre, si no está cerrado o si quedaron en orden inverso', () => {
    assert.equal(duracionDeVisita(servicio({ Estado: 'Cerrado', Cerrado_En: ts(HOY_2PM) })), null);
    assert.equal(duracionDeVisita(servicio({ Estado: 'Cerrado', Iniciado_En: ts(HOY_2PM) })), null);
    assert.equal(duracionDeVisita(servicio({ Estado: 'En Progreso', Iniciado_En: ts(HOY_2PM), Cerrado_En: ts(HOY_2PM + HORA) })), null);
    assert.equal(duracionDeVisita(servicio({ Estado: 'Cerrado', Iniciado_En: ts(HOY_2PM + HORA), Cerrado_En: ts(HOY_2PM) })), null);
  });
});

describe('Resumen de visitas', () => {
  it('promedia el viaje y la duración solo con las visitas que tienen las dos marcas', () => {
    const a = servicio({ id: 'a', Estado: 'Cerrado', En_Camino_En: ts(HOY_2PM - 30 * MIN), Iniciado_En: ts(HOY_2PM), Cerrado_En: ts(HOY_2PM + 60 * MIN) });
    const b = servicio({ id: 'b', Estado: 'Cerrado', En_Camino_En: ts(HOY_2PM - 10 * MIN), Iniciado_En: ts(HOY_2PM), Cerrado_En: ts(HOY_2PM + 120 * MIN) });
    const sinCamino = servicio({ id: 'c', Estado: 'Cerrado', Iniciado_En: ts(HOY_2PM), Cerrado_En: ts(HOY_2PM + 30 * MIN) });
    const resumen = resumenDeVisitas([a, b, sinCamino], AHORA, 15);
    assert.equal(resumen.total, 3);
    assert.equal(resumen.viajeMin, 20);
    assert.equal(resumen.muestrasViaje, 2);
    assert.equal(resumen.duracionMin, 70);
    assert.equal(resumen.muestrasDuracion, 3);
    assert.equal(resumen.puntualidad.total, 3);
  });

  it('lo que no se puede medir es null, nunca 0', () => {
    const resumen = resumenDeVisitas([servicio()], AHORA, 15);
    assert.equal(resumen.viajeMin, null);
    assert.equal(resumen.duracionMin, null);
    assert.equal(resumen.muestrasViaje, 0);
    assert.equal(resumenDeVisitas([], AHORA, 15).total, 0);
  });
});

describe('Los servicios con hora no entran en los promedios medidos desde la creación', () => {
  const cerrado = (extra) => servicio({ Estado: 'Cerrado', Asignado_En: ts(HOY_2PM - 3 * DIA + MIN), Iniciado_En: ts(HOY_2PM), Cerrado_En: ts(HOY_2PM + HORA), ...extra });
  const internoCerrado = { id: 'ic', Estado: 'Cerrado', Impacto: 'Medio', ID_Tecnico: 't1', Creado_En: ts(HOY_2PM - 4 * HORA), Asignado_En: ts(HOY_2PM - 4 * HORA + 10 * MIN), Iniciado_En: ts(HOY_2PM - 3 * HORA), Cerrado_En: ts(HOY_2PM - 2 * HORA) };

  it('sinHoraProgramada: internos y servicios sin hora sí; servicios con hora no', () => {
    assert.equal(sinHoraProgramada(interno()), true);
    assert.equal(sinHoraProgramada(servicio({ Programado_Para: undefined })), true);
    assert.equal(sinHoraProgramada(servicio()), false);
  });

  it('hasta asignar y resolución ignoran el servicio agendado (la anticipación no es atención)', () => {
    const lista = [internoCerrado, cerrado()];
    assert.equal(minutosMediosHastaAsignar(lista), 10);
    assert.equal(minutosHastaAsignar(lista).length, 1);
    assert.equal(minutosMediosDeResolucion(lista), 120);
    assert.equal(minutosMediosDeResolucion([cerrado()]), null);
  });

  it('un servicio sin hora se mide como un ticket interno', () => {
    const sinHora = cerrado({ id: 'sh', Programado_Para: undefined, Creado_En: ts(HOY_2PM - 5 * HORA), Asignado_En: ts(HOY_2PM - 5 * HORA + 20 * MIN) });
    assert.equal(minutosMediosHastaAsignar([sinHora]), 20);
    assert.equal(minutosMediosDeResolucion([sinHora]), 360);
  });

  it('la resolución media de Inicio tampoco cuenta el servicio agendado', () => {
    const resumen = resumenDelDia([internoCerrado, cerrado()], 'hoy', AHORA);
    assert.equal(resumen.cerrados, 2);
    assert.equal(resumen.minutosResolucion, 120);
  });

  it('el tiempo hasta iniciar tampoco lo cuenta', () => {
    assert.deepEqual(minutosHastaIniciar([internoCerrado, cerrado()]), [50]);
  });

  it('sin servicios, los promedios no cambian', () => {
    assert.equal(minutosMediosDeResolucion([internoCerrado]), 120);
    assert.equal(minutosMediosHastaAsignar([internoCerrado]), 10);
  });
});

describe('Desempeño del equipo con visitas', () => {
  const personal = [
    { id: 't1', nombre: 'Ana', rol: 'tecnico', estado: 'Activo' },
    { id: 't2', nombre: 'Luis', rol: 'tecnico', estado: 'Activo' },
  ];
  const calcular = (tickets) => desempenoEquipo({ tickets, personal, especialidades: [], dias: 1, ahora: AHORA, ancla: AHORA, toleranciaMin: 15 });

  it('calcula la puntualidad de cada técnico con sus propias visitas', () => {
    const { filas } = calcular([iniciado(0, { id: 'a', ID_Tecnico: 't1' }), iniciado(40, { id: 'b', ID_Tecnico: 't1' }), iniciado(-5, { id: 'c', ID_Tecnico: 't2' })]);
    const ana = filas.find((f) => f.id === 't1');
    const luis = filas.find((f) => f.id === 't2');
    assert.equal(ana.puntualidad.total, 2);
    assert.equal(ana.puntualidad.porcentaje, 50);
    assert.equal(luis.puntualidad.porcentaje, 100);
  });

  it('un técnico sin visitas en el periodo queda con total 0 y porcentaje null', () => {
    const { filas } = calcular([iniciado(0, { ID_Tecnico: 't1' })]);
    assert.deepEqual(filas.find((f) => f.id === 't2').puntualidad.porcentaje, null);
    assert.equal(filas.find((f) => f.id === 't2').puntualidad.total, 0);
  });

  it('la visita del periodo se elige por su hora, no por cuándo se creó', () => {
    const { filas } = calcular([iniciado(0, { ID_Tecnico: 't1', Creado_En: ts(AHORA - 10 * DIA) })]);
    assert.equal(filas.find((f) => f.id === 't1').puntualidad.total, 1);
  });

  it('el equipo cuenta también las visitas sin técnico: pasada su hora son una visita que no fue puntual', () => {
    const sinTecnico = servicio({ id: 'x', ID_Tecnico: undefined, Programado_Para: ts(AHORA - 2 * HORA) });
    const { equipo, filas } = calcular([iniciado(0, { ID_Tecnico: 't1' }), sinTecnico]);
    assert.equal(equipo.puntualidad.total, 2);
    assert.equal(equipo.puntualidad.sinLlegar, 1);
    assert.equal(equipo.puntualidad.porcentaje, 50);
    assert.equal(filas.find((f) => f.id === 't1').puntualidad.porcentaje, 100);
  });

  it('conServicios es verdadero solo si hay servicios en la lista (que ya viene filtrada por tipo)', () => {
    assert.equal(calcular([interno()]).equipo.conServicios, false);
    assert.equal(calcular([interno(), servicio()]).equipo.conServicios, true);
    assert.equal(calcular(filtrarPorTipo([interno(), servicio()], 'sedes')).equipo.conServicios, false);
  });

  it('el tiempo hasta iniciar del equipo no cuenta el servicio agendado', () => {
    const interna = { id: 'ix', Estado: 'En Progreso', Impacto: 'Medio', ID_Tecnico: 't1', Creado_En: ts(AHORA - 3 * HORA), Asignado_En: ts(AHORA - 3 * HORA), Iniciado_En: ts(AHORA - 3 * HORA + 30 * MIN) };
    const { equipo, filas } = calcular([interna, iniciado(0, { ID_Tecnico: 't1', Asignado_En: ts(HOY_2PM - 3 * DIA) })]);
    assert.equal(equipo.minutosHastaIniciar, 30);
    assert.equal(filas.find((f) => f.id === 't1').minutosHastaIniciar, 30);
  });
});

describe('Estadísticas de servicios: pantallas', () => {
  const fuente = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8');

  it('el selector de tipo solo se ofrece cuando la empresa tiene servicios, y la vista «En campo» tiene sus cifras', () => {
    const texto = fuente('../../src/components/panel/SeccionEstadisticas.jsx');
    assert.match(texto, /const hayServicios = hayServiciosEnCampo\(tickets\);/);
    assert.match(texto, /const tipoEfectivo = hayServicios && TIPOS_ESTADISTICAS\.includes\(tipo\) \? tipo : 'todos';/);
    assert.match(texto, /\{hayServicios && \(/);
    assert.match(texto, /resumenDeVisitas\(visitasDelPeriodo\(delTipo, dias, ancla\)/);
    // El filtro llega a todo lo que se calcula: lista del periodo, plazo vencido, periodo anterior y pestaña Equipo.
    assert.match(texto, /delPeriodo\(delTipo, dias, ancla\)/);
    assert.match(texto, /delTipo\.filter\(\(x\) => plazoVencido/);
    assert.match(texto, /delPeriodoAnterior\(delTipo, dias, ancla\)/);
    assert.match(texto, /<DesempenoEquipo[^>]*tickets=\{delTipo\} tipo=\{tipoEfectivo\}/);
  });

  it('el equipo muestra la puntualidad solo con servicios y oculta «Tiempo hasta iniciar» en la vista «En campo»', () => {
    const texto = fuente('../../src/components/panel/DesempenoEquipo.jsx');
    assert.match(texto, /const conIniciar = tipo !== 'campo';/);
    assert.match(texto, /const conPuntualidad = equipo\.conServicios;/);
    assert.match(texto, /\.\.\.\(conPuntualidad \? \[\{ clave: 'puntualidad'/);
    assert.match(texto, /conServicios=\{conPuntualidad\}/);
  });

  const evaluarTextos = (ruta) => {
    const bloque = fuente(ruta).match(/const TEXTOS = (\{[\s\S]*?\n\});/);
    assert.ok(bloque, `no se encontró TEXTOS en ${ruta}`);
    // `mayuscula` es una ayuda de DesempenoTecnico.jsx que el bloque de textos usa.
    return new Function('mayuscula', `return (${bloque[1]});`)((texto) => texto.charAt(0).toUpperCase() + texto.slice(1));
  };
  const claves = (valor, ruta = '') => (valor && typeof valor === 'object'
    ? Object.entries(valor).flatMap(([clave, hijo]) => claves(hijo, `${ruta}.${clave}`))
    : [ruta]);
  // Un texto con función se prueba con argumentos de ejemplo: 0, 1 y 3 (singular, plural y sin elementos).
  // `frase` (DesempenoTecnico) recibe un objeto de cifras y devuelve una lista de frases.
  const cadenas = (valor, clave = '') => {
    if (typeof valor === 'function') {
      return [0, 1, 3].flatMap((n) => (clave === 'frase'
        ? valor({ ventana: 'hoy', asignados: n, pct: 10, abiertos: n, bloqueados: n, cerrados: n })
        : [valor(n, n)]));
    }
    return valor && typeof valor === 'object' ? Object.entries(valor).flatMap(([k, hijo]) => cadenas(hijo, k)) : [valor];
  };

  ['SeccionEstadisticas', 'DesempenoEquipo', 'DesempenoTecnico'].forEach((nombre) => {
    it(`${nombre}: mismas claves en ambos idiomas, ninguna cadena rota y sin exclamaciones`, () => {
      const textos = evaluarTextos(`../../src/components/panel/${nombre}.jsx`);
      assert.deepEqual(claves(textos.es).sort(), claves(textos.en).sort());
      ['es', 'en'].forEach((idioma) => cadenas(textos[idioma]).forEach((cadena) => {
        if (typeof cadena !== 'string') return;
        assert.equal(/undefined|NaN|\[object/.test(cadena), false, `texto roto: ${cadena}`);
        assert.equal(/!/.test(cadena), false, `sin exclamaciones (RD-086): ${cadena}`);
      }));
    });
  });

  it('el inglés usa comillas curvas y no las guillemets del español', () => {
    ['SeccionEstadisticas', 'DesempenoEquipo', 'DesempenoTecnico'].forEach((nombre) => {
      const textos = evaluarTextos(`../../src/components/panel/${nombre}.jsx`);
      cadenas(textos.en).forEach((cadena) => {
        if (typeof cadena === 'string') assert.equal(/[«»]/.test(cadena), false, `guillemets en inglés: ${cadena}`);
      });
    });
  });
});
