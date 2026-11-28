# Entornos de Fixent (desarrollo y producción)

Cada entorno usa su propio proyecto de Firebase, de modo que los datos de prueba
nunca tocan los datos reales.

| Entorno | Comando | Archivo de variables | Proyecto Firebase |
|---|---|---|---|
| Desarrollo | `npm run dev` | `.env.development` | proyecto de desarrollo |
| Producción | `npm run build` / Vercel | `.env.production` / variables de Vercel | `fixent-b6102` |

## Variables requeridas (las seis)

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

Valores: consola de Firebase → Configuración del proyecto → General → Tus apps →
Configuración del SDK. Si falta alguna, la app se detiene con un mensaje que
nombra la variable (no se conecta en silencio a otro proyecto).

Los archivos `.env*` están en `.gitignore`: se crean a mano en cada equipo.

## Vercel (producción)

En Vercel → proyecto → Settings → Environment Variables, cargue las seis
variables con el alcance **Production**. Sin ellas, la app desplegada se detiene
al abrir.

## Firebase CLI

`.firebaserc` define los alias de proyecto. Despliegue explícito por alias:

```
firebase deploy --only firestore:rules --project produccion
```

Al crear el proyecto de desarrollo, añada su alias `desarrollo` en `.firebaserc`.
