import { useAlEntrar } from '../../hooks/useAnimaciones';

/**
 * Contenedor de gráficos y cifras animadas: las animaciones de sus barras (fx-barra-*) quedan en pausa
 * hasta que el contenedor entra en pantalla al hacer scroll (data-entrada="no" → "si"). `como` elige la
 * etiqueta HTML (figure, ul, div…). Usar en todo gráfico nuevo.
 */
export default function AlEntrar({ como: Etiqueta = 'div', children, ...resto }) {
  const [ref, visto] = useAlEntrar();
  return <Etiqueta ref={ref} data-entrada={visto ? 'si' : 'no'} {...resto}>{children}</Etiqueta>;
}
