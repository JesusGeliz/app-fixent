// Devuelve el texto de un campo que puede ser cadena simple o un objeto
// bilingüe { es, en }. Nunca lanza: ante un valor vacío devuelve ''.
export const obtenerTexto = (campo, lang) => {
  if (!campo) return '';
  if (typeof campo === 'string') return campo;
  return campo[lang] || campo.es || Object.values(campo)[0] || '';
};
