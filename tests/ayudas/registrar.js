// Permite que las pruebas de Node importen el código de `src/` tal como lo escribe Vite (sin extensión «.js» en los
// imports relativos). Solo se usa en las pruebas: `node --import ./tests/ayudas/registrar.js --test tests/inicio`.
import { register } from 'node:module';

register('./resolvedor.js', import.meta.url);
