// Opciones base de TODAS las Cloud Functions de Fixent: contención de costos.
//  - maxInstances limita cuántas instancias pueden escalar en paralelo, de modo
//    que un pico de tráfico (o un ataque) tenga un techo de consumo.
//  - memory al mínimo: la facturación de funciones depende de la memoria asignada.
// Cada función extiende este objeto: { ...OPCIONES_BASE, secrets: [...] }.
export const OPCIONES_BASE = {
  region: 'us-central1',
  maxInstances: 3,
  memory: '256MiB',
};
