// Escenarios de tickets para revisar la aplicación en casos límite (RD-068). Se corre A MANO y solo en desarrollo.
//
//   node scripts/sembrarEscenarios.js --proyecto desarrollo                        Muestra el plan. No escribe nada.
//   node scripts/sembrarEscenarios.js --proyecto desarrollo --ejecutar             Escribe los escenarios (pide confirmar el proyecto).
//   node scripts/sembrarEscenarios.js --proyecto desarrollo --limpiar              Muestra lo que se borraría.
//   node scripts/sembrarEscenarios.js --proyecto desarrollo --limpiar --ejecutar   Lo borra (pide confirmar el proyecto).
//   Opcional: --cuenta <id> (si hay más de una empresa).
//
// Es el mismo mecanismo que `sembrarPruebas.js` (Admin SDK, credenciales fuera del repositorio, marca de lote para
// borrar en bloque), con otro catálogo (`pruebas/escenarios.js`, 31 tickets con rótulo [Exx]) y otra marca, así que
// ambos conjuntos conviven y se limpian por separado. A diferencia de aquel, este NO escribe en producción: rechaza
// `fixent-b6102` y cualquier proyecto que no sea el de desarrollo, y no tiene opción para saltarse la regla.
//
// Credenciales: gcloud auth application-default login   o   GOOGLE_APPLICATION_CREDENTIALS=<clave fuera del repositorio>
// Requiere: npm install --no-save firebase-admin. Ejecutar desde la raíz del proyecto (app-fixent).

import { readFileSync } from 'node:fs';
import { limpiar, resolverCuenta, sembrar } from './pruebas/ejecutor.js';
import { CASOS_ESCENARIOS, MARCA_ESCENARIOS, resolverProyectoDeEscenarios } from './pruebas/escenarios.js';

const leerArgumentos = (argv) => {
  const opciones = { ejecutar: false, limpiar: false, ayuda: false, cuenta: null, proyecto: null };
  for (let i = 0; i < argv.length; i += 1) {
    const argumento = argv[i];
    if (argumento === '--ejecutar') opciones.ejecutar = true;
    else if (argumento === '--limpiar') opciones.limpiar = true;
    else if (argumento === '--ayuda' || argumento === '-h') opciones.ayuda = true;
    else if (argumento === '--cuenta' || argumento === '--proyecto') {
      const valor = argv[i + 1];
      if (!valor || valor.startsWith('--')) throw new Error(`Falta el valor de ${argumento}.`);
      opciones[argumento.slice(2)] = valor;
      i += 1;
    } else if (argumento.startsWith('--cuenta=')) opciones.cuenta = argumento.slice('--cuenta='.length);
    else if (argumento.startsWith('--proyecto=')) opciones.proyecto = argumento.slice('--proyecto='.length);
    else throw new Error(`Opción desconocida: ${argumento}. Usa --ayuda.`);
  }
  return opciones;
};

const AYUDA = `Escenarios de tickets de Fixent (solo desarrollo).

  node scripts/sembrarEscenarios.js --proyecto desarrollo                        Muestra el plan (no escribe nada)
  node scripts/sembrarEscenarios.js --proyecto desarrollo --ejecutar             Escribe los escenarios
  node scripts/sembrarEscenarios.js --proyecto desarrollo --limpiar              Muestra lo que se borraría
  node scripts/sembrarEscenarios.js --proyecto desarrollo --limpiar --ejecutar   Borra los escenarios

  --cuenta <id>             Empresa (obligatoria solo si hay más de una)
  --proyecto <alias o id>   Obligatorio y solo de desarrollo: rechaza producción sin excepción

Requiere firebase-admin (npm install --no-save firebase-admin) y credenciales fuera del repositorio.`;

const leerProyectos = () => {
  try {
    return JSON.parse(readFileSync('.firebaserc', 'utf8')).projects ?? {};
  } catch {
    return {};
  }
};

const cargarAdmin = async () => {
  try {
    const [app, firestore] = await Promise.all([import('firebase-admin/app'), import('firebase-admin/firestore')]);
    return { ...app, ...firestore };
  } catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND') {
      throw new Error('Falta firebase-admin. Instálalo sin tocar package.json:\n  npm install --no-save firebase-admin');
    }
    throw error;
  }
};

const principal = async () => {
  const opciones = leerArgumentos(process.argv.slice(2));
  if (opciones.ayuda) {
    console.log(AYUDA);
    return;
  }
  // La regla de producción se comprueba ANTES de cargar nada ni abrir una conexión.
  const proyecto = resolverProyectoDeEscenarios(opciones.proyecto, leerProyectos()).id;
  const admin = await cargarAdmin();

  admin.initializeApp({ credential: admin.applicationDefault(), projectId: proyecto });
  const db = admin.getFirestore();
  if (process.env.FIRESTORE_EMULATOR_HOST) console.log(`Usando el emulador de Firestore en ${process.env.FIRESTORE_EMULATOR_HOST}.`);

  const cuenta = await resolverCuenta(db, opciones.cuenta);
  const contexto = { db, Timestamp: admin.Timestamp, cuenta, proyecto, ejecutar: opciones.ejecutar, marca: MARCA_ESCENARIOS };
  await (opciones.limpiar ? limpiar(contexto) : sembrar({ ...contexto, casos: CASOS_ESCENARIOS }));
};

principal().catch((error) => {
  const sinCredenciales = /default credentials|Could not load/i.test(String(error?.message));
  console.error(`\nNo se pudo completar: ${sinCredenciales
    ? 'faltan credenciales. Usa «gcloud auth application-default login» o define GOOGLE_APPLICATION_CREDENTIALS con una clave guardada fuera del repositorio.'
    : error.message}`);
  process.exitCode = 1;
});
