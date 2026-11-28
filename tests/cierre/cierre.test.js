// Verificación de la evidencia fotográfica y del cierre de tarea (Paso 3.3 · 1A, RN-301).
// Sin navegador ni Firebase: el códec de imagen es un doble de prueba. Se ejecuta con `npm run test:unidad`.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CALIDADES,
  MAX_BYTES_ENTRADA,
  MAX_BYTES_SALIDA,
  MAX_LADO,
  MAX_REDUCCIONES,
  bytesDeBase64,
  calcularDimensiones,
  reducirImagen,
  urlDeEvidencia,
  validarArchivoImagen,
} from '../../src/utils/evidenciaFoto.js';
import { enriquecerEventoDeTicket, nombreDePersonal } from '../../src/utils/actividadInicio.js';
import { seguimientoDeTicket } from '../../src/utils/seguimientoTicket.js';
import { avisoSinConexion, causaDeEvento, textoDeEvento } from '../../src/components/panel/inicio/eventos.js';
import { CAUSAS_FALLA, CAUSA_NO_INDICADA, ETIQUETAS_CAUSA, esCausaValida, etiquetaCausa, motivoNoCerrable } from '../../src/utils/cierreTarea.js';

const archivo = (extra = {}) => ({ size: 3_000_000, type: 'image/jpeg', ...extra });

describe('Validación del archivo elegido', () => {
  it('acepta una imagen de tamaño razonable', () => {
    assert.equal(validarArchivoImagen(archivo()), null);
    assert.equal(validarArchivoImagen(archivo({ type: 'image/png' })), null);
  });

  it('rechaza lo que no es una imagen, lo vacío y lo desmesurado', () => {
    assert.equal(validarArchivoImagen(undefined), 'sinArchivo');
    assert.equal(validarArchivoImagen({}), 'sinArchivo');
    assert.equal(validarArchivoImagen(archivo({ type: 'application/pdf' })), 'noEsImagen');
    assert.equal(validarArchivoImagen(archivo({ type: '' })), 'noEsImagen');
    assert.equal(validarArchivoImagen(archivo({ size: MAX_BYTES_ENTRADA + 1 })), 'muyGrande');
    assert.equal(validarArchivoImagen(archivo({ size: MAX_BYTES_ENTRADA })), null);
  });
});

describe('Dimensiones', () => {
  it('reduce una foto de cámara manteniendo la proporción', () => {
    assert.deepEqual(calcularDimensiones(4000, 3000), { ancho: 1280, alto: 960 });
    assert.deepEqual(calcularDimensiones(3000, 4000), { ancho: 960, alto: 1280 });
  });

  it('nunca amplía una imagen pequeña', () => {
    assert.deepEqual(calcularDimensiones(800, 600), { ancho: 800, alto: 600 });
    assert.deepEqual(calcularDimensiones(MAX_LADO, MAX_LADO), { ancho: MAX_LADO, alto: MAX_LADO });
  });

  it('con medidas inválidas devuelve 1×1 y no revienta', () => {
    assert.deepEqual(calcularDimensiones(0, 100), { ancho: 1, alto: 1 });
    assert.deepEqual(calcularDimensiones(NaN, NaN), { ancho: 1, alto: 1 });
  });

  it('una imagen muy alargada no queda en 0 px', () => {
    const { ancho, alto } = calcularDimensiones(12000, 10);
    assert.equal(ancho, 1280);
    assert.ok(alto >= 1);
  });
});

describe('Base64 y dirección de datos', () => {
  it('cuenta los bytes reales, con y sin relleno', () => {
    assert.equal(bytesDeBase64(''), 0);
    assert.equal(bytesDeBase64(undefined), 0);
    assert.equal(bytesDeBase64(Buffer.from('abc').toString('base64')), 3);
    assert.equal(bytesDeBase64(Buffer.from('abcd').toString('base64')), 4);
    assert.equal(bytesDeBase64(Buffer.from('abcde').toString('base64')), 5);
    const grande = Buffer.alloc(150000, 7);
    assert.equal(bytesDeBase64(grande.toString('base64')), 150000);
  });

  it('el límite de salida cabe en el tope de caracteres que exigen las reglas (200.000)', () => {
    const maximo = Buffer.alloc(MAX_BYTES_SALIDA, 1).toString('base64');
    assert.ok(maximo.length <= 200000);
    assert.ok(maximo.length >= MAX_BYTES_SALIDA);
  });

  it('arma la dirección que entiende <img>', () => {
    assert.equal(urlDeEvidencia('image/jpeg', 'AAAA'), 'data:image/jpeg;base64,AAAA');
  });
});

// Códec de prueba: el peso de la salida depende de la calidad y del área, como en un JPEG real.
const codecFalso = ({ ancho = 4000, alto = 3000, pesoPorPixel = 0.6, falla = false } = {}) => {
  const llamadas = [];
  let liberada = 0;
  return {
    llamadas,
    get liberada() { return liberada; },
    decodificar: async () => {
      if (falla) throw new Error('no se pudo leer');
      return { ancho, alto, liberar: () => { liberada += 1; } };
    },
    codificar: async (_imagen, a, h, calidad) => {
      llamadas.push({ ancho: a, alto: h, calidad });
      const bytes = Math.round(a * h * pesoPorPixel * calidad);
      return { datos: 'QQ==', bytes };
    },
  };
};

describe('Reducción hasta que quepa', () => {
  it('una imagen que ya cabe se guarda con la primera calidad y sin reducir', async () => {
    const codec = codecFalso({ ancho: 600, alto: 400, pesoPorPixel: 0.3 });
    const salida = await reducirImagen(archivo(), codec);
    assert.equal(salida.mime, 'image/jpeg');
    assert.deepEqual([salida.ancho, salida.alto], [600, 400]);
    assert.equal(codec.llamadas.length, 1);
    assert.equal(codec.llamadas[0].calidad, CALIDADES[0]);
    assert.ok(salida.bytes <= MAX_BYTES_SALIDA);
  });

  it('una foto de cámara baja la calidad antes de bajar el tamaño', async () => {
    const codec = codecFalso({ pesoPorPixel: 0.15 });
    const salida = await reducirImagen(archivo(), codec);
    assert.ok(salida.bytes <= MAX_BYTES_SALIDA);
    assert.equal(salida.ancho, 1280);
    assert.ok(codec.llamadas.every((l) => l.ancho === 1280));
  });

  it('si ninguna calidad alcanza, reduce las dimensiones un 25 % y vuelve a intentar', async () => {
    const codec = codecFalso({ pesoPorPixel: 0.5 });
    const salida = await reducirImagen(archivo(), codec);
    assert.ok(salida.bytes <= MAX_BYTES_SALIDA);
    assert.ok(salida.ancho < 1280);
    assert.ok(codec.llamadas.some((l) => l.ancho === 960));
  });

  it('si no hay forma de que quepa, falla con «noReduce» y libera la imagen', async () => {
    const codec = codecFalso({ pesoPorPixel: 500 });
    await assert.rejects(() => reducirImagen(archivo(), codec), { message: 'noReduce' });
    assert.equal(codec.liberada, 1);
    assert.equal(codec.llamadas.length, CALIDADES.length * (MAX_REDUCCIONES + 1));
  });

  it('una imagen que no se puede leer falla con «ilegible»', async () => {
    await assert.rejects(() => reducirImagen(archivo(), codecFalso({ falla: true })), { message: 'ilegible' });
  });

  it('un archivo inválido ni siquiera llega al códec', async () => {
    const codec = codecFalso();
    await assert.rejects(() => reducirImagen(archivo({ type: 'text/plain' }), codec), { message: 'noEsImagen' });
    assert.equal(codec.llamadas.length, 0);
  });

  it('libera la imagen también cuando todo sale bien', async () => {
    const codec = codecFalso({ ancho: 100, alto: 100, pesoPorPixel: 0.1 });
    await reducirImagen(archivo(), codec);
    assert.equal(codec.liberada, 1);
  });
});

describe('Cierre de tarea', () => {
  it('solo se cierra una tarea en curso y no suspendida', () => {
    assert.equal(motivoNoCerrable({ Estado: 'En Progreso' }), null);
    assert.equal(motivoNoCerrable({ Estado: 'Abierto' }), 'noEnCurso');
    assert.equal(motivoNoCerrable({ Estado: 'Cerrado' }), 'noEnCurso');
    assert.equal(motivoNoCerrable({ Estado: 'Cancelado' }), 'noEnCurso');
    assert.equal(motivoNoCerrable(undefined), 'noEnCurso');
    assert.equal(motivoNoCerrable({ Estado: 'En Progreso', Suspension_Tipo: 'PAUSA' }), 'suspendida');
    assert.equal(motivoNoCerrable({ Estado: 'En Progreso', Suspension_Tipo: 'BLOQUEO' }), 'suspendida');
  });

  it('la lista de causas es cerrada, sin repetidos y no incluye el código de «no indicada»', () => {
    assert.equal(new Set(CAUSAS_FALLA).size, CAUSAS_FALLA.length);
    assert.equal(CAUSAS_FALLA.length, 8);
    assert.equal(esCausaValida('MAL_USO'), true);
    assert.equal(esCausaValida('ME_DIO_PEREZA'), false);
    assert.equal(esCausaValida(CAUSA_NO_INDICADA), false);
    assert.equal(esCausaValida(undefined), false);
  });

  it('las causas coinciden con las de firestore.rules', async () => {
    const { readFileSync } = await import('node:fs');
    const reglas = readFileSync('firestore.rules', 'utf8');
    for (const causa of CAUSAS_FALLA) assert.ok(reglas.includes(`'${causa}'`), `falta ${causa} en las reglas`);
  });

  it('los topes de la imagen coinciden con los de firestore.rules', async () => {
    const { readFileSync } = await import('node:fs');
    const reglas = readFileSync('firestore.rules', 'utf8');
    assert.ok(reglas.includes(`d.Bytes <= ${MAX_BYTES_SALIDA}`), 'el tope de bytes de la evidencia no coincide');
    assert.ok(reglas.includes('d.Datos.size() <= 200000'), 'el tope de caracteres de la evidencia no coincide');
  });
});

describe('Textos de la causa de la falla', () => {
  it('cada causa tiene texto en español e inglés', () => {
    for (const idioma of ['es', 'en']) {
      for (const codigo of [...CAUSAS_FALLA, CAUSA_NO_INDICADA]) {
        assert.ok(ETIQUETAS_CAUSA[idioma][codigo], `${idioma}:${codigo}`);
      }
      assert.deepEqual(Object.keys(ETIQUETAS_CAUSA[idioma]).sort(), [...CAUSAS_FALLA, CAUSA_NO_INDICADA].sort());
    }
  });

  it('un código desconocido se muestra tal cual y un idioma desconocido cae a español', () => {
    assert.equal(etiquetaCausa('XYZ', 'es'), 'XYZ');
    assert.equal(etiquetaCausa('MAL_USO', 'fr'), 'Mal uso');
    assert.equal(etiquetaCausa('MAL_USO', 'en'), 'Misuse');
  });
});

describe('El cierre en el Seguimiento del administrador', () => {
  const HORA = 3600000;
  const AHORA = Date.UTC(2026, 10, 24, 20, 0, 0);
  const PERSONAL = [{ uidAuth: 'uAna', nombre: 'Ana Torres' }];
  const cerrado = (extra = {}) => ({
    id: 'k1', Estado: 'Cerrado', Creado_En: AHORA - 6 * HORA, Iniciado_En: AHORA - 4 * HORA, Iniciado_Por: 'uAna', Tecnico_Nombre: 'Ana Torres',
    ID_Tecnico: 't1', Cerrado_En: AHORA - HORA, Cerrado_Por: 'uAna', ...extra,
  });

  it('el evento de cierre lleva quién cerró y la causa indicada', () => {
    const evento = enriquecerEventoDeTicket({ tipo: 'CERRADO', ticket: cerrado({ Causa_Falla: 'MAL_USO' }) }, nombreDePersonal(PERSONAL));
    assert.equal(evento.actor, 'Ana Torres');
    assert.equal(evento.causaCodigo, 'MAL_USO');
    assert.equal(evento.declaradoMs, null);
    assert.deepEqual(causaDeEvento(evento, 'es'), { etiqueta: 'Causa', texto: 'Mal uso' });
    assert.deepEqual(causaDeEvento(evento, 'en'), { etiqueta: 'Cause', texto: 'Misuse' });
    assert.equal(textoDeEvento(evento, 'es', { conActor: true }), 'Ticket cerrado por Ana Torres');
  });

  it('sin causa no se muestra línea de causa', () => {
    const evento = enriquecerEventoDeTicket({ tipo: 'CERRADO', ticket: cerrado() }, nombreDePersonal(PERSONAL));
    assert.equal(evento.causaCodigo, null);
    assert.equal(causaDeEvento(evento, 'es'), null);
  });

  it('un cierre hecho sin conexión muestra la hora declarada y avisa que se registró al reconectar', () => {
    const declarada = AHORA - 3 * HORA;
    const evento = enriquecerEventoDeTicket({ tipo: 'CERRADO', ticket: cerrado({ Cerrado_Declarado_En: declarada }) }, nombreDePersonal(PERSONAL));
    assert.equal(evento.declaradoMs, declarada);
    assert.equal(avisoSinConexion(evento, 'es', '24 nov, 12:00 p. m.'), 'Hecho sin conexión el 24 nov, 12:00 p. m.; se registró al reconectar.');
    assert.equal(avisoSinConexion(evento, 'en', 'Nov 24, 12:00 PM'), 'Done offline on Nov 24, 12:00 PM; recorded when the connection returned.');
    assert.equal(avisoSinConexion(evento, 'es', ''), null);
    const normal = enriquecerEventoDeTicket({ tipo: 'CERRADO', ticket: cerrado() }, nombreDePersonal(PERSONAL));
    assert.equal(avisoSinConexion(normal, 'es', '24 nov'), null);
  });

  it('el registro CIERRE de la bitácora no duplica el cierre del ticket', () => {
    const auditoria = [{ id: 'k1_e3', ID_Ticket: 'k1', Tipo: 'CIERRE', Creado_En: AHORA - HORA, Actor_Nombre: 'Ana Torres', Motivo_Codigo: 'MAL_USO' }];
    const eventos = seguimientoDeTicket({ ticket: cerrado({ Causa_Falla: 'MAL_USO' }), auditoria, personal: PERSONAL });
    assert.equal(eventos.filter((e) => e.tipo === 'CERRADO').length, 1);
    assert.equal(eventos[0].tipo, 'CERRADO');
    assert.equal(eventos[0].causaCodigo, 'MAL_USO');
  });
});
