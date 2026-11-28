// Auditoría Final (RD-112), reglas de escritura que la aplicación debe cumplir al pie de la letra: el registro de turno y el cerrojo de
// una etiqueta. Si la aplicación cambia lo que escribe y las reglas no, el servidor rechaza la escritura y, en estos dos casos, el
// fallo es silencioso (el turno se cambia igual y el registro se pierde; el reporte no entra). La prueba compara el texto de la
// aplicación con el de `firestore.rules`; **no ejecuta las reglas** (eso lo hace `npm run test:reglas`). `npm run test:unidad`.
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const leer = (ruta) => readFileSync(new URL(`../../${ruta}`, import.meta.url), 'utf8');
const reglas = leer('firestore.rules');
const lista = (texto) => [...texto.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();

describe('Registro de turno: lo que escribe la aplicación es lo que admiten las reglas', () => {
  const turno = leer('src/hooks/useTurno.js');
  const bloqueReglas = /function registroTurnoValido\(d\) \{([\s\S]*?)\n {6}\}/.exec(reglas)?.[1] ?? '';

  it('los campos del registro son los mismos', () => {
    const escritos = /addDoc\(collection\(db, COLECCIONES\.REGISTROS_TURNO\), \{([\s\S]*?)\}\);/.exec(turno)?.[1] ?? '';
    const campos = [...escritos.matchAll(/^\s*(\w+)\s*[:,]/gm)].map((m) => m[1]).sort();
    assert.deepEqual(campos, ['accion', 'idCuenta', 'rol', 'timestamp', 'usuario']);
    for (const lote of ['hasOnly', 'hasAll']) {
      const permitidos = new RegExp(`d\\.keys\\(\\)\\.${lote}\\(\\[([^\\]]*)\\]\\)`).exec(bloqueReglas)?.[1] ?? '';
      assert.deepEqual(lista(permitidos), campos, `reglas ${lote}`);
    }
  });

  it('los estados que se registran son los que la pantalla de turno ofrece', () => {
    const enPantalla = [...new Set([...turno.matchAll(/nuevoEstado === '(\w+)'/g)].map((m) => m[1]))].sort();
    const enReglas = lista(/d\.accion in \[([^\]]*)\]/.exec(bloqueReglas)?.[1] ?? '');
    assert.deepEqual(enReglas, enPantalla);
  });
});

describe('Cerrojo de la etiqueta: las dos pantallas que lo crean lo hacen como las reglas lo exigen', () => {
  const camposReglas = lista(/tickets_activos\/\{idQR\} \{[\s\S]*?hasOnly\(\[([^\]]*)\]\)/.exec(reglas)?.[1] ?? '');

  it('el cerrojo se crea en el mismo lote que su ticket, con solo los campos que las reglas admiten', () => {
    for (const ruta of ['src/components/ReporteQR.jsx', 'src/components/panel/SeccionNuevoReporte.jsx']) {
      const fuente = leer(ruta);
      const lote = /lote\.set\(doc\(db, COLECCIONES\.TICKETS_ACTIVOS, [^)]*\), \{([\s\S]*?)\}\);/.exec(fuente)?.[1] ?? '';
      const campos = [...lote.matchAll(/(\w+)(?::|,|\s*\})/g)].map((m) => m[1]).filter((c) => /^(ID_QR|ID_Ticket|idCuenta|Creado_En)$/.test(c));
      assert.deepEqual([...new Set(campos)].sort(), camposReglas, ruta);
      assert.match(fuente, /lote\.set\(doc\(db, COLECCIONES\.TICKETS, /, `${ruta}: el ticket y el cerrojo van en el mismo lote`);
    }
  });

  it('las reglas piden que el cerrojo sea de un ticket nuevo, de la misma etiqueta y empresa y abierto', () => {
    const bloque = /function cerrojoDeTicketNuevo\(\) \{([\s\S]*?)\n {6}\}/.exec(reglas)?.[1] ?? '';
    for (const condicion of ['!exists(ruta)', 'ticket.ID_QR == idQR', 'ticket.idCuenta == d.idCuenta', "ticket.Estado == 'Abierto'"]) {
      assert.ok(bloque.includes(condicion), `falta ${condicion}`);
    }
    assert.match(reglas, /allow create: if request\.resource\.data\.keys\(\)\.hasOnly\(\['ID_QR'[\s\S]*?&& cerrojoDeTicketNuevo\(\);/);
  });
});
