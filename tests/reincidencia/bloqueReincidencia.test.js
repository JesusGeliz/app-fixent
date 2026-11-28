// El bloque «Activos con fallas repetidas» de Estadísticas (RD-107): sus textos en español e inglés, su conexión con la pantalla
// y su esqueleto de carga. Se revisa el código fuente porque el bloque es un componente de React. `npm run test:unidad`.
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const leer = (ruta) => readFileSync(new URL(`../../${ruta}`, import.meta.url), 'utf8');
const BLOQUE = leer('src/components/panel/BloqueReincidencia.jsx');
const ESTADISTICAS = leer('src/components/panel/SeccionEstadisticas.jsx');
const ESQUELETOS = leer('src/components/panel/Esqueletos.jsx');

// Las claves de cada idioma dentro del objeto TEXTOS (un nivel: `es: {` … `},` y `en: {` … `},`).
const textosDe = (idioma) => {
  const desde = BLOQUE.indexOf(`  ${idioma}: {`);
  assert.ok(desde > -1, `no se encontró el bloque de textos «${idioma}»`);
  const hasta = BLOQUE.indexOf('\n  },', desde);
  return BLOQUE.slice(desde, hasta);
};
const clavesDe = (idioma) => [...textosDe(idioma).matchAll(/(?:^ {4}|, )(\w+): /gm)].map((m) => m[1]);

describe('Bloque de reincidencia: textos', () => {
  it('español e inglés tienen las mismas claves', () => {
    const es = [...new Set(clavesDe('es'))].sort();
    const en = [...new Set(clavesDe('en'))].sort();
    assert.ok(es.length >= 20, 'se esperaban al menos 20 textos');
    assert.deepEqual(en, es);
  });

  it('ningún texto lleva signos de exclamación', () => {
    assert.ok(!/!(?!=)/.test(textosDe('es')), 'el español no usa exclamaciones');
    assert.ok(!/!(?!=)/.test(textosDe('en')), 'el inglés no usa exclamaciones');
  });

  it('el inglés no usa comillas angulares ni el español usa «nosotros»', () => {
    assert.ok(!/[«»]/.test(textosDe('en')));
    assert.ok(!/\bnosotros\b|\bnuestr[oa]s?\b/i.test(textosDe('es')));
  });

  it('el español usa tuteo y la hora o el porcentaje siguen la convención de cada idioma', () => {
    const es = textosDe('es');
    const en = textosDe('en');
    assert.ok(es.includes('${n} %'), 'en español el porcentaje lleva espacio: «56 %»');
    assert.ok(en.includes('${n}%'), 'en inglés el porcentaje va pegado: «56%»');
    assert.ok(!/\bvos\b|\busted\b/i.test(es));
  });

  it('usa «Activo» para la pieza física y no mezcla «equipo» (las personas)', () => {
    const es = textosDe('es');
    assert.ok(/Activos? con fallas repetidas/.test(es));
    assert.ok(!/\bequipo\b/i.test(es.replace(/etiqueta[^']*/gi, '')), 'en este bloque «equipo» no se usa para una pieza');
  });

  it('explica MTBF y MTTR en el globo de ayuda en lugar de usar las siglas como encabezado', () => {
    for (const idioma of ['es', 'en']) {
      const texto = textosDe(idioma);
      assert.ok(texto.includes('MTBF') && texto.includes('MTTR'), `el globo de ${idioma} define las dos siglas`);
    }
    assert.ok(!/colEntre: '[^']*MTBF/.test(BLOQUE) && !/colReparacion: '[^']*MTTR/.test(BLOQUE));
  });

  it('sugiere un periodo más largo solo cuando el periodo es menor que la ventana', () => {
    assert.ok(/dias < VENTANA_REINCIDENCIA_DIAS \? `\$\{t\.vacio\} \$\{t\.vacioCorto\}` : t\.vacio/.test(BLOQUE));
  });
});

describe('Bloque de reincidencia: diseño', () => {
  it('reutiliza las piezas del panel y no mete controles nativos ni memoización manual', () => {
    for (const pieza of ['TarjetaPanel', 'BarrasHorizontales', 'EstadoVacio', 'TablaLista', 'FilaLista', 'CeldaLista', 'AlEntrar']) {
      assert.ok(BLOQUE.includes(pieza), `usa ${pieza}`);
    }
    assert.ok(!/<select\b/.test(BLOQUE));
    assert.ok(!/useMemo|useEffect|useState/.test(BLOQUE), 'es un bloque puro: todo se calcula con analizarReincidencia');
  });

  it('muestra como mucho ACTIVOS_EN_BLOQUE activos y avisa cuando recorta', () => {
    assert.ok(BLOQUE.includes('activos.slice(0, ACTIVOS_EN_BLOQUE)'));
    assert.ok(/activos\.length > mostrados\.length/.test(BLOQUE));
  });

  it('los encabezados de tiempo pueden partirse en dos líneas y los valores de móvil no se parten', () => {
    assert.ok(!/colEntre[^}]*whitespace-nowrap/.test(BLOQUE), 'el encabezado «Tiempo entre fallas» no se corta');
    assert.ok(!/colReparacion[^}]*whitespace-nowrap/.test(BLOQUE), 'el encabezado «Tiempo de reparación» no se corta');
    assert.ok(/flex flex-wrap gap-x-3[^"]*md:hidden/.test(BLOQUE), 'en móvil cada medida va en su propio grupo');
  });

  it('el aviso de tickets abiertos usa ámbar, no rojo (no es una falla grave)', () => {
    assert.ok(/text-amber-700">\{t\.abiertos/.test(BLOQUE));
    assert.ok(!/text-red-|text-rose-/.test(BLOQUE));
  });

  it('una etiqueta eliminada sigue contando y se rotula como tal', () => {
    assert.ok(/ubicacion \? \(ubicacion\.Equipo \|\| ubicacion\.Zona \|\| ubicacion\.Sede\) : t\.etiquetaBorrada/.test(BLOQUE));
  });
});

describe('Estadísticas: conexión del bloque', () => {
  it('se dibuja en la pestaña Resumen con los tickets del periodo, salvo en «Servicios en campo»', () => {
    assert.ok(ESTADISTICAS.includes("import BloqueReincidencia from './BloqueReincidencia'"));
    assert.ok(/tipoEfectivo !== 'campo' && <BloqueReincidencia idioma=\{idioma\} tickets=\{delRango\} ubicaciones=\{ubicaciones\} dias=\{dias\} ahora=\{ahora\} \/>/.test(ESTADISTICAS));
  });

  it('va después de «Por estado», dentro de la misma cuadrícula', () => {
    const porEstado = ESTADISTICAS.indexOf('BarrasHorizontales', ESTADISTICAS.indexOf('porEstado'));
    const bloque = ESTADISTICAS.indexOf('<BloqueReincidencia');
    assert.ok(porEstado > -1 && bloque > porEstado, 'el bloque se dibuja después de la tarjeta «Por estado»');
  });

  it('el esqueleto de carga reserva el espacio de las dos tarjetas nuevas', () => {
    assert.ok(/TarjetaEsqueleto/.test(ESQUELETOS));
    const resumen = ESQUELETOS.slice(ESQUELETOS.indexOf('export function EsqueletoEstadisticas'), ESQUELETOS.indexOf('/** Exportación'));
    assert.ok((resumen.match(/<TarjetaEsqueleto/g) ?? []).length === 6, 'el esqueleto del resumen tiene las tarjetas de siempre y las dos de reincidencia');
  });
});
