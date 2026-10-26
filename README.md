# Sistema de Gestión de Prácticas Profesionales

Aplicación web para coordinar el proceso de prácticas: registro de empresas, publicación y revisión de ofertas, hojas de vida, selección y envío de candidatos, postulaciones y seguimiento.

## Requisitos

- Node.js 20.19 o posterior (o 22.12 o posterior) y npm.
- MySQL 8.0 o posterior. El esquema actual se puede crear desde `backend/schema.sql`.
- Acceso a la base de datos configurado en `backend/.env`.
- Credenciales SMTP si se van a probar las notificaciones por correo.

El correo de activación de empresas incluye un enlace al sistema web. Por defecto utiliza `https://gestion-practicas-poli.netlify.app/`; si cambia el sitio, configura `FRONTEND_URL` en `backend/.env` y reinicia el backend. Este enlace también aparece al reenviar la habilitación.

Para configurar el correo transaccional con Brevo y exponer temporalmente el backend mediante ngrok durante una demostración, consulta el [manual técnico de configuración](manuales_usuario/Manual_Configuracion_Brevo_Ngrok.docx).

## Configuración local

1. Desde la raíz del proyecto, copia `backend/.env.example` a `backend/.env` y completa los valores en tu equipo:

   ```powershell
   Copy-Item backend\.env.example backend\.env
   ```

   No compartas ni subas `backend/.env`.
2. Crea la base de datos en MySQL Workbench ejecutando `backend/schema.sql`. Desde PowerShell, instala las dependencias del backend y crea la primera cuenta de Coordinación:

   ```powershell
   Set-Location backend
   npm ci
   npm run crear-coordinador
   ```

   El asistente crea **un usuario en la tabla `usuarios` con rol Coordinador**; no crea otra tabla ni una pantalla del frontend. Solicita nombre, correo y una contraseña de 6 a 15 caracteres. La contraseña se transforma con bcrypt en un hash no reversible antes de guardarse. No hay una clave predeterminada. Se ejecuta una sola vez cuando la base nueva todavía no tiene una cuenta de Coordinación. Si ya hay un coordinador, el asistente se detiene sin crear otro.
3. En la misma terminal, inicia el backend:

   ```powershell
   npm start
   ```

   La API queda disponible en `http://localhost:3000/api`.

4. En otra terminal, inicia el frontend local:

   ```powershell
   Set-Location frontend
   npm ci
   npm run dev
   ```

   Vite muestra la dirección local; normalmente es `http://localhost:5173`. En desarrollo, la aplicación usa `http://localhost:3000/api` si no se define `VITE_API_URL`.

El backend permanece activo mientras el proceso `npm start` siga ejecutándose. En un uso normal, deja abierta su terminal; `Ctrl+C` lo detiene. ngrok también debe seguir ejecutándose para que el backend local sea accesible desde internet. Estos comandos no instalan el proyecto como servicio permanente de Windows.

## Compilar y publicar el frontend en Netlify

1. Inicia sesión o crea una cuenta en [Netlify](https://app.netlify.com/). Publicar `dist` sube solo el frontend: el backend debe estar activo y accesible por una URL pública.
2. Desde PowerShell, en la carpeta del frontend, crea la configuración de producción y reemplaza la URL de ejemplo por la URL HTTPS del backend (incluye `/api`):

   ```powershell
   Set-Location frontend
   Copy-Item .env.example .env.production
   notepad .env.production
   ```

   `VITE_API_URL` se incorpora en el build. No compiles con el valor `tu-api.example`; cada vez que cambie la URL pública del backend, actualiza este archivo y genera un build nuevo.
3. Compila el frontend:

   ```powershell
   npm ci
   npm run lint
   npm run build
   ```

   Vite genera `frontend/dist/`. En Netlify, abre el [publicador manual](https://app.netlify.com/drop) y arrastra la carpeta `dist` para publicarla o actualizar el sitio.
4. Copia el dominio asignado por Netlify y configúralo en `FRONTEND_ORIGINS` y `FRONTEND_URL` de `backend/.env`; reinicia el backend. `FRONTEND_ORIGINS` debe ser el origen del sitio, sin `/api` ni barra al final. `FRONTEND_URL` es el enlace al que lleva el correo de activación.

Para una demostración temporal, inicia el backend en una terminal y `ngrok http 3000` en otra. Mantén ambas abiertas y el computador conectado. Si apagas el equipo o se cierra uno de esos procesos, el frontend publicado dejará de comunicarse con el backend hasta volver a iniciarlo. Para un servicio disponible permanentemente, el backend debe alojarse en un servidor que permanezca en línea; ngrok en el computador personal no sustituye ese alojamiento.

## Desplegar backend en Railway con el frontend en Netlify

El frontend puede permanecer en Netlify mientras la API Node.js y MySQL se alojan en Railway. Son servicios separados, aunque se administren desde el mismo proyecto de Railway. Revisa el costo vigente del proveedor antes de publicar.

1. Crea un proyecto en Railway, añade un servicio desde el repositorio y configura su directorio raíz como `/backend`. El servicio detecta `backend/package.json`; el comando de inicio es `npm start` y el servidor usa el puerto `PORT` que Railway proporciona.
2. Añade un servicio MySQL al proyecto. En las variables del servicio backend, conecta las credenciales de MySQL con las variables del servicio de base de datos:

   ```text
   DB_HOST=${{MySQL.MYSQLHOST}}
   DB_PORT=${{MySQL.MYSQLPORT}}
   DB_USER=${{MySQL.MYSQLUSER}}
   DB_PASSWORD=${{MySQL.MYSQLPASSWORD}}
   DB_NAME=${{MySQL.MYSQLDATABASE}}
   ```

   Si el servicio MySQL tiene otro nombre, selecciona las referencias correspondientes a ese servicio. No guardes estas credenciales en el repositorio ni subas un archivo `.env`.
3. Configura `FRONTEND_ORIGINS` con el dominio de Netlify, sin `/` al final, y `FRONTEND_URL` con la URL del sitio de Netlify. Agrega las variables `SMTP_*` en Railway solo si se usarán correos; sus claves también deben mantenerse privadas.
4. Antes de migrar, haz una copia de seguridad de la base actual. Para conservar las cuentas y los registros, exporta e importa la base completa; `backend/schema.sql` crea una estructura nueva y datos de referencia, pero no contiene los registros actuales. No ejecutes el esquema inicial sobre una base existente. Revisa y aplica únicamente las migraciones pendientes.
5. Genera un dominio público para el servicio backend. Despliega y comprueba que la URL responda en `/` con `¡Servidor funcionando!`. Configura `VITE_API_URL` en la compilación de producción del frontend con la URL del backend seguida de `/api`, y vuelve a publicar el frontend en Netlify.

El backend solo aceptará el origen configurado en `FRONTEND_ORIGINS`. No uses ngrok para sustituir este despliegue permanente.

## Base de datos

Para una instalación nueva, abre `backend/schema.sql` en MySQL Workbench y ejecútalo en una instancia vacía. El script crea `gestion_practicantes`, sus 17 tablas y los roles y áreas básicos; no incluye cuentas ni datos personales.

No ejecutes `schema.sql` sobre una base existente. Las migraciones SQL de `backend/` son para actualizar bases anteriores y se ejecutan manualmente, por lo general una sola vez. Antes de aplicarlas, haz una copia de seguridad, revisa qué cambios ya existen y ejecuta únicamente las migraciones pendientes sobre la base correcta. No ejecutes todos los scripts automáticamente ni sobre datos de producción sin validar el impacto.

Para guardar la ciudad de las ofertas, aplica `backend/migracion_ciudad_ofertas.sql` si la columna `ofertas.ciudad` aún no existe. Las ofertas anteriores mantienen la ciudad sin registrar hasta que se editen.

Al cargar una lista de estudiantes, usa los nombres oficiales de los programas. La planilla reconoce los niveles técnico, tecnólogo y profesional.

La carga de listas guarda los estudiantes válidos y conserva los incompletos para revisión en la base de datos. Coordinación y los asesores con permiso de edición pueden editarlos en «Estudiantes incompletos»; solo se crea o actualiza su cuenta cuando todos los datos son válidos. Si faltan columnas reconocidas, sus valores se completan manualmente. Se requiere aplicar `backend/migracion_listas_pendientes.sql` antes de usar este flujo; no se aceptan planillas sin ninguna columna reconocible.

Si el servidor devuelve una respuesta inesperada, la interfaz muestra un aviso sin detalles técnicos. Cuando una operación puede haberse completado, se recomienda verificar su resultado antes de repetirla. Si ocurre un error al mostrar una pantalla, se ofrece recargarla; esto no garantiza recuperar cambios que no se hayan guardado.

Coordinación y asesoría con permiso de edición pueden seleccionar y eliminar definitivamente registros incompletos del semestre consultado. Esta acción elimina únicamente los datos pendientes seleccionados, no las cuentas o historiales que puedan existir.

Coordinación y asesoría con permiso de edición pueden seleccionar y retirar estudiantes habilitados del semestre consultado. El retiro desactiva la cuenta para todos los semestres, cierra las sesiones y conserva hojas de vida y registros relacionados. Al cargar nuevamente una lista válida con el mismo correo y documento, la cuenta se reactiva con el documento como contraseña inicial y debe cambiarla al ingresar; actualizar una cuenta que ya estaba activa no cambia su contraseña. Este flujo requiere `backend/migracion_recuperacion_contrasena.sql` para invalidar solicitudes de recuperación pendientes.

Solo coordinación puede administrar asesores en «Administrar asesores»: registrar o modificar sus datos, dar o retirar el permiso global de edición, desactivar o reactivar su acceso y restablecer su contraseña a la cédula. La consulta es obligatoria; editar incluye aprobar, enviar y eliminar registros en las funciones disponibles para asesoría. El asesor ingresa desde coordinación, no accede a la administración de asesores y debe cambiar la contraseña inicial. Después solo coordinación puede restablecerla. El cambio de datos no modifica la contraseña; antes de restablecerla, una cuenta antigua sin cédula válida debe recibir una mediante «Editar datos». Los cambios de datos, permisos, estado y contraseña cierran sus sesiones. Aplica `backend/migracion_permisos_asesor.sql` antes de iniciar el backend actualizado: las cuentas de asesor anteriores quedan inicialmente solo con consulta.

La recuperación de contraseña está disponible para estudiantes, empresas activas y sus contactos mediante un código enviado al correo registrado. Requiere aplicar `backend/migracion_recuperacion_contrasena.sql` y configurar SMTP en el backend. El código vence a los 15 minutos, admite cinco intentos y solo puede utilizarse una vez; al cambiar la contraseña se cierran las sesiones existentes. Las solicitudes para coordinación y asesoría no están habilitadas. El mensaje de solicitud no confirma si una cuenta existe y la aceptación del correo por SMTP no garantiza su entrega.

El catálogo compartido en `backend/utils/programas.json` incluye los tres programas principales de sistemas, Tecnología en Desarrollo de Software e Ingeniería en Ciencia de Datos. El backend y el frontend deben desplegarse con ese archivo. La [lista de Ingeniería del Politécnico](https://www.politecnicojic.edu.co/programas-ingenierias) identifica Desarrollo de Software en Apartadó; la sede no se añade al nombre en la aplicación, que actualmente no registra sedes por separado. La inclusión de programas adicionales depende de confirmar que correspondan al área y al alcance de coordinación.

Al crear una oferta, se elige un programa del catálogo, con Tecnología en Sistematización de Datos como opción inicial. Las ofertas anteriores con «Cualquier programa» conservan ese valor al editarse. El programa de la oferta no restringe el envío de hojas de vida; se siguen exigiendo hojas completas y aprobadas y una oferta activa.

Cada oferta nueva corresponde a un practicante y a Medellín; estos valores son fijos y también se validan en el backend. Se propone una fecha de inicio del contrato siete días después de la creación y no se permiten nuevas fechas anteriores al día actual en Colombia. Al editar una oferta anterior puede conservarse su fecha pasada sin cambiarla; también se conservan la ciudad y los cupos registrados, incluso si difieren de los valores para ofertas nuevas.

La oferta presenta la descripción de funciones antes de los campos opcionales de experiencia y herramientas, y propone prioridad Normal. La gestión de contactos de la empresa está en «Actualizar empresa»; la oferta conserva la relación con el contacto autenticado para que coordinación pueda consultarla.

Las empresas pueden eliminar sus propias ofertas; coordinación y asesoría con permiso de edición conservan su permiso de eliminación. Una oferta con registros relacionados, como postulaciones, envíos o cartas, no se puede eliminar; si está publicada puede pausarse.

La vigencia de una oferta aprobada es de 15 días, descontando el tiempo pausado. Se cierra al vencer o cuando una candidatura alcanza contratación o una etapa posterior; los envíos y el seguimiento se conservan. La empresa puede enviarla nuevamente a revisión y, al ser aprobada, comienza una nueva vigencia. Antes de activar esta función, respalda la base de datos y ejecuta una sola vez `backend/migracion_vigencia_ofertas.sql`; las ofertas disponibles existentes comienzan un nuevo plazo de 15 días al ejecutar la migración y las pausadas empiezan con 15 días disponibles al reanudarse. Reinicia el backend después de aplicar la migración.

El registro de empresa marca y valida los campos obligatorios en el navegador, y el backend vuelve a validar razón social, actividad, dirección, datos del contacto, NIT, cédula, correos y teléfonos antes de crear registros. Los campos de texto usan límites mínimos y máximos acordes con su tipo; los teléfonos admiten de 7 a 10 dígitos, la cédula de 5 a 10 y el NIT de 1 a 10 dígitos, con guion o puntos opcionales. Para facilitar las pruebas públicas no se comprueba el dígito verificador, por lo que un NIT aceptado no necesariamente es real. La página web es opcional, pero si se informa debe ser una URL válida de hasta 255 caracteres. El botón «Limpiar» vacía el formulario de registro sin enviar los datos.

En el registro, la fecha aparece debajo de la cédula y solo el NIT muestra una indicación permanente; los mensajes de validación siguen apareciendo cuando hay datos incorrectos.

En registro y actualización de empresa, el teléfono y el celular se ingresan sin indicativo de país y admiten como máximo 10 números. El NIT puede pegarse con puntos y guion. El registro usa una sola conexión de la base de datos para guardar la empresa, la cuenta y el contacto en una transacción.

El nombre completo del contacto admite de 3 a 120 caracteres y el cargo de 2 a 70, sin números. Se aplican los mismos límites al registrar o actualizar la empresa y al agregar otros contactos; en estos últimos el cargo es opcional.

La página web de la empresa es opcional. Al registrar o actualizar, si se proporciona una dirección, el sistema intenta comprobar que responda; si no puede hacerlo, advierte y permite cancelar o guardar. Una respuesta no demuestra que la página pertenezca a la empresa. Algunos sitios legítimos pueden bloquear la comprobación o estar temporalmente fuera de servicio.

Al registrarse una empresa, se envía un correo de confirmación a la dirección registrada y otro aviso a coordinación. La empresa sigue pendiente hasta que coordinación la habilite, momento en que recibe otro correo con instrucciones de ingreso. Si falla alguna notificación de registro, se informa en pantalla sin volver a crear la empresa; revisa la configuración SMTP y contacta a coordinación.

El envío de correo reintenta los tiempos de espera durante la conexión inicial, no los fallos después de transmitir el mensaje para evitar duplicados. Al activar una empresa se informa si no se pudo confirmar el envío; coordinación puede usar «Reenviar correo» mientras la empresa no haya cambiado su contraseña inicial. La aceptación por el servidor SMTP no garantiza la entrega final al buzón.

Para actualizar una empresa se selecciona uno de sus datos registrados: NIT, correo o cédula. La consulta entrega un permiso temporal de cinco minutos para editarla. **Estos identificadores no acreditan la identidad de quien los introduce**: conocer uno permite acceder y modificar datos, por lo que este mecanismo no es apropiado para un entorno público sin una verificación adicional. Al habilitar la empresa, el correo incluye la cédula registrada como contraseña temporal; tras el primer ingreso se solicita cambiarla.

En el cambio de contraseña del primer ingreso se introduce la cédula como clave actual, con máximo 10 caracteres. La nueva contraseña y su confirmación admiten hasta 15 caracteres; la nueva debe tener al menos 6 y ser distinta de la cédula. Las contraseñas ya existentes no se modifican.

La hoja de vida y las ofertas también validan campos en el formulario y en el backend. La hoja exige nombres y apellidos de 2 a 100 caracteres, dirección de 5 a 200, celular válido y correo con formato correcto; los campos opcionales, estudios, experiencias y referencias solo se validan si se diligencian. Los años deben tener cuatro dígitos y los teléfonos, entre 7 y 10. En las ofertas se controlan el perfil (3 a 100), ciudad (2 a 100), descripción (hasta 3000), experiencia (hasta 150), herramientas (hasta 255), cupos, prioridad y fecha. Ambos formularios incluyen «Limpiar»; al editar, se pide confirmación antes de descartar los cambios no guardados.

En la hoja de vida, los nombres, apellidos, nombres de referencias y jefes, cargos, parentescos e idiomas no admiten números. Las direcciones, instituciones, empresas, cursos, funciones y tiempo laborado pueden contenerlos. Los teléfonos admiten de 7 a 10 dígitos; al pegar un número colombiano de 12 dígitos con indicativo 57, se conserva el número nacional. Los niveles de idiomas se seleccionan como E, B o R.

El estudiante, coordinación y las empresas pueden consultar el detalle de la hoja de vida con los colores institucionales del sistema. El PDF adjunto a los correos usa el mismo estilo y muestra la foto cuando está disponible. Se genera al enviar las hojas; los archivos enviados antes del rediseño no se modifican.

La foto de perfil en la hoja de vida institucional es opcional; se aceptan archivos JPG o PNG de hasta 5 MB. Las empresas valoran que los estudiantes la incluyan. Las hojas existentes sin foto se conservan así, y se puede agregar o reemplazar la imagen al corregir la hoja. La foto se muestra en el detalle para coordinación y para la empresa dueña de la oferta donde se envió la candidatura.

En seguimiento, la empresa selecciona el estado, agrega una observación opcional y confirma con «Actualizar». Coordinación y asesoría consultan el estado actual, su observación y el historial; no modifican el proceso.

## Comprobaciones antes de la revisión

Desde `frontend/`:

```powershell
npm run lint
npm run build
node --test
```

Desde `backend/`, ejecuta `npm test`. Las pruebas automatizadas no requieren credenciales reales de correo. Para comprobar que el backend responde, abre `http://localhost:3000/`; debe mostrar `¡Servidor funcionando!`.

## Datos y credenciales

- No incluyas archivos `.env`, `backend/.sessions.json`, respaldos de base de datos, tokens ni datos personales en la entrega.
- Usa cuentas de prueba y no envíes correos reales durante la demostración.
- No incluyas `frontend/.env.production` en el ZIP; usa `frontend/.env.example` como plantilla y define la URL de API del entorno de destino.
