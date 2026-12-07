# Mi entreno

Abre **Abrir Mi entreno.cmd** con doble clic y deja la ventana del servidor abierta mientras usas la app. También puedes iniciarla desde una terminal con `npm start` y abrir http://127.0.0.1:8761. Requiere Node.js 22.13 o posterior. Puedes usarla sin conexión a internet.

- **frontend/react/** contiene el código de la interfaz React y los cronómetros. **frontend/app.js** es la compilación que sirve el backend.
- **backend/** contiene la API local, la validación y el acceso a SQLite.
- **data/entrenamientos.sqlite** se crea al iniciar la aplicación. Guarda las series y el cardio en este equipo.

Si vienes del archivo HTML anterior, abre ese archivo y selecciona **Historial → Descargar copia**. En esta versión, selecciona **Historial → Importar copia** y elige el JSON. Puedes descargar una copia nueva desde la misma pantalla. Al importar, las series que ya existen en este equipo tienen prioridad.

Para editar la interfaz, instala las dependencias con `npm ci` y recompila con `npm run build`. La aplicación instalada ya trae la compilación y puede ejecutarse sin reinstalar los paquetes. El estado de los cronómetros se conserva en el navegador; los entrenamientos y el cardio se guardan en SQLite.
