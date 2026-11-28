// Gancho de resolución de módulos: si un import relativo sin extensión no existe tal cual, prueba con «.js».
export const resolve = async (especificador, contexto, siguiente) => {
  try {
    return await siguiente(especificador, contexto);
  } catch (error) {
    const esRelativo = especificador.startsWith('./') || especificador.startsWith('../');
    if (error?.code === 'ERR_MODULE_NOT_FOUND' && esRelativo && !/\.[a-z]+$/i.test(especificador)) {
      return siguiente(`${especificador}.js`, contexto);
    }
    throw error;
  }
};
