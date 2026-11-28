// Verificación de la lógica de la Agenda de servicios en campo (RD-099): periodos de día y semana, situación de cada visita y
// armado de las filas por técnico con el filtro de especialidad. Sin Firebase ni navegador. Se ejecuta con `npm run test:unidad`.
process.env.TZ = 'America/Bogota';

import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TIPO_SERVICIO_CAMPO } from '../../src/utils/servicioCampo.js';
import {
  FILA_SIN_TECNICO, PRIMER_DIA_SEMANA, armarAgenda, desplazarAncla, inicioDeDiaLocal, inicioDeSemanaLocal, rangoDeAgenda, situacionDeVisita,
} from '../../src/utils/agendaServicios.js';
import { SECCIONES_POR_ROL, esRolGerencial, seccionInicial, seccionesPermitidas } from '../../src/utils/permisosRol.js';

const MIN = 60000;
const HORA = 3600000;
const DIA = 24 * HORA;
// Martes 24 de noviembre de 2026, 2:00 p. m. en Colombia (UTC−5, sin horario de verano).
const MARTES_2PM = Date.UTC(2026, 10, 24, 19, 0, 0);
const MARTES_0000 = Date.UTC(2026, 10, 24, 5, 0, 0);
const LUNES_0000 = Date.UTC(2026, 10, 23, 5, 0, 0);
const ts = (ms) => ({ toMillis: () => ms });

let contador = 0;
const servicio = (extra = {}) => ({
  id: `s${++contador}`, Tipo: TIPO_SERVICIO_CAMPO, Estado: 'Abierto', Cliente: 'Cliente', Direccion: 'Calle 1', ID_Tecnico: 't1',
  Programado_Para: ts(MARTES_2PM), ID_Categoria_Falla: 'esp1', ...extra,
});

const ELECTRICO = { id: 'esp1', nombre: 'Eléctrico' };
const PERSONAL = [
  { id: 't1', nombre: 'Ana', rol: 'tecnico', estado: 'Activo', ID_Especialidades: ['esp1'] },
  { id: 't2', nombre: 'Beto', rol: 'tecnico', estado: 'Activo', ID_Especialidades: ['esp2'] },
  { id: 't3', nombre: 'Carlos', rol: 'tecnico', estado: 'Inactivo', ID_Especialidades: ['esp1'] },
  { id: 'a1', nombre: 'Admin', rol: 'admin', estado: 'Activo' },
];

describe('Agenda: periodos', () => {
  it('el día empieza a medianoche local, no a medianoche UTC', () => {
    assert.equal(inicioDeDiaLocal(MARTES_2PM), MARTES_0000);
    // 10:00 p. m. del lunes en Colombia ya es martes en UTC: debe seguir contando como lunes.
    assert.equal(inicioDeDiaLocal(Date.UTC(2026, 10, 24, 3, 0, 0)), LUNES_0000);
  });

  it('la semana va de lunes a domingo (decisión de RD-099: PRIMER_DIA_SEMANA = 1)', () => {
    assert.equal(PRIMER_DIA_SEMANA, 1);
    assert.equal(inicioDeSemanaLocal(MARTES_2PM), LUNES_0000);
    assert.equal(inicioDeSemanaLocal(LUNES_0000), LUNES_0000);
    assert.equal(inicioDeSemanaLocal(Date.UTC(2026, 10, 29, 20, 0, 0)), LUNES_0000); // domingo 29, 3:00 p. m.
    assert.equal(inicioDeSemanaLocal(Date.UTC(2026, 10, 30, 6, 0, 0)), LUNES_0000 + 7 * DIA); // lunes 30, 1:00 a. m.
  });

  it('rango de un día: un solo día, con inicio incluido y fin excluido', () => {
    const rango = rangoDeAgenda('dia', MARTES_2PM);
    assert.equal(rango.modo, 'dia');
    assert.equal(rango.desde, MARTES_0000);
    assert.equal(rango.hasta, MARTES_0000 + DIA);
    assert.equal(rango.dias.length, 1);
    assert.deepEqual(rango.dias[0], { desde: MARTES_0000, hasta: MARTES_0000 + DIA });
  });

  it('rango de una semana: siete días seguidos desde el lunes', () => {
    const rango = rangoDeAgenda('semana', MARTES_2PM);
    assert.equal(rango.modo, 'semana');
    assert.equal(rango.desde, LUNES_0000);
    assert.equal(rango.hasta, LUNES_0000 + 7 * DIA);
    assert.equal(rango.dias.length, 7);
    rango.dias.forEach((dia, indice) => assert.equal(dia.desde, LUNES_0000 + indice * DIA));
  });

  it('un modo desconocido se trata como un día', () => {
    assert.equal(rangoDeAgenda('mes', MARTES_2PM).dias.length, 1);
  });

  it('desplazar mueve un día o una semana según el modo', () => {
    assert.equal(desplazarAncla('dia', MARTES_0000, 1), MARTES_0000 + DIA);
    assert.equal(desplazarAncla('dia', MARTES_0000, -1), LUNES_0000);
    assert.equal(desplazarAncla('semana', LUNES_0000, 1), LUNES_0000 + 7 * DIA);
    assert.equal(desplazarAncla('semana', LUNES_0000, -1), LUNES_0000 - 7 * DIA);
    assert.equal(desplazarAncla('dia', MARTES_2PM, 0), MARTES_0000);
  });
});

describe('Agenda: situación de la visita', () => {
  const tol = 15;
  it('cerrada, en curso, en camino, vencida y programada', () => {
    assert.equal(situacionDeVisita(servicio({ Estado: 'Cerrado' }), MARTES_2PM + 5 * HORA, tol), 'cerrada');
    assert.equal(situacionDeVisita(servicio({ Estado: 'En Progreso', Iniciado_En: ts(MARTES_2PM) }), MARTES_2PM + HORA, tol), 'enCurso');
    assert.equal(situacionDeVisita(servicio({ En_Camino_En: ts(MARTES_2PM - 10 * MIN) }), MARTES_2PM + HORA, tol), 'enCamino');
    assert.equal(situacionDeVisita(servicio(), MARTES_2PM + 16 * MIN, tol), 'vencida');
    assert.equal(situacionDeVisita(servicio(), MARTES_2PM - HORA, tol), 'programada');
  });

  it('dentro de la tolerancia todavía no está vencida', () => {
    assert.equal(situacionDeVisita(servicio(), MARTES_2PM + 15 * MIN, tol), 'programada');
    assert.equal(situacionDeVisita(servicio(), MARTES_2PM + 15 * MIN + 1, tol), 'vencida');
  });

  it('una visita en camino no se marca vencida aunque haya pasado la hora', () => {
    assert.equal(situacionDeVisita(servicio({ En_Camino_En: ts(MARTES_2PM + 20 * MIN) }), MARTES_2PM + HORA, tol), 'enCamino');
  });
});

describe('Agenda: armado', () => {
  const base = { personal: PERSONAL, modo: 'dia', ancla: MARTES_2PM, ahora: MARTES_2PM - 2 * HORA, toleranciaMin: 15 };

  it('muestra a todos los técnicos activos, aunque estén libres, y deja fuera al personal que no es técnico', () => {
    const agenda = armarAgenda({ ...base, tickets: [] });
    assert.deepEqual(agenda.filas.map((f) => f.id), ['t1', 't2']);
    assert.equal(agenda.total, 0);
    assert.equal(agenda.sinTecnico, 0);
  });

  it('una visita va en la fila de su técnico', () => {
    const agenda = armarAgenda({ ...base, tickets: [servicio({ id: 'x1' }), servicio({ id: 'x2', ID_Tecnico: 't2' })] });
    const fila1 = agenda.filas.find((f) => f.id === 't1');
    const fila2 = agenda.filas.find((f) => f.id === 't2');
    assert.deepEqual(fila1.visitas.map((v) => v.id), ['x1']);
    assert.deepEqual(fila2.visitas.map((v) => v.id), ['x2']);
    assert.equal(agenda.total, 2);
  });

  it('las visitas de una fila van en orden de hora y, a igual hora, de número', () => {
    const agenda = armarAgenda({
      ...base,
      tickets: [
        servicio({ id: 'b', Programado_Para: ts(MARTES_2PM + HORA) }),
        servicio({ id: 'c', Programado_Para: ts(MARTES_2PM) }),
        servicio({ id: 'a', Programado_Para: ts(MARTES_2PM) }),
        servicio({ id: 'd', Programado_Para: ts(MARTES_2PM - 5 * HORA) }),
      ],
    });
    assert.deepEqual(agenda.filas.find((f) => f.id === 't1').visitas.map((v) => v.id), ['d', 'a', 'c', 'b']);
  });

  it('los servicios sin técnico van en una fila propia, la primera, solo si hay alguno', () => {
    const sin = armarAgenda({ ...base, tickets: [servicio({ id: 'z', ID_Tecnico: undefined })] });
    assert.equal(sin.filas[0].id, FILA_SIN_TECNICO);
    assert.equal(sin.filas[0].sinTecnico, true);
    assert.equal(sin.filas[0].tecnico, null);
    assert.equal(sin.sinTecnico, 1);
    assert.deepEqual(sin.filas.slice(1).map((f) => f.id), ['t1', 't2']);
    const ninguno = armarAgenda({ ...base, tickets: [servicio()] });
    assert.equal(ninguno.filas.some((f) => f.id === FILA_SIN_TECNICO), false);
  });

  it('deja fuera los cancelados, los tickets internos y los servicios sin hora o de otro periodo', () => {
    const agenda = armarAgenda({
      ...base,
      tickets: [
        servicio({ id: 'ok' }),
        servicio({ id: 'cancelado', Estado: 'Cancelado' }),
        servicio({ id: 'interno', Tipo: undefined }),
        servicio({ id: 'sinHora', Programado_Para: undefined }),
        servicio({ id: 'ayer', Programado_Para: ts(MARTES_2PM - DIA) }),
        servicio({ id: 'manana', Programado_Para: ts(MARTES_2PM + DIA) }),
      ],
    });
    assert.deepEqual(agenda.filas.flatMap((f) => f.visitas.map((v) => v.id)), ['ok']);
  });

  it('el límite del día: medianoche de inicio entra, medianoche de fin no', () => {
    const agenda = armarAgenda({
      ...base,
      tickets: [servicio({ id: 'inicio', Programado_Para: ts(MARTES_0000) }), servicio({ id: 'fin', Programado_Para: ts(MARTES_0000 + DIA) })],
    });
    assert.deepEqual(agenda.filas.flatMap((f) => f.visitas.map((v) => v.id)), ['inicio']);
  });

  it('un servicio cerrado sigue apareciendo ese día', () => {
    const agenda = armarAgenda({ ...base, tickets: [servicio({ id: 'cerrado', Estado: 'Cerrado' })] });
    assert.equal(agenda.filas.find((f) => f.id === 't1').visitas[0].situacion, 'cerrada');
  });

  it('en la semana cada visita cae en la columna de su día', () => {
    const agenda = armarAgenda({
      ...base,
      modo: 'semana',
      tickets: [
        servicio({ id: 'lun', Programado_Para: ts(LUNES_0000 + 9 * HORA) }),
        servicio({ id: 'mar', Programado_Para: ts(MARTES_2PM) }),
        servicio({ id: 'mar2', Programado_Para: ts(MARTES_2PM + 2 * HORA) }),
        servicio({ id: 'dom', Programado_Para: ts(LUNES_0000 + 6 * DIA + 10 * HORA) }),
        servicio({ id: 'proxLun', Programado_Para: ts(LUNES_0000 + 7 * DIA + HORA) }),
      ],
    });
    const fila = agenda.filas.find((f) => f.id === 't1');
    assert.equal(fila.dias.length, 7);
    assert.deepEqual(fila.dias.map((d) => d.map((v) => v.id)), [['lun'], ['mar', 'mar2'], [], [], [], [], ['dom']]);
    assert.equal(agenda.total, 4);
  });

  it('un técnico dado de baja aparece solo si tiene visitas en el periodo', () => {
    const sin = armarAgenda({ ...base, tickets: [] });
    assert.equal(sin.filas.some((f) => f.id === 't3'), false);
    const con = armarAgenda({ ...base, tickets: [servicio({ id: 'v', ID_Tecnico: 't3' })] });
    const fila = con.filas.find((f) => f.id === 't3');
    assert.equal(fila.inactivo, true);
    assert.equal(fila.nombre, 'Carlos');
  });

  it('un técnico que ya no está en el personal conserva el nombre que quedó en el ticket', () => {
    const agenda = armarAgenda({ ...base, tickets: [servicio({ ID_Tecnico: 'ya-no-existe', Tecnico_Nombre: 'Dora' })] });
    const fila = agenda.filas.find((f) => f.id === 'ya-no-existe');
    assert.equal(fila.nombre, 'Dora');
    assert.equal(fila.tecnico, null);
    assert.equal(fila.inactivo, true);
  });

  it('las filas de técnicos van en orden de nombre', () => {
    const personal = [
      { id: 'z', nombre: 'Zoe', rol: 'tecnico', estado: 'Activo' },
      { id: 'a', nombre: 'Alba', rol: 'tecnico', estado: 'Activo' },
      { id: 'm', nombre: 'Mario', rol: 'tecnico', estado: 'Activo' },
    ];
    assert.deepEqual(armarAgenda({ ...base, personal, tickets: [] }).filas.map((f) => f.nombre), ['Alba', 'Mario', 'Zoe']);
  });

  it('cuenta las visitas vencidas y cada una lleva su situación y su puntualidad', () => {
    const agenda = armarAgenda({
      ...base,
      ahora: MARTES_2PM + HORA,
      tickets: [
        servicio({ id: 'vencida' }),
        servicio({ id: 'tarde', Estado: 'En Progreso', Iniciado_En: ts(MARTES_2PM + 40 * MIN), Programado_Para: ts(MARTES_2PM) }),
        servicio({ id: 'futura', Programado_Para: ts(MARTES_2PM + 5 * HORA), ID_Tecnico: 't2' }),
      ],
    });
    assert.equal(agenda.vencidas, 1);
    const visitas = Object.fromEntries(agenda.filas.flatMap((f) => f.visitas).map((v) => [v.id, v]));
    assert.equal(visitas.vencida.situacion, 'vencida');
    assert.equal(visitas.vencida.puntualidad, null);
    assert.equal(visitas.tarde.situacion, 'enCurso');
    assert.equal(visitas.tarde.puntualidad.estado, 'tarde');
    assert.equal(visitas.futura.situacion, 'programada');
    assert.equal(agenda.filas.find((f) => f.id === 't1').vencidas, 1);
    assert.equal(agenda.filas.find((f) => f.id === 't2').vencidas, 0);
  });

  it('cuenta los servicios abiertos sin hora, sin importar el periodo ni los cancelados', () => {
    const agenda = armarAgenda({
      ...base,
      tickets: [
        servicio({ Programado_Para: undefined }),
        servicio({ Programado_Para: undefined, Estado: 'En Progreso' }),
        servicio({ Programado_Para: undefined, Estado: 'Cancelado' }),
        servicio({ Programado_Para: undefined, Estado: 'Cerrado' }),
        servicio({ Programado_Para: undefined, Tipo: undefined }),
        servicio({ Programado_Para: ts(MARTES_2PM + 30 * DIA) }),
      ],
    });
    assert.equal(agenda.sinHora, 2);
  });

  it('sin ancla usa el día de ahora y tolera listas ausentes', () => {
    const agenda = armarAgenda({ tickets: undefined, personal: undefined, modo: 'dia', ahora: MARTES_2PM });
    assert.equal(agenda.rango.desde, MARTES_0000);
    assert.deepEqual(agenda.filas, []);
    assert.equal(agenda.total, 0);
  });
});

describe('Agenda: filtro de especialidad', () => {
  const base = { personal: PERSONAL, modo: 'dia', ancla: MARTES_2PM, ahora: MARTES_2PM - 2 * HORA, toleranciaMin: 15 };

  it('muestra a los técnicos que trabajan la especialidad y oculta a los demás', () => {
    const agenda = armarAgenda({ ...base, tickets: [], especialidad: ELECTRICO });
    assert.deepEqual(agenda.filas.map((f) => f.id), ['t1']);
  });

  it('un técnico de otra especialidad aparece si tiene una visita de la elegida', () => {
    const agenda = armarAgenda({ ...base, tickets: [servicio({ id: 'v', ID_Tecnico: 't2', ID_Categoria_Falla: 'esp1' })], especialidad: ELECTRICO });
    assert.deepEqual(agenda.filas.map((f) => f.id), ['t1', 't2']);
  });

  it('muestra todas las visitas del técnico, también las de otra especialidad, para no hacerlo ver libre', () => {
    const agenda = armarAgenda({
      ...base,
      tickets: [servicio({ id: 'electrica' }), servicio({ id: 'plomeria', ID_Categoria_Falla: 'esp2', Programado_Para: ts(MARTES_2PM + HORA) })],
      especialidad: ELECTRICO,
    });
    assert.deepEqual(agenda.filas.find((f) => f.id === 't1').visitas.map((v) => v.id), ['electrica', 'plomeria']);
  });

  it('un técnico que no trabaja la especialidad y solo tiene visitas de otra no aparece', () => {
    const agenda = armarAgenda({ ...base, tickets: [servicio({ id: 'p', ID_Tecnico: 't2', ID_Categoria_Falla: 'esp2' })], especialidad: ELECTRICO });
    assert.equal(agenda.filas.some((f) => f.id === 't2'), false);
  });

  it('la fila «Sin técnico» solo trae los servicios de la especialidad elegida', () => {
    const agenda = armarAgenda({
      ...base,
      tickets: [
        servicio({ id: 'e', ID_Tecnico: undefined }),
        servicio({ id: 'p', ID_Tecnico: undefined, ID_Categoria_Falla: 'esp2' }),
      ],
      especialidad: ELECTRICO,
    });
    assert.deepEqual(agenda.filas[0].visitas.map((v) => v.id), ['e']);
    assert.equal(agenda.sinTecnico, 1);
  });

  it('el total y las vencidas cuentan solo lo que se muestra', () => {
    const agenda = armarAgenda({
      ...base,
      ahora: MARTES_2PM + HORA,
      tickets: [servicio({ id: 'a' }), servicio({ id: 'b', ID_Tecnico: 't2', ID_Categoria_Falla: 'esp2' })],
      especialidad: ELECTRICO,
    });
    assert.equal(agenda.total, 1);
    assert.equal(agenda.vencidas, 1);
  });
});

describe('Agenda: pureza del módulo', () => {
  it('no importa Firebase ni React', () => {
    const fuente = readFileSync(new URL('../../src/utils/agendaServicios.js', import.meta.url), 'utf8');
    assert.equal(/from ['"](firebase|react)/.test(fuente), false);
  });
});

describe('Agenda: permisos y menú', () => {
  it('la administración ve la Agenda solo con «Servicios en campo» activo', () => {
    ['socio', 'administrador'].forEach((rol) => {
      assert.equal(seccionesPermitidas(rol, { serviciosEnCampo: true }).includes('agenda'), true);
      assert.equal(seccionesPermitidas(rol, { serviciosEnCampo: false }).includes('agenda'), false);
      assert.equal(seccionesPermitidas(rol).includes('agenda'), false);
    });
  });

  it('un valor que no es exactamente true no la activa', () => {
    ['true', 1, null, undefined, {}].forEach((valor) => {
      assert.equal(seccionesPermitidas('socio', { serviciosEnCampo: valor }).includes('agenda'), false);
    });
  });

  it('el técnico, el empleado y un rol sin resolver nunca la ven', () => {
    ['tecnico', 'empleado', undefined, null, 'otro'].forEach((rol) => {
      assert.equal(seccionesPermitidas(rol, { serviciosEnCampo: true }).includes('agenda'), false);
    });
  });

  it('apagar el interruptor no quita ninguna otra sección ni cambia la sección inicial', () => {
    const sin = seccionesPermitidas('socio', { serviciosEnCampo: false });
    const con = seccionesPermitidas('socio', { serviciosEnCampo: true });
    assert.deepEqual(con.filter((seccion) => seccion !== 'agenda'), sin);
    assert.equal(seccionInicial('socio'), 'inicio');
    assert.deepEqual(seccionesPermitidas('tecnico'), SECCIONES_POR_ROL.tecnico);
    assert.equal(esRolGerencial('administrador'), true);
  });

  it('la Agenda va justo después de las Bandejas, en el grupo «Operativo» del menú', () => {
    const con = seccionesPermitidas('administrador', { serviciosEnCampo: true });
    assert.equal(con.indexOf('agenda'), con.indexOf('tickets') + 1);
    const menu = readFileSync(new URL('../../src/components/panel/BarraLateral.jsx', import.meta.url), 'utf8');
    assert.match(menu, /clave: 'operativo'[^\n]*secciones: \['mistareas', 'tickets', 'agenda', 'nuevo'\]/);
    const mapa = readFileSync(new URL('../../src/components/panel/secciones.js', import.meta.url), 'utf8');
    assert.match(mapa, /agenda: \{ es: 'Agenda', en: 'Agenda', icono: CalendarDays \}/);
  });

  it('el Panel solo ofrece la Agenda con el interruptor activo y respeta la URL mientras la cuenta carga', () => {
    const panel = readFileSync(new URL('../../src/components/Panel.jsx', import.meta.url), 'utf8');
    assert.match(panel, /const serviciosEnCampoActivo = cuenta \? leerConfiguracion\(cuenta\)\.serviciosEnCampo : false;/);
    assert.match(panel, /seccionesPermitidas\(rolSesion, \{ serviciosEnCampo: cuenta \? serviciosEnCampoActivo : true \}\)/);
    assert.match(panel, /serviciosEnCampo=\{serviciosEnCampoActivo\}/);
  });
});

describe('Agenda: textos en español e inglés', () => {
  const evaluarTextos = (ruta) => {
    const fuente = readFileSync(new URL(ruta, import.meta.url), 'utf8');
    const bloque = fuente.match(/const TEXTOS = (\{[\s\S]*?\n\});/);
    assert.ok(bloque, `no se encontró TEXTOS en ${ruta}`);
    return new Function(`return (${bloque[1]});`)();
  };
  const claves = (valor, ruta = '') => (valor && typeof valor === 'object'
    ? Object.entries(valor).flatMap(([clave, hijo]) => claves(hijo, `${ruta}.${clave}`))
    : [ruta]);
  // Un texto con función se prueba con argumentos de ejemplo: 0, 1 y 3 (singular, plural y sin elementos).
  const cadenas = (valor) => (typeof valor === 'function'
    ? [0, 1, 3].flatMap((n) => [valor(n, n)])
    : (valor && typeof valor === 'object' ? Object.values(valor).flatMap(cadenas) : [valor]));

  ['../../src/components/panel/SeccionAgenda.jsx', '../../src/components/panel/agenda/VistasAgenda.jsx', '../../src/components/panel/agenda/TarjetaVisita.jsx'].forEach((ruta) => {
    it(`${ruta.split('/').pop()}: mismas claves en ambos idiomas y ninguna cadena vacía`, () => {
      const textos = evaluarTextos(ruta);
      assert.deepEqual(claves(textos.es).sort(), claves(textos.en).sort());
      ['es', 'en'].forEach((idioma) => cadenas(textos[idioma]).forEach((cadena) => {
        assert.equal(typeof cadena, 'string');
        assert.notEqual(cadena.trim(), '');
        assert.equal(/undefined|NaN|\[object/.test(cadena), false, `texto roto: ${cadena}`);
        assert.equal(/!/.test(cadena), false, `sin exclamaciones (RD-086): ${cadena}`);
      }));
    });
  });
});
