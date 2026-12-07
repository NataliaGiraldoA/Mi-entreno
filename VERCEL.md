# Mi entreno en Vercel

Aplicación personal instalable con React, funciones de Vercel y una base SQLite persistente en Turso. El acceso usa el correo y la contraseña de Mi entreno.

## 1. Prepara la base de datos

Crea una base de datos libSQL en Turso y obtén su URL y un token con permiso de lectura y escritura sobre esa base. En la raíz de este proyecto, copia `.env.example` como `.env.local` y completa `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN`. Mantén el token y tus respaldos fuera del repositorio.

Instala las dependencias con Node.js 22.

```powershell
npm ci
```

**Para llevar el historial y las medidas**, usa una base Turso vacía. Ejecuta este comando con la ruta de tu respaldo SQLite.

```powershell
npm run db:setup -- --from-sqlite "C:\ruta\entrenamientos.sqlite"
```

El importador lee el archivo original en modo de solo lectura. Copia los registros de entrenamiento y cardio, las plantillas y cierres, las medidas corporales y los recordatorios que existan en el archivo. Si hay una cuenta de Mi entreno en el respaldo, conserva su correo y contraseña y podrás iniciar sesión en Vercel con ellos. Si el respaldo solo contiene datos, el comando te pedirá crear la cuenta y la vinculará a esos registros.

Si tus datos están en la versión publicada anterior, usa un respaldo de **esa** base. Si tienes una exportación SQL de D1, puedes convertirla a un archivo SQLite nuevo con `sqlite3.exe respaldo.sqlite ".read mi-entreno-export.sql"` desde la carpeta del respaldo y usar ese archivo en el comando anterior. El JSON de **Historial → Copia de seguridad** sirve para importar entrenamientos desde la app. Para llevar medidas y recordatorios hace falta un respaldo de la base que los contiene.

Si vas a empezar con una base vacía, o ya cargaste un respaldo completo directamente en una base libSQL, ejecuta `npm run db:setup` para crear las tablas que falten y configurar la cuenta si todavía hace falta. La terminal pide la contraseña con la entrada oculta.

Antes de publicar, verifica el número de registros importados con `npm run db:check`.

## 2. Publica en Vercel

1. Sube esta carpeta a un repositorio privado e impórtalo en Vercel. Usa como raíz la carpeta que contiene `vercel.json`.
2. En **Settings → Environment Variables**, agrega `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN` en **Production**. Usa una base distinta si también necesitas entornos de vista previa.
3. Despliega el proyecto. `vercel.json` configura `npm run build`, los archivos de la PWA y el enrutamiento de la API.
4. Abre la nueva dirección HTTPS y revisa **Historial** y **Estadísticas → Cuerpo** con tu cuenta.

## 3. Conserva el acceso directo del Escritorio

Cuando hayas verificado el despliegue, sustituye la URL en la línea `start` de tu `Abrir Mi entreno.cmd` por la nueva dirección HTTPS de Vercel.

La PWA instalada queda vinculada a su dominio. Para abrirla desde el celular con la URL nueva, visita el enlace de Vercel e instala la app desde allí.
