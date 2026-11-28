import { useState } from 'react';
import FixentLogo from './FixentLogo';
import { faseDeArranque } from '../utils/arranque';

// Pantalla de espera de Fixent (RD-070, RD-071): el logo con un barrido de luz, sin barra. Es idéntica a la que `index.html`
// muestra antes de que se descargue la aplicación (los estilos `fx-arranque*` viven allí), de modo que pasar de una a otra
// no produce saltos ni pantalla en blanco: el barrido retoma la fase en que iba (`faseDeArranque`). Se usa mientras Firebase
// resuelve la sesión, mientras se descarga la pantalla pedida y, con `mensaje`, mientras el Login valida o envía una acción.
// El mensaje (opcional) va debajo del logo sin moverlo y debe decir algo real; el arranque no lleva texto.
export default function PantallaArranque({ mensaje = null }) {
  // Se lee una sola vez, en el primer render, cuando el contenido de `index.html` todavía está en el documento.
  const [retraso] = useState(faseDeArranque);
  return (
    <div className="fx-arranque" role="status" aria-label={mensaje ? undefined : 'Cargando Fixent'}>
      <div className="fx-arranque-logo" aria-hidden="true">
        <FixentLogo />
        <div className="fx-arranque-brillo"><i style={{ animationDelay: `${retraso}ms` }} /></div>
      </div>
      {mensaje && <p className="fx-arranque-mensaje">{mensaje}</p>}
    </div>
  );
}
