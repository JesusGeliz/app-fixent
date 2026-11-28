import GloboInfo from './GloboInfo';

/**
 * Botón de solo icono con su globo (RD-067). Un único componente para todo botón sin texto visible (cerrar, campanita,
 * paginación…): el texto del globo es también su nombre accesible, y el globo no se queda fijo al pulsar.
 * `etiqueta` vacío apaga el globo (p. ej. mientras el menú que abre el botón ya está desplegado).
 * `claseRaiz`: clases del contenedor del globo (p. ej. el posicionamiento absoluto de un botón dentro de un campo).
 * El resto de propiedades (onClick, disabled, className…) van al <button>.
 */
export default function BotonIcono({ etiqueta, alineacion = 'centro', lado = 'abajo', claseRaiz = '', children, ...resto }) {
  return (
    <GloboInfo comoEtiqueta texto={etiqueta} alineacion={alineacion} lado={lado} className={claseRaiz}>
      {(propiedades) => <button type="button" {...resto} {...propiedades}>{children}</button>}
    </GloboInfo>
  );
}
