// Datos de prueba reales para una empresa de Fixent (Ronda 5, punto 28) y su limpieza en bloque.
//
//   node scripts/sembrarPruebas.js --proyecto desarrollo                       Muestra el plan. No escribe nada.
//   node scripts/sembrarPruebas.js --proyecto desarrollo --ejecutar            Escribe los datos (pide confirmar el proyecto).
//   node scripts/sembrarPruebas.js --proyecto desarrollo --limpiar             Muestra lo que se borraría.
//   node scripts/sembrarPruebas.js --proyecto desarrollo --limpiar --ejecutar  Lo borra (pide confirmar el proyecto).
//   Siempre con --proyecto <alias o id> (p. ej. desarrollo): no elige proyecto solo, porque el «default» de .firebaserc es
//   producción, que además exige --permitir-produccion. Opcional: --cuenta <id> (si hay más de una empresa).
//
// Por qué un script con el Admin SDK y no la aplicación: las reglas de Firestore obligan a que toda marca de tiempo
// sea la hora del servidor (RN-401) y prohíben borrar tickets. Eso protege a los clientes y no se debilita para
// probar; el Admin SDK, que corre con una credencial del propietario del proyecto, puede fijar fechas pasadas y
// borrar. Por eso solo se usa desde este script, a mano, y nunca desde el navegador.
//
// Credenciales: nunca dentro del repositorio. Dos opciones, la primera sin archivo de clave:
//   1) gcloud auth application-default login
//   2) GOOGLE_APPLICATION_CREDENTIALS=<ruta fuera del repositorio a la clave de una cuenta de servicio>
// Requiere: npm install --no-save firebase-admin   (no modifica package.json: el cliente web no lo necesita).
// Ejecutar desde la raíz del proyecto (app-fixent).

import { readFileSync } from 'node:fs';
import { limpiar, resolverCuenta, resolverProyecto, sembrar } from './pruebas/ejecutor.js';

const leerArgumentos = (argv) => {
  const opciones = { ejecutar: false, limpiar: false, ayuda: false, permitirProduccion: false, cuenta: null, proyecto: null };
  for (let i = 0; i < argv.length; i += 1) {
    const argumento = argv[i];
    if (argumento === '--ejecutar') opciones.ejecutar = true;
    else if (argumento === '--limpiar') opciones.limpiar = true;
    else if (argumento === '--ayuda' || argumento === '-h') opciones.ayuda = true;
    else if (argumento === '--permitir-produccion') opciones.permitirProduccion = true;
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

const AYUDA = `Datos de prueba de Fixent.

  node scripts/sembrarPruebas.js --proyecto desarrollo                        Muestra el plan (no escribe nada)
  node scripts/sembrarPruebas.js --proyecto desarrollo --ejecutar             Escribe los datos de prueba
  node scripts/sembrarPruebas.js --proyecto desarrollo --limpiar              Muestra lo que se borraría
  node scripts/sembrarPruebas.js --proyecto desarrollo --limpiar --ejecutar   Borra los datos de prueba

  --cuenta <id>             Empresa (obligatoria solo si hay más de una)
  --proyecto <alias o id>   Proyecto de Firebase (obligatorio; los alias salen de .firebaserc)
  --permitir-produccion     Solo si de verdad quieres escribir en producción

Requiere firebase-admin (npm install --no-save firebase-admin) y credenciales fuera del repositorio:
  gcloud auth application-default login   o   GOOGLE_APPLICATION_CREDENTIALS=<clave fuera del repositorio>`;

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

// -------------------------------------------------------------------------------------------------- principal
const principal = async () => {
  const opciones = leerArgumentos(process.argv.slice(2));
  if (opciones.ayuda) {
    console.log(AYUDA);
    return;
  }
  const admin = await cargarAdmin();
  const proyecto = resolverProyecto(opciones.proyecto, leerProyectos(), { permitirProduccion: opciones.permitirProduccion }).id;

  admin.initializeApp({ credential: admin.applicationDefault(), projectId: proyecto });
  const db = admin.getFirestore();
  if (process.env.FIRESTORE_EMULATOR_HOST) console.log(`Usando el emulador de Firestore en ${process.env.FIRESTORE_EMULATOR_HOST}.`);

  const cuenta = await resolverCuenta(db, opciones.cuenta);
  const contexto = { db, Timestamp: admin.Timestamp, cuenta, proyecto, ejecutar: opciones.ejecutar };
  await (opciones.limpiar ? limpiar(contexto) : sembrar(contexto));
};

principal().catch((error) => {
  const sinCredenciales = /default credentials|Could not load/i.test(String(error?.message));
  console.error(`\nNo se pudo completar: ${sinCredenciales
    ? 'faltan credenciales. Usa «gcloud auth application-default login» o define GOOGLE_APPLICATION_CREDENTIALS con una clave guardada fuera del repositorio.'
    : error.message}`);
  process.exitCode = 1;
});
