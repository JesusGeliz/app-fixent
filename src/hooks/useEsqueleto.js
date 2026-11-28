import { useEffect, useState } from 'react';
import { crearControlEsqueleto, faseDeCarga } from '../utils/esqueletoCarga';

/**
 * Conecta una carga (`cargando`) con la regla de esqueletos de Fixent (RD-066): devuelve 'listo', 'espera' o
 * 'esqueleto' (ver `faseDeCarga`). Un esqueleto aparece solo si la carga pasa de 200 ms y, una vez visible, se
 * queda al menos 0,5 s. La fase se calcula en cada render a partir de `cargando`, así que un contenido vacío
 * nunca se ve «de paso» mientras llegan los datos; los temporizadores solo deciden cuándo aparece y cuándo se va el esqueleto.
 */
export function useEsqueleto(cargando) {
  const [visible, setVisible] = useState(false);
  const [control] = useState(() => crearControlEsqueleto({ alCambiar: setVisible }));

  useEffect(() => {
    control.actualizar(cargando);
    return control.detener;
  }, [control, cargando]);

  return faseDeCarga(cargando, visible);
}
