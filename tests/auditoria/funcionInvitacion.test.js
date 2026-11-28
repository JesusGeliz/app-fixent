// Contrato entre la aplicación y la Cloud Function `invitarPersonal` (alta de personal con Blaze). La función corre en el servidor y
// no puede importar código de `src/`, así que sus topes y listas están escritos aparte: esta prueba compara los dos lados para que
// uno no se adelante al otro sin que nadie lo note (la sede base y las especialidades múltiples llegaron a la pantalla antes que a la
// función). Lee el texto de los archivos; **no ejecuta la función ni la despliega**. `npm run test:unidad`.
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SEDE_BASE_MAX } from '../../src/utils/asignacionPorSede.js';
import { MAX_ESPECIALIDADES_TECNICO } from '../../src/utils/especialidadesTecnico.js';

const leer = (ruta) => readFileSync(new URL(`../../${ruta}`, import.meta.url), 'utf8');
const funcion = leer('functions/src/invitarPersonal.js');
const cliente = leer('src/firebase.js');
const reglas = leer('firestore.rules');
const constante = (nombre) => Number(new RegExp(`const ${nombre} = (\\d+);`).exec(funcion)?.[1]);

describe('Alta de personal por servidor: la función lee lo que la aplicación envía', () => {
  it('cada campo que envía la aplicación lo lee la función', () => {
    const bloque = /invitar\(\{([\s\S]*?)\}\),/.exec(cliente)?.[1];
    assert.ok(bloque, 'no se encontró la llamada a la función en src/firebase.js');
    const campos = [...bloque.matchAll(/^\s*(\w+)[:,]/gm)].map((m) => m[1]);
    assert.ok(campos.length >= 8, `se esperaban al menos 8 campos y hay ${campos.length}`);
    for (const campo of campos) {
      assert.match(funcion, new RegExp(`datos\\?\\.${campo}\\b`), `la función no lee «${campo}», que la aplicación sí envía`);
    }
  });

  it('la función guarda en la ficha las especialidades y la sede base, como la ruta de Spark', () => {
    for (const campo of ['ID_Especialidades:', 'ID_Especialidad:', 'sedeBase: entrada.sedeBase', 'departamento:']) {
      assert.ok(funcion.includes(campo), `la ficha del servidor no guarda ${campo}`);
    }
  });
});

describe('Alta de personal por servidor: topes y roles iguales a los de la pantalla y las reglas', () => {
  it('sede base: mismo tope en la función, la pantalla y las reglas', () => {
    assert.equal(constante('MAX_SEDE_BASE'), SEDE_BASE_MAX);
    assert.match(reglas, new RegExp(`sede is string && sede\\.size\\(\\) <= ${SEDE_BASE_MAX}`));
  });

  it('especialidades por técnico: mismo máximo en la función, la pantalla y las reglas', () => {
    assert.equal(constante('MAX_ESPECIALIDADES_TECNICO'), MAX_ESPECIALIDADES_TECNICO);
    assert.match(reglas, new RegExp(`ids\\.size\\(\\) <= ${MAX_ESPECIALIDADES_TECNICO}`));
  });

  it('roles que se pueden invitar: técnico, empleado y administrador; nunca otro administrador principal', () => {
    const lista = /const ROLES_INVITABLES = \[([^\]]*)\]/.exec(funcion)?.[1] ?? '';
    const roles = [...lista.matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
    assert.deepEqual(roles, ['administrador', 'empleado', 'tecnico']);
    // Las reglas dicen lo mismo para el alta desde el navegador: nadie registra otro principal, y solo el principal registra administradores.
    assert.match(reglas, /rol == 'administrador' && esPrincipalDeCuenta\(\)/);
  });
});
