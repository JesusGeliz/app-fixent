// Importar las funciones que necesitamos de los SDKs de Firebase
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBJEj0jYy7mWF4JMNWi_LHePeo4LqsnxAs",
  authDomain: "fixent-b6102.firebaseapp.com",
  projectId: "fixent-b6102",
  storageBucket: "fixent-b6102.firebasestorage.app",
  messagingSenderId: "508788774746",
  appId: "1:508788774746:web:af807cf404c2b9326b0563"
};

// Inicializar Firebase
const app = initializeApp(firebaseConfig);

// Exportar la Autenticación (Para la HU-00) y la Base de Datos (Para la HU-05)
export const auth = getAuth(app);

// Caché persistente en IndexedDB: requisito de la arquitectura Offline-First.
// Sin ella, el "Modo Lectura" queda vacío al recargar sin red porque la caché en
// memoria muere con la pestaña. El gestor multi-pestaña evita que dos pestañas
// compitan por el mismo almacenamiento local. Si IndexedDB no está disponible
// (p. ej. navegación privada), el SDK degrada a caché en memoria sin romper la app.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
