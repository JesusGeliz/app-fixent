// Colores de las dos series de la Tendencia de Inicio. Son los de antes de la ronda 6 (RD-067): cian para «Recibidos» y
// azul pizarra `#34508f` (de la familia del menú lateral, RD-041) para «Cerrados».
// Validados con el verificador de paleta: ΔE 29 en visión normal y 28–30 con daltonismo. El cian queda en 2,4:1 de contraste
// contra el fondo (por debajo de 3:1), así que nunca va solo: cada cifra grande lleva su etiqueta y su cuadro de color, cada barra
// tiene su lectura en un globo y hay una tabla equivalente para lectores de pantalla. El texto de la cifra usa un cian más
// oscuro (cyan-700) para que se lea bien. Clases completas para que Tailwind las encuentre.
export const CLASES_SERIE = {
  recibidos: { barra: 'bg-cyan-500', suave: 'bg-cyan-500/25', texto: 'text-cyan-700', cuadro: 'bg-cyan-500' },
  cerrados: { barra: 'bg-[#34508f]', suave: 'bg-[#34508f]/25', texto: 'text-[#34508f]', cuadro: 'bg-[#34508f]' },
};
