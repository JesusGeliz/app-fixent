// Pasada de «reporte» y «ticket» de la Auditoría Final (RD-111): dentro del panel el registro se llama «ticket»; en el formulario
// público (quien escanea la etiqueta) sigue siendo «reporte», como decidió RD-087 (b7). Guardas de lo corregido en esa pasada, sin
// pretender revisar todo el texto: las pruebas de unidad no ven los textos armados al vuelo. `npm run test:unidad`.
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const leer = (ruta) => readFileSync(new URL(`../../${ruta}`, import.meta.url), 'utf8');
const bandeja = leer('src/components/BandejaTickets.jsx');
const equipo = leer('src/components/panel/SeccionEquipo.jsx');
const publico = leer('src/components/ReporteQR.jsx');

describe('Vocabulario del panel: «ticket»', () => {
  it('la Bandeja no dice que todos los tickets llegan por QR (también hay manuales y servicios en campo)', () => {
    assert.doesNotMatch(bandeja, /recibidos por QR|received by QR|enviados desde los códigos QR|sent from QR codes/);
    assert.match(bandeja, /subtitulo: 'Los tickets de tu operación, en tiempo real\.'/);
    assert.match(bandeja, /subtitulo: 'The tickets of your operation, in real time\.'/);
    assert.match(bandeja, /vacioDetalle: 'Los tickets nuevos aparecerán aquí al instante\.'/);
    assert.match(bandeja, /vacioDetalle: 'New tickets will appear here instantly\.'/);
  });

  it('Equipo habla de crear tickets, no de «reportar incidencias», en español y en inglés', () => {
    assert.doesNotMatch(equipo, /reportará incidencias|will report incidents/);
    assert.equal(equipo.match(/que creará tickets con el formulario de Nuevo ticket\./g)?.length, 2);
    assert.equal(equipo.match(/who will create tickets with the New ticket form\./g)?.length, 2);
  });

  it('el origen del ticket sigue distinguiendo el formulario público del manual', () => {
    assert.match(bandeja, /origenQr: 'Ticket público por código QR'/);
    assert.match(bandeja, /origenManual: 'Ticket manual de un operador'/);
  });
});

describe('Vocabulario público: «reporte» se conserva donde alguien reporta', () => {
  it('el formulario que abre quien escanea la etiqueta habla de reporte en las dos lenguas', () => {
    assert.match(publico, /enviar: 'Enviar reporte'/);
    assert.match(publico, /enviadoTitulo: 'Reporte recibido'/);
    assert.match(publico, /enviar: 'Submit report'/);
    assert.match(publico, /enviadoTitulo: 'Report received'/);
  });
});
