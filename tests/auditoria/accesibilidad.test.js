// Auditoría Final (RD-111), accesibilidad: guardas de lo corregido tras pasar `eslint-plugin-jsx-a11y` (reglas recomendadas) por
// `src/`. Esa revisión no queda en el proyecto: se corrió con una configuración temporal. `npm run test:unidad`.
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const encabezado = readFileSync(new URL('../../src/components/panel/EncabezadoPanel.jsx', import.meta.url), 'utf8');

describe('Accesibilidad: controles que solo aparecían al pasar el cursor', () => {
  it('las acciones de cada notificación se ven siempre en pantallas táctiles y al enfocarlas con teclado', () => {
    // Tailwind 4 aplica `hover:` solo si el dispositivo puede pasar el cursor: con `opacity-0 group-hover:opacity-100` a secas las
    // acciones (posponer, marcar como leída) quedaban invisibles, pero tocables, en un teléfono.
    assert.match(encabezado, /\[@media\(hover:hover\)\]:opacity-0 \[@media\(hover:hover\)\]:group-hover:opacity-100 \[@media\(hover:hover\)\]:group-focus-within:opacity-100/);
    assert.doesNotMatch(encabezado, /(?<!\]:)opacity-0 group-hover:opacity-100/);
  });
});
