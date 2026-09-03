// Importar las funciones que necesitamos de los SDKs de Firebase
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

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
export const db = getFirestore(app);