// Auditoría Final (RD-111), límites de texto libre: el tope que la pantalla pone a cada campo es el mismo que `firestore.rules` exige.
// Si cambia uno y no el otro, o la pantalla deja escribir lo que el servidor rechaza (la persona pierde lo escrito) o el servidor
// acepta más de lo que la pantalla enseña. La prueba lee el texto de las reglas y los topes del código. `npm run test:unidad`.
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LIMITES_UBICACION } from '../../src/utils/ubicacionQR.js';
import { LIMITES_SERVICIO } from '../../src/utils/servicioCampo.js';
import { MAXIMO_DETALLE, MINIMO_DETALLE } from '../../src/utils/suspension.js';
import { NOMBRE_EMPRESA_MAX } from '../../src/utils/configuracionCuenta.js';

const leer = (ruta) => readFileSync(new URL(`../../${ruta}`, import.meta.url), 'utf8');
const reglas = leer('firestore.rules');
const cuantas = (patron) => (reglas.match(patron) ?? []).length;
const constante = (fuente, nombre) => Number(new RegExp(`const ${nombre} = (\\d+);`).exec(fuente)?.[1]);

describe('Límites de texto: pantalla y reglas dicen lo mismo', () => {
  it('descripción del ticket: 10 a 500 en los tres tipos de ticket y en las tres pantallas', () => {
    assert.equal(cuantas(/d\.Descripcion\.size\(\) >= 10/g), 3);
    assert.equal(cuantas(/d\.Descripcion\.size\(\) <= 500/g), 3);
    for (const ruta of ['src/components/ReporteQR.jsx', 'src/components/panel/SeccionNuevoReporte.jsx']) {
      const fuente = leer(ruta);
      assert.equal(constante(fuente, 'MIN_DESCRIPCION'), 10, ruta);
      assert.equal(constante(fuente, 'MAX_DESCRIPCION'), 500, ruta);
    }
    assert.equal(LIMITES_SERVICIO.descripcionMin, 10);
    assert.equal(LIMITES_SERVICIO.descripcionMax, 500);
  });

  it('nombre de quien reporta: 80 en las reglas de los tres tipos y en las pantallas', () => {
    assert.equal(cuantas(/d\.Reportante_Nombre\.size\(\) <= 80/g), 3);
    assert.equal(constante(leer('src/components/ReporteQR.jsx'), 'MAX_NOMBRE'), 80);
    assert.equal(constante(leer('src/components/panel/SeccionNuevoReporte.jsx'), 'MAX_NOMBRE'), 80);
    assert.equal(LIMITES_SERVICIO.reportante, 80);
  });

  it('ubicación escrita a mano: sede 40, piso 40, zona 60 y activo 80', () => {
    assert.match(reglas, /u\.Sede\.size\(\) > 0 && u\.Sede\.size\(\) <= 40/);
    assert.match(reglas, /u\.Piso\.size\(\) > 0 && u\.Piso\.size\(\) <= 40/);
    assert.match(reglas, /u\.Zona\.size\(\) > 0 && u\.Zona\.size\(\) <= 60/);
    assert.match(reglas, /u\.Equipo\.size\(\) > 0 && u\.Equipo\.size\(\) <= 80/);
    assert.deepEqual(LIMITES_UBICACION, { Sede: 40, Piso: 40, Zona: 60, Equipo: 80 });
  });

  it('servicio en campo: cliente 80 y dirección 160', () => {
    assert.match(reglas, /d\.Cliente\.size\(\) > 0 && d\.Cliente\.size\(\) <= 80/);
    assert.match(reglas, /d\.Direccion\.size\(\) > 0 && d\.Direccion\.size\(\) <= 160/);
    assert.equal(LIMITES_SERVICIO.cliente, 80);
    assert.equal(LIMITES_SERVICIO.direccion, 160);
  });

  it('justificación de una cancelación: 10 a 300', () => {
    assert.match(reglas, /d\.Justificacion_Cancelacion\.size\(\) >= 10/);
    assert.match(reglas, /d\.Justificacion_Cancelacion\.size\(\) <= 300/);
    const fuente = leer('src/components/BandejaTickets.jsx');
    assert.equal(constante(fuente, 'MIN_JUSTIFICACION'), 10);
    assert.equal(constante(fuente, 'MAX_JUSTIFICACION'), 300);
  });

  it('detalle de una pausa o un bloqueo: 10 a 300', () => {
    assert.match(reglas, /detalle\.size\(\) >= 10/);
    assert.match(reglas, /detalle\.size\(\) <= 300/);
    assert.equal(MINIMO_DETALLE, 10);
    assert.equal(MAXIMO_DETALLE, 300);
  });

  it('nombre de la empresa: 80', () => {
    assert.match(reglas, /esTexto\('nombreEmpresa', 80\)/);
    assert.equal(NOMBRE_EMPRESA_MAX, 80);
  });
});
