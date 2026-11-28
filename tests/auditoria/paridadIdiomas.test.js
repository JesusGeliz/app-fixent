// Auditoría Final (RD-111): todo texto de la interfaz existe en español y en inglés, con las mismas claves. Recorre cada archivo de
// `src/`, encuentra los objetos que traen `es` y `en` juntos (los TEXTOS de cada pantalla) y compara sus claves, también las anidadas
// y si una clave es una función. No ve textos armados al vuelo ni los que viven en datos. `npm run test:unidad`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as espree from 'espree';

const RAIZ = fileURLToPath(new URL('../../src/', import.meta.url));

// Diferencias que son a propósito, con su razón. Cualquier otra diferencia falla la prueba.
const PERMITIDAS = {
  // En inglés el motivo ya se lee bien para quien lo recibe («Handling another emergency»); en español el del formulario va en
  // primera persona y la lectura usa otro texto. El código cae al motivo normal si la lectura no existe (`motivoDeLectura`).
  'utils/suspension.js': ['solo ES: motivosLectura.OTRA_URGENCIA'],
};

const archivosDe = (carpeta) => readdirSync(carpeta).flatMap((nombre) => {
  const ruta = join(carpeta, nombre);
  if (statSync(ruta).isDirectory()) return archivosDe(ruta);
  return /\.(jsx?|mjs)$/.test(nombre) ? [ruta] : [];
});

const nombreDe = (clave) => (clave.type === 'Identifier' ? clave.name : String(clave.value));
const esFuncion = (nodo) => nodo.type === 'ArrowFunctionExpression' || nodo.type === 'FunctionExpression';

const clavesDe = (objeto, prefijo = '') => objeto.properties.flatMap((propiedad) => {
  if (propiedad.type !== 'Property') return [`${prefijo}…`];
  const nombre = prefijo + nombreDe(propiedad.key);
  const valor = propiedad.value;
  const propia = nombre + (esFuncion(valor) ? '()' : '') + (valor.type === 'ArrayExpression' ? `[${valor.elements.length}]` : '');
  return [propia, ...(valor.type === 'ObjectExpression' ? clavesDe(valor, `${nombre}.`) : [])];
});

const buscarPares = (nodo, pares = []) => {
  if (!nodo || typeof nodo.type !== 'string') return pares;
  if (nodo.type === 'ObjectExpression') {
    const hijo = (nombre) => nodo.properties.find((p) => p.type === 'Property' && nombreDe(p.key) === nombre && p.value.type === 'ObjectExpression');
    const es = hijo('es');
    const en = hijo('en');
    if (es && en) pares.push({ linea: nodo.loc.start.line, es: new Set(clavesDe(es.value)), en: new Set(clavesDe(en.value)) });
  }
  for (const llave of Object.keys(nodo)) {
    const valor = nodo[llave];
    if (Array.isArray(valor)) valor.forEach((x) => buscarPares(x, pares));
    else if (valor && typeof valor === 'object') buscarPares(valor, pares);
  }
  return pares;
};

const diferencias = (par) => [
  ...[...par.es].filter((c) => !par.en.has(c)).map((c) => `solo ES: ${c}`),
  ...[...par.en].filter((c) => !par.es.has(c)).map((c) => `solo EN: ${c}`),
];

describe('Auditoría: textos en español e inglés', () => {
  const resultados = archivosDe(RAIZ).map((ruta) => {
    const archivo = relative(RAIZ, ruta).replaceAll('\\', '/');
    const arbol = espree.parse(readFileSync(ruta, 'utf8'), { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true }, loc: true });
    return { archivo, pares: buscarPares(arbol) };
  });
  const todos = resultados.flatMap((r) => r.pares.map((par) => ({ archivo: r.archivo, ...par })));

  it('encuentra los textos de las pantallas (la prueba no pasa en vacío)', () => {
    assert.ok(todos.length >= 40, `se esperaban al menos 40 pares es/en y hay ${todos.length}`);
  });

  it('cada par es/en tiene las mismas claves, salvo las diferencias permitidas', () => {
    const fallas = [];
    for (const par of todos) {
      const permitidas = new Set(PERMITIDAS[par.archivo] ?? []);
      const sobrantes = diferencias(par).filter((d) => !permitidas.has(d));
      if (sobrantes.length) fallas.push(`${par.archivo}:${par.linea} → ${sobrantes.join('; ')}`);
    }
    assert.deepEqual(fallas, []);
  });

  it('cada diferencia permitida sigue existiendo (si ya no hace falta, se quita de la lista)', () => {
    for (const [archivo, lista] of Object.entries(PERMITIDAS)) {
      const encontradas = new Set(todos.filter((p) => p.archivo === archivo).flatMap(diferencias));
      for (const d of lista) assert.ok(encontradas.has(d), `${archivo}: ${d}`);
    }
  });
});
