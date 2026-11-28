// Verificación del servicio en campo, parte de datos (RD-083, RD-084). Sin Firebase ni navegador: las marcas de tiempo
// son dobles de prueba. Incluye comprobaciones de que las reglas (`firestore.rules`) y este módulo no se separen.
// Se ejecuta con `npm run test:unidad`.
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ERRORES_SERVICIO,
  LIMITES_SERVICIO,
  MARGEN_ADELANTE_MS,
  MARGEN_ATRAS_MS,
  EVENTO_EN_CAMINO,
  TIPO_SERVICIO_CAMPO,
  armarEnCamino,
  armarServicioCampo,
  esServicioEnCampo,
  leerProgramado,
  puedeMarcarEnCamino,
  tecnicosParaServicio,
  validarServicio,
} from '../../src/utils/servicioCampo.js';
import { leerConfiguracion } from '../../src/utils/configuracionCuenta.js';
import { PREDICADOS_BANDEJA, TIPOS_BANDEJA, coincideConTipo } from '../../src/utils/bandejaTickets.js';

const AHORA = Date.UTC(2026, 10, 24, 15, 0, 0);
const DIA = 86400000;
const valido = (extra = {}) => ({
  cliente: 'Clínica del Norte', direccion: 'Calle 10 # 20-30, Medellín', descripcion: 'Revisar el aire acondicionado del cuarto frío', ...extra,
});
const marcas = { ahora: () => 'SERVIDOR', aMarca: (fecha) => `TS:${fecha.toISOString()}` };
const base = { idTicket: 't1', idCuenta: 'c1', uid: 'adminA', ...valido() };

describe('Tipo de ticket', () => {
  it('solo el servicio en campo lleva el tipo; el trabajo interno no lo tiene', () => {
    assert.equal(esServicioEnCampo({ Tipo: TIPO_SERVICIO_CAMPO }), true);
    assert.equal(esServicioEnCampo({ Origen: 'MANUAL' }), false);
    assert.equal(esServicioEnCampo({ Tipo: 'INTERNO' }), false);
    assert.equal(esServicioEnCampo(null), false);
  });
});

describe('Validación del formulario', () => {
  it('acepta un servicio completo, con o sin hora programada', () => {
    assert.deepEqual(validarServicio(valido(), AHORA), []);
    assert.deepEqual(validarServicio(valido({ programadoPara: new Date(AHORA + 2 * DIA) }), AHORA), []);
    assert.deepEqual(validarServicio(valido({ programadoPara: null }), AHORA), []);
  });

  it('pide cliente, dirección y una descripción de al menos 10 caracteres', () => {
    assert.deepEqual(validarServicio(valido({ cliente: '   ' }), AHORA), ['sinCliente']);
    assert.deepEqual(validarServicio(valido({ direccion: '' }), AHORA), ['sinDireccion']);
    assert.deepEqual(validarServicio(valido({ descripcion: 'corta' }), AHORA), ['descripcionCorta']);
    assert.deepEqual(validarServicio({}, AHORA), ['sinCliente', 'sinDireccion', 'descripcionCorta']);
  });

  it('la hora programada debe ser una fecha real y estar dentro del margen', () => {
    assert.deepEqual(validarServicio(valido({ programadoPara: new Date('no es fecha') }), AHORA), ['fechaInvalida']);
    assert.deepEqual(validarServicio(valido({ programadoPara: '2026-12-01' }), AHORA), ['fechaInvalida']);
    assert.deepEqual(validarServicio(valido({ programadoPara: new Date(AHORA - MARGEN_ATRAS_MS - 1) }), AHORA), ['fechaFueraDeRango']);
    assert.deepEqual(validarServicio(valido({ programadoPara: new Date(AHORA - MARGEN_ATRAS_MS) }), AHORA), []);
    assert.deepEqual(validarServicio(valido({ programadoPara: new Date(AHORA + MARGEN_ADELANTE_MS + 1) }), AHORA), ['fechaFueraDeRango']);
    assert.deepEqual(validarServicio(valido({ programadoPara: new Date(AHORA + MARGEN_ADELANTE_MS) }), AHORA), []);
  });

  it('todo error que devuelve está en la lista que la interfaz traduce', () => {
    const errores = validarServicio({ programadoPara: new Date('x') }, AHORA);
    for (const e of errores) assert.ok(ERRORES_SERVICIO.includes(e), e);
  });

  it('el margen de la interfaz cabe dentro del de las reglas (1 día atrás, 365 adelante)', () => {
    assert.ok(MARGEN_ATRAS_MS < DIA);
    assert.ok(MARGEN_ADELANTE_MS < 365 * DIA);
  });
});

describe('Documento del servicio', () => {
  it('lo mínimo: cliente, dirección y descripción, sin técnico ni hora', () => {
    const d = armarServicioCampo(base, marcas);
    assert.deepEqual(Object.keys(d).sort(), [
      'Cliente', 'Creado_En', 'Descripcion', 'Direccion', 'Estado', 'ID_Ticket', 'Impacto', 'Origen', 'Tipo', 'Titulo_Autogenerado', 'idCuenta',
    ]);
    assert.equal(d.Tipo, 'SERVICIO_CAMPO');
    assert.equal(d.Estado, 'Abierto');
    assert.equal(d.Origen, 'MANUAL');
    assert.equal(d.Impacto, 'Medio');
    assert.equal(d.Titulo_Autogenerado, 'Clínica del Norte');
    assert.equal(d.Creado_En, 'SERVIDOR');
  });

  it('con hora programada, especialidad, técnico, impacto y quién reporta', () => {
    const d = armarServicioCampo({
      ...base, impacto: 'Alto', programadoPara: new Date(AHORA + DIA), reportante: ' Marta  Ríos ',
      categoria: { id: 'esp1', nombre: 'Aire acondicionado' }, tecnico: { id: 'tec1', nombre: 'Ana Torres' },
    }, marcas);
    assert.equal(d.Impacto, 'Alto');
    assert.equal(d.Programado_Para, `TS:${new Date(AHORA + DIA).toISOString()}`);
    assert.equal(d.Reportante_Nombre, 'Marta Ríos');
    assert.deepEqual([d.ID_Categoria_Falla, d.Categoria_Nombre], ['esp1', 'Aire acondicionado']);
    assert.deepEqual([d.ID_Tecnico, d.Tecnico_Nombre, d.Asignado_En, d.Asignado_Por, d.Origen_Asignacion], ['tec1', 'Ana Torres', 'SERVIDOR', 'adminA', 'MANUAL']);
  });

  it('un impacto desconocido vuelve a «Medio» y los textos se limpian y se acotan', () => {
    const largo = 'x'.repeat(500);
    const d = armarServicioCampo({ ...base, impacto: 'Urgentísimo', cliente: `  ${largo}  `, direccion: largo, descripcion: ` ${largo}${largo} ` }, marcas);
    assert.equal(d.Impacto, 'Medio');
    assert.equal(d.Cliente.length, LIMITES_SERVICIO.cliente);
    assert.equal(d.Direccion.length, LIMITES_SERVICIO.direccion);
    assert.equal(d.Descripcion.length, LIMITES_SERVICIO.descripcionMax);
  });

  it('una hora programada inválida no se envía', () => {
    const d = armarServicioCampo({ ...base, programadoPara: new Date('x') }, marcas);
    assert.equal('Programado_Para' in d, false);
  });
});

describe('Coherencia con firestore.rules', () => {
  const reglas = readFileSync('firestore.rules', 'utf8');
  const inicio = reglas.indexOf('function reporteServicioCampoValido()');
  const fin = reglas.indexOf('function reasigna(', inicio);
  const cuerpo = reglas.slice(inicio, fin);

  it('la función de las reglas existe y está entre las que permiten crear un ticket', () => {
    assert.ok(inicio > 0 && fin > inicio);
    assert.match(reglas, /allow create: if reporteQRValido\(\) \|\| reporteManualValido\(\) \|\| reporteServicioCampoValido\(\);/);
  });

  it('cada campo que escribe `armarServicioCampo` está permitido por las reglas', () => {
    const d = armarServicioCampo({
      ...base, reportante: 'Marta', programadoPara: new Date(AHORA + DIA),
      categoria: { id: 'e', nombre: 'E' }, tecnico: { id: 't', nombre: 'T' },
    }, marcas);
    const permitidos = cuerpo.slice(cuerpo.indexOf('hasOnly(['), cuerpo.indexOf(']', cuerpo.indexOf('hasOnly([')));
    for (const campo of Object.keys(d)) assert.ok(permitidos.includes(`'${campo}'`), `falta «${campo}» en hasOnly`);
  });

  it('los límites del módulo son los de las reglas', () => {
    assert.match(cuerpo, new RegExp(`d\\.Cliente\\.size\\(\\) <= ${LIMITES_SERVICIO.cliente}`));
    assert.match(cuerpo, new RegExp(`d\\.Direccion\\.size\\(\\) <= ${LIMITES_SERVICIO.direccion}`));
    assert.match(cuerpo, new RegExp(`d\\.Descripcion\\.size\\(\\) >= ${LIMITES_SERVICIO.descripcionMin}`));
    assert.match(cuerpo, new RegExp(`d\\.Descripcion\\.size\\(\\) <= ${LIMITES_SERVICIO.descripcionMax}`));
    assert.match(cuerpo, /duration\.value\(1, 'd'\)/);
    assert.match(cuerpo, /duration\.value\(365, 'd'\)/);
  });

  it('el motor automático y la Bandeja abierta quedan cerrados a los servicios en campo', () => {
    assert.match(reglas, /resource\.data\.get\('Tipo', 'INTERNO'\) != 'SERVICIO_CAMPO'\n\s+&& resource\.data\.get\('ID_Tecnico', null\) == null/);
    assert.match(reglas, /\(!tomaDeLaBandeja \|\| resource\.data\.get\('Tipo', 'INTERNO'\) != 'SERVICIO_CAMPO'\)/);
  });

  it('el interruptor «Servicios en campo» es un campo permitido y booleano de la cuenta', () => {
    assert.match(reglas, /'saludSinAsignarMin', 'serviciosEnCampo', 'toleranciaPuntualidadMin',/);
    assert.match(reglas, /d\.get\('serviciosEnCampo', false\) is bool/);
    assert.match(cuerpo, /cuenta\.get\('serviciosEnCampo', false\) == true/);
  });
});

describe('Interruptor de la cuenta (lectura de la configuración)', () => {
  it('viene apagado en cuentas anteriores y solo se enciende con un true explícito', () => {
    assert.equal(leerConfiguracion(undefined).serviciosEnCampo, false);
    assert.equal(leerConfiguracion({}).serviciosEnCampo, false);
    assert.equal(leerConfiguracion({ serviciosEnCampo: 'true' }).serviciosEnCampo, false);
    assert.equal(leerConfiguracion({ serviciosEnCampo: 1 }).serviciosEnCampo, false);
    assert.equal(leerConfiguracion({ serviciosEnCampo: false }).serviciosEnCampo, false);
    assert.equal(leerConfiguracion({ serviciosEnCampo: true }).serviciosEnCampo, true);
  });

  it('encenderlo no cambia el resto de la configuración', () => {
    const sin = leerConfiguracion({ slaBaseHoras: 12, autoAsignacion: false });
    const con = leerConfiguracion({ slaBaseHoras: 12, autoAsignacion: false, serviciosEnCampo: true });
    assert.deepEqual({ ...con, serviciosEnCampo: false }, sin);
  });
});

describe('Fecha y hora programadas (lo que escribe la persona)', () => {
  it('sin fecha ni hora, el servicio queda sin hora programada', () => {
    assert.deepEqual(leerProgramado('', ''), { estado: 'vacio', fecha: null });
    assert.deepEqual(leerProgramado(undefined, null), { estado: 'vacio', fecha: null });
    assert.deepEqual(leerProgramado('  ', ' '), { estado: 'vacio', fecha: null });
  });

  it('con solo una de las dos, pide la que falta', () => {
    assert.equal(leerProgramado('2026-12-03', '').estado, 'sinHora');
    assert.equal(leerProgramado('', '14:30').estado, 'sinFecha');
  });

  it('une fecha y hora en la hora local del dispositivo', () => {
    const lectura = leerProgramado('2026-12-03', '14:30');
    assert.equal(lectura.estado, 'ok');
    assert.ok(lectura.fecha instanceof Date);
    assert.equal(lectura.fecha.getFullYear(), 2026);
    assert.equal(lectura.fecha.getMonth(), 11);
    assert.equal(lectura.fecha.getDate(), 3);
    assert.equal(lectura.fecha.getHours(), 14);
    assert.equal(lectura.fecha.getMinutes(), 30);
  });

  it('rechaza fechas que no existen y formatos raros', () => {
    assert.equal(leerProgramado('2026-02-30', '10:00').estado, 'invalido');
    assert.equal(leerProgramado('2026-13-01', '10:00').estado, 'invalido');
    assert.equal(leerProgramado('2026-12-03', '25:00').estado, 'invalido');
    assert.equal(leerProgramado('3/12/2026', '10:00').estado, 'invalido');
    assert.equal(leerProgramado('2026-12-03', '10:00 pm').estado, 'invalido');
  });

  it('el resultado se valida con los mismos márgenes que las reglas', () => {
    const ahora = Date.UTC(2026, 10, 24, 15, 0, 0);
    const ok = leerProgramado('2026-12-03', '14:30').fecha;
    assert.deepEqual(validarServicio({ ...valido(), programadoPara: ok }, ahora), []);
    const lejos = leerProgramado('2028-01-01', '08:00').fecha;
    assert.deepEqual(validarServicio({ ...valido(), programadoPara: lejos }, ahora), ['fechaFueraDeRango']);
  });
});

describe('Técnicos a quienes se puede dar un servicio', () => {
  const electrico = { id: 'esp-e', nombre: 'Eléctrico' };
  const personal = [
    { id: 'p3', nombre: 'Zoila', rol: 'tecnico', estado: 'Activo', ID_Especialidades: ['esp-e'] },
    { id: 'p1', nombre: 'Ana', rol: 'tecnico', estado: 'Activo', ID_Especialidades: ['esp-h'] },
    { id: 'p2', nombre: 'Beto', rol: 'tecnico', estado: 'Activo', ID_Especialidades: ['esp-e', 'esp-h'] },
    { id: 'p4', nombre: 'Carlos', rol: 'tecnico', estado: 'Inactivo', ID_Especialidades: ['esp-e'] },
    { id: 'p5', nombre: 'Dora', rol: 'administrador', estado: 'Activo' },
    { id: 'p6', nombre: 'Eli', rol: 'empleado', estado: 'Activo' },
  ];

  it('sin especialidad, todos los técnicos activos, por nombre; nunca administradores ni inactivos', () => {
    const { propios, otros } = tecnicosParaServicio(personal);
    assert.deepEqual(propios.map((p) => p.id), ['p1', 'p2', 'p3']);
    assert.deepEqual(otros, []);
  });

  it('con especialidad, primero quienes la trabajan y después el resto', () => {
    const { propios, otros } = tecnicosParaServicio(personal, electrico);
    assert.deepEqual(propios.map((p) => p.id), ['p2', 'p3']);
    assert.deepEqual(otros.map((p) => p.id), ['p1']);
  });

  it('un registro sin rol cuenta como técnico (cuentas anteriores) y una lista ausente no falla', () => {
    assert.deepEqual(tecnicosParaServicio([{ id: 'x', nombre: 'Xia', estado: 'Activo' }]).propios.map((p) => p.id), ['x']);
    assert.deepEqual(tecnicosParaServicio(undefined), { propios: [], otros: [] });
  });
});

describe('Bandeja: filtro «Tipo» y lugar de los servicios', () => {
  const sede = { id: 'a', Estado: 'Abierto', Origen: 'MANUAL' };
  const campo = { id: 'b', Estado: 'Abierto', Tipo: TIPO_SERVICIO_CAMPO, Cliente: 'Clínica del Norte' };

  it('«todos» deja pasar todo; «En sedes» y «En campo» se excluyen entre sí', () => {
    assert.deepEqual(TIPOS_BANDEJA, ['SEDES', 'CAMPO']);
    assert.equal(coincideConTipo(sede, ''), true);
    assert.equal(coincideConTipo(campo, ''), true);
    assert.equal(coincideConTipo(sede, 'SEDES'), true);
    assert.equal(coincideConTipo(campo, 'SEDES'), false);
    assert.equal(coincideConTipo(campo, 'CAMPO'), true);
    assert.equal(coincideConTipo(sede, 'CAMPO'), false);
  });

  it('un servicio sin técnico queda en la pestaña «Bandeja abierta» de la administración y uno asignado, en «Asignados»', () => {
    assert.equal(PREDICADOS_BANDEJA.abierta(campo), true);
    assert.equal(PREDICADOS_BANDEJA.asignados({ ...campo, ID_Tecnico: 't1' }), true);
    assert.equal(PREDICADOS_BANDEJA.abierta({ ...campo, ID_Tecnico: 't1' }), false);
  });
});

describe('«En camino»: quién puede marcarlo y qué se escribe', () => {
  const tecnico = { id: 'p1', nombre: 'Ana  Ruiz' };
  const servicio = { id: 't1', idCuenta: 'c1', Tipo: TIPO_SERVICIO_CAMPO, Estado: 'Abierto', ID_Tecnico: 'p1', Cliente: 'Clínica del Norte' };

  it('solo el técnico asignado, en un servicio abierto y sin marca previa', () => {
    assert.equal(puedeMarcarEnCamino(servicio, tecnico), true);
    assert.equal(puedeMarcarEnCamino({ ...servicio, ID_Tecnico: 'p2' }, tecnico), false);
    assert.equal(puedeMarcarEnCamino({ ...servicio, ID_Tecnico: undefined }, tecnico), false);
    assert.equal(puedeMarcarEnCamino({ ...servicio, En_Camino_En: 'ya' }, tecnico), false);
    assert.equal(puedeMarcarEnCamino({ ...servicio, Estado: 'En Progreso' }, tecnico), false);
    assert.equal(puedeMarcarEnCamino({ ...servicio, Estado: 'Cerrado' }, tecnico), false);
    assert.equal(puedeMarcarEnCamino({ ...servicio, Tipo: undefined }, tecnico), false);
    assert.equal(puedeMarcarEnCamino(servicio, null), false);
    assert.equal(puedeMarcarEnCamino(null, tecnico), false);
  });

  it('el cambio del ticket solo toca `En_Camino_En` y el contador, que avanza uno', () => {
    const { cambios, idRegistro } = armarEnCamino({ ticket: servicio, tecnico, uid: 'uidA' }, marcas);
    assert.deepEqual(cambios, { En_Camino_En: 'SERVIDOR', Num_Eventos: 1 });
    assert.equal(idRegistro, 't1_e1');
    const otro = armarEnCamino({ ticket: { ...servicio, Num_Eventos: 4 }, tecnico, uid: 'uidA' }, marcas);
    assert.deepEqual(otro.cambios, { En_Camino_En: 'SERVIDOR', Num_Eventos: 5 });
    assert.equal(otro.idRegistro, 't1_e5');
  });

  it('el registro de la bitácora lleva el tipo y el motivo del evento, el actor y la hora del servidor', () => {
    const { registro } = armarEnCamino({ ticket: servicio, tecnico, uid: 'uidA' }, marcas);
    assert.deepEqual(registro, {
      idCuenta: 'c1', ID_Ticket: 't1', Tipo: EVENTO_EN_CAMINO, Actor_UID: 'uidA', Actor_Nombre: 'Ana Ruiz',
      Motivo_Codigo: EVENTO_EN_CAMINO, Creado_En: 'SERVIDOR',
    });
  });

  describe('coherencia con firestore.rules', () => {
    const reglas = readFileSync('firestore.rules', 'utf8');
    const iniciar = reglas.indexOf('function enCaminoTecnicoValido()');
    const cuerpo = reglas.slice(iniciar, reglas.indexOf('\n      }\n', iniciar));
    const iniciarEvento = reglas.indexOf('function eventoEjecucionValido()');
    const evento = reglas.slice(iniciarEvento, reglas.indexOf('\n      }\n', iniciarEvento));

    it('la función existe y el técnico la usa para actualizar su ticket', () => {
      assert.ok(iniciar > 0);
      assert.match(reglas, /inicioTecnicoValido\(\) \|\| suspensionTecnicoValida\(\) \|\| cierreTecnicoValido\(\) \|\| enCaminoTecnicoValido\(\)/);
    });

    it('cada campo que escribe `armarEnCamino` está permitido y con la hora del servidor', () => {
      const { cambios, registro } = armarEnCamino({ ticket: servicio, tecnico, uid: 'u' }, marcas);
      assert.match(cuerpo, new RegExp(`cambios\\.hasOnly\\(\\[${Object.keys(cambios).map((k) => `'${k}'`).join(', ')}\\]\\)`));
      assert.match(cuerpo, /d\.En_Camino_En == request\.time/);
      const permitidos = evento.slice(evento.indexOf('hasOnly(['), evento.indexOf(']', evento.indexOf('hasOnly([')));
      for (const campo of Object.keys(registro)) assert.ok(permitidos.includes(`'${campo}'`), `falta «${campo}» en el registro`);
      assert.match(evento, new RegExp(`d\\.Tipo in \\[[^\\]]*'${EVENTO_EN_CAMINO}'`));
      assert.match(evento, new RegExp(`d\\.Motivo_Codigo == '${EVENTO_EN_CAMINO}'`));
    });

    it('las reglas piden lo mismo que `puedeMarcarEnCamino`: servicio, abierto, asignado, activo y sin marca previa', () => {
      assert.match(cuerpo, /resource\.data\.get\('Tipo', 'INTERNO'\) == 'SERVICIO_CAMPO'/);
      assert.match(cuerpo, /resource\.data\.Estado == 'Abierto'/);
      assert.match(cuerpo, /resource\.data\.get\('ID_Tecnico', null\) is string/);
      assert.match(cuerpo, /resource\.data\.get\('En_Camino_En', null\) == null/);
      assert.match(cuerpo, /yo\.uidAuth == request\.auth\.uid/);
      assert.match(cuerpo, /yo\.get\('estado', null\) == 'Activo'/);
      assert.match(cuerpo, /existsAfter\(registro\)/);
    });
  });
});
