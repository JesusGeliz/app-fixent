// Puntos de llegada dentro de Estadísticas: cuando Inicio manda a una parte concreta (la tabla «Desempeño por técnico»,
// el gráfico de volumen), la pantalla se posiciona en esa tarjeta, justo debajo del encabezado fijo de la sección.

export const DESTINOS_ESTADISTICAS = {
  tablaEquipo: 'estadisticas-tabla-equipo',
  volumen: 'estadisticas-volumen',
};

/** Clase de la tarjeta de destino: deja libre el encabezado fijo (su alto lo publica EncabezadoSeccion) más un respiro. */
export const CLASE_LLEGADA = 'scroll-mt-[calc(var(--alto-encabezado-seccion,0px)_+_12px)]';
