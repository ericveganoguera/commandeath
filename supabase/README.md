# Activar las cuentas de Commandeath (Supabase + Google)

Las cuentas son **opcionales**. Mientras `config.js` tenga `supabaseUrl` vacío, la app funciona como siempre: modo invitado, con jugadores y partidas guardados solo en el móvil.

Con cuentas, cada persona inicia sesión con Google, tiene un **código de amigo** de 6 letras, puede crear o unirse a **grupos de juego** y sus estadísticas le siguen a cualquier móvil. En la mesa basta con que **un solo móvil** tenga la sesión iniciada: quien lleva la partida puede sentar a sus amigos o a la gente de sus grupos, y la partida cuenta para todos.

Tiempo estimado: unos 20 minutos. Todo es gratuito.

---

## 1. Crear el proyecto en Supabase

1. Entra en <https://supabase.com>, crea una cuenta y pulsa **New project**.
2. Nombre: `commandeath`. Elige una región cercana (por ejemplo *West EU (Paris)* o *Central EU (Frankfurt)*) y guarda la contraseña de la base de datos en un lugar seguro. La app no la necesita.
3. Cuando el proyecto esté listo, abre **SQL Editor → New query**, pega el contenido entero de [`schema.sql`](schema.sql) y pulsa **Run**. Debe terminar sin errores. Se puede volver a ejecutar sin problema si más adelante se actualiza.

## 2. Crear el acceso con Google

1. Entra en <https://console.cloud.google.com> y crea un proyecto nuevo (por ejemplo `Commandeath`).
2. **APIs y servicios → Pantalla de consentimiento de OAuth** (en la consola nueva: *Google Auth Platform → Branding*):
   - Tipo de usuario: **Externo**.
   - Nombre de la app: `Commandeath`. Correo de asistencia: el tuyo.
   - Dominios autorizados: `supabase.co` y `github.io`.
   - Permisos: solo los básicos (`email`, `profile`, `openid`). Con estos permisos Google no pide verificación.
   - Al terminar, en **Audiencia** pulsa **Publicar la app**. Si no, solo podrán entrar las cuentas que añadas como usuarios de prueba.
3. **Credenciales → Crear credenciales → ID de cliente de OAuth**:
   - Tipo: **Aplicación web**.
   - Orígenes de JavaScript autorizados: `https://ericveganoguera.github.io`
   - URI de redirección autorizados: `https://TU-PROYECTO.supabase.co/auth/v1/callback`
     (la URL exacta aparece en Supabase, en el paso 3).
4. Copia el **ID de cliente** y el **secreto del cliente**.

## 3. Conectar Google con Supabase

1. En Supabase: **Authentication → Sign In / Providers → Google**. Actívalo y pega el ID y el secreto del paso anterior. Ahí mismo verás la *Callback URL* que va en Google.
2. **Authentication → URL Configuration**:
   - **Site URL**: `https://ericveganoguera.github.io/commandeath/`
   - **Redirect URLs**: añade `https://ericveganoguera.github.io/commandeath/` y, para probar en el ordenador, `http://localhost:8000/`.

## 4. Pegar las claves en la app

1. En Supabase: **Project Settings → API** (o **API Keys**). Copia:
   - la **Project URL** (`https://xxxxxxxx.supabase.co`);
   - la clave **anon public** (o la nueva **publishable key**, que empieza por `sb_publishable_`).
2. Ponlas en [`../config.js`](../config.js):

   ```js
   window.COMMANDEATH_CONFIG = {
     supabaseUrl: 'https://xxxxxxxx.supabase.co',
     supabaseAnonKey: 'eyJhbGciOi…',
     apple: false,
   };
   ```

   Esta clave es **pública por diseño**: va dentro de la web y cualquiera puede verla. Quien protege los datos son las políticas de seguridad (RLS) de `schema.sql`. **Nunca** pongas aquí la clave `service_role` ni la contraseña de la base de datos.

3. Publica el cambio (commit y push). En el móvil, cierra y abre la app para que coja la versión nueva: en el menú principal aparecerá **Cuenta y amigos**.

---

## Qué protege la base de datos

- Cada persona solo ve su perfil, el de sus amigos (y solicitudes), el de la gente de sus grupos y el de quien haya jugado con ella.
- Solo se ven las partidas en las que has jugado, las que has registrado tú o las de tus grupos.
- Para guardar una partida, cada jugador con cuenta tiene que ser **tú, un amigo aceptado o alguien de un grupo tuyo**. No se puede meter a desconocidos en tus estadísticas.
- Las partidas solo se crean a través de la función `save_game`, que valida los datos. Nadie puede escribir directamente en las tablas.
- Solo quien registró una partida puede borrarla.
- **Eliminar mi cuenta** borra perfil, amistades y grupos. En las partidas de los demás esa persona queda como invitado, para no estropear sus estadísticas.

## Añadir «Iniciar sesión con Apple» más adelante

Requiere la cuenta de pago de Apple Developer (99 €/año).

1. En <https://developer.apple.com/account>:
   - Crea un **App ID** con *Sign in with Apple*.
   - Crea un **Services ID** (por ejemplo `io.github.ericveganoguera.commandeath`). Configura su dominio como `TU-PROYECTO.supabase.co` y su URL de retorno como `https://TU-PROYECTO.supabase.co/auth/v1/callback`.
   - Crea una **Key** con *Sign in with Apple* y descarga el archivo `.p8`.
2. En Supabase: **Authentication → Sign In / Providers → Apple**. Actívalo y rellena el Services ID, el Team ID, el Key ID y el secreto generado a partir de la clave `.p8`. Supabase explica cómo generarlo.
3. En `config.js`, pon `apple: true`. Aparecerá el botón **Continuar con Apple**.

## Avisos

- En el plan gratuito, Supabase **pausa el proyecto tras 7 días sin uso**. Se reactiva desde el panel con un clic. Con un uso semanal normal no pasa.
- En el iPhone con la app instalada, el inicio de sesión con Google se abre en una ventana de Safari dentro de la app y debería volver sola al terminar. Si en algún móvil se queda en Safari, basta con cerrar esa ventana y volver a abrir la app, porque la sesión ya queda iniciada.
- Si no hay conexión al acabar una partida, queda **pendiente de subir** y se sube sola la próxima vez que haya internet.
