# Examen Anti Trampas — Guía paso a paso

App para **Android y iPhone** donde el maestro crea exámenes y ve en tiempo real
quién hace trampa. No necesitas saber programar para seguir esta guía.

---

## ¿Qué hace la app?

**Maestro**
- Crea su cuenta con correo y contraseña.
- Crea exámenes con preguntas de **opción múltiple** (se califican solas) y **abiertas** (las calificas tú con un botón).
- Recibe un **código de 6 letras** para compartir con sus alumnos.
- Ve en vivo quién está haciendo el examen, quién entregó, su calificación y **todo lo sospechoso**.
- Puede cerrar el examen, borrar un intento para que el alumno lo repita, o borrar el examen.

**Alumno**
- No necesita cuenta: abre la app, toca "Soy alumno", escribe el código y su nombre.
- Antes de empezar se le avisa qué se va a vigilar (esto también lo pide Google y Apple).

**Lo que detecta la app (y le avisa al alumno en pantalla)**

| Trampa | Cómo se detecta |
|---|---|
| Salir de la app o abrir otra | Se registra cuándo salió y cuánto tiempo estuvo fuera |
| Bajar las notificaciones o abrir burbujas/ventanas flotantes (por ejemplo, asistentes de IA) | El examen "pierde el foco" |
| Capturas de pantalla | En Android se **bloquean**; en iPhone se registran |
| Pantalla dividida | Se registra |
| Pegar texto copiado | Se detecta texto largo que aparece de golpe |
| Cerrar la app y volver a entrar | Se registra como "reingreso" |
| Botón "atrás" de Android | Está bloqueado y se registra el intento |
| Entregar demasiado rápido | El maestro elige un tiempo mínimo |
| Copiar la respuesta de otro alumno | Las respuestas abiertas idénticas se marcan en los **dos** alumnos |

Además:
- Las preguntas y opciones salen en **distinto orden para cada alumno**.
- El celular **nunca recibe la respuesta correcta**; la calificación la calcula el servidor.
- Si se va el internet, las respuestas se siguen guardando en el celular y se envían al volver la conexión.
- La pantalla no se apaga durante el examen y, al acabarse el tiempo, el examen se entrega solo.

> Ninguna app evita el 100 % de la trampa (por ejemplo, no puede ver otro celular
> en la mesa). Lo que hace es **disuadir** y darle al maestro un **reporte claro**.

---

## Paso 1 — Crear la base de datos en Supabase (gratis)

Supabase es el "servidor en la nube" donde se guardan los exámenes. Reemplaza a
la PC con SQL Server que usabas antes, y por eso ahora funciona desde cualquier
lugar con internet.

1. Entra a **supabase.com** → *Start your project* → crea una cuenta (puedes usar tu GitHub).
2. Presiona **New project**:
   - *Name*: `examen-anti-trampas`
   - *Database Password*: inventa una y guárdala.
   - *Region*: la más cercana a ti.
3. Espera 1–2 minutos a que se cree el proyecto.

## Paso 2 — Crear las tablas

1. En el menú de la izquierda abre **SQL Editor**.
2. Abre el archivo [`supabase/schema.sql`](supabase/schema.sql) de este proyecto, **copia todo** y pégalo en el editor.
3. Presiona **Run**. Debe decir *Success*.

## Paso 3 — Permitir que los alumnos entren sin cuenta

1. Ve a **Authentication** → **Sign In / Providers** (o *Providers*).
2. Activa **Allow anonymous sign-ins** y guarda.
3. (Opcional, para hacer pruebas) En **Email** puedes desactivar *Confirm email* para que los maestros no tengan que confirmar su correo. Antes de publicar la app, vuelve a activarlo.

## Paso 4 — Conectar la app con tu base de datos

1. En Supabase ve a **Project Settings** → **API** (o *Data API* / *API Keys*).
2. Copia el **Project URL** (se ve como `https://abcdefgh.supabase.co`).
3. Copia la clave **anon public** (o *Publishable key*). **No** copies la *service_role* / *secret*.
4. En GitHub abre el archivo [`app/src/lib/config.ts`](app/src/lib/config.ts), toca el lápiz ✏️ para editarlo y reemplaza:
   - `PEGA_AQUI_TU_PROJECT_URL` por tu Project URL,
   - `PEGA_AQUI_TU_ANON_KEY` por tu clave anon.
5. Presiona **Commit changes**.

## Paso 5 — Probar la app en tu celular (sin publicarla)

Necesitas una computadora (Windows sirve) y tu celular en **la misma red Wi-Fi**.

1. Instala **Node.js** (versión LTS) desde nodejs.org.
2. Instala **Git** desde git-scm.com.
3. Abre la terminal ("Símbolo del sistema" o "PowerShell") y escribe, uno por uno:

```bash
git clone -b app-movil https://github.com/Joshepadiel/examen-para-trampas.git
```

```bash
cd examen-para-trampas/app
```

```bash
npm install
```

```bash
npx expo start
```

4. En tu celular instala **Expo Go** (Play Store o App Store).
5. Escanea el código QR que aparece en la terminal:
   - **Android**: desde la app Expo Go.
   - **iPhone**: con la cámara.
6. Si no conecta, detén con `Ctrl + C` y usa:

```bash
npx expo start --tunnel
```

Prueba con dos celulares: uno como maestro y otro como alumno.

> **Importante:** Expo Go es una app genérica de pruebas. En Expo Go **no funcionan**
> la detección de notificaciones, ventanas flotantes y pantalla dividida, ni fijar la
> app o borrar el portapapeles. Para eso necesitas instalar **tu propia app** (Paso 5b).

## Paso 5b — Instalar tu propia app en Android (vigilancia completa)

Se compila gratis en la nube de Expo (EAS) y te da un archivo `.apk` para instalar.
Solo hay que repetirlo cuando cambie el código nativo; los cambios normales se
siguen viendo al momento con `npx.cmd expo start`.

1. Crea una cuenta gratis en **expo.dev**.
2. En PowerShell, dentro de la carpeta `app`, primero baja los últimos cambios:

```bash
git pull
```

```bash
npm.cmd install
```

3. Inicia sesión en Expo (pide tu correo y contraseña de expo.dev):

```bash
npx.cmd eas-cli@latest login
```

4. Manda a compilar la app de Android:

```bash
npx.cmd eas-cli@latest build -p android --profile development
```

   - Si pregunta *"Would you like to automatically create an EAS project?"* → **Y**.
   - Si pregunta por el *Android keystore* → **Y** (Expo lo genera y lo guarda por ti).
   - Tarda entre 10 y 30 minutos. Al final muestra un **enlace y un código QR**.
5. Abre ese enlace **en el celular**, descarga el `.apk` e instálalo. Si Android
   pregunta, permite "instalar apps de origen desconocido" para tu navegador.
6. En la computadora arranca el servidor como siempre:

```bash
npx.cmd expo start
```

7. Abre la app **Examen Anti Trampas** que instalaste (ya no Expo Go) y escanea el QR,
   o elige el servidor que aparece en la lista.

**Qué hace de más esta versión en Android:**
- Oculta las ventanas flotantes de otras apps (burbujas, asistentes de IA) en Android 12 o más nuevo.
- Detecta cuando el alumno baja las notificaciones o algo se pone encima del examen.
- Detecta la pantalla dividida.
- Pide **fijar la app** al empezar el examen: si el alumno acepta, no puede salir sin que quede registrado.
- Borra el portapapeles al empezar y cada vez que el alumno vuelve a la app.

## Paso 5c — Panel del maestro en la computadora (GitHub Pages)

La app también funciona en el navegador. Así el maestro puede ver el examen en
vivo en la computadora o proyectarlo en el salón.

**Activarlo (una sola vez):**
1. En GitHub abre tu repositorio → **Settings** → **Pages** (menú izquierdo).
2. En *Build and deployment* → *Source* elige **Deploy from a branch**.
3. En *Branch* elige **gh-pages** y carpeta **/ (root)** → **Save**.
4. Espera 1–2 minutos. La página queda en:
   **https://joshepadiel.github.io/examen-para-trampas/**

La política de privacidad queda en:
**https://joshepadiel.github.io/examen-para-trampas/privacidad.html**

> Los alumnos también pueden hacer el examen desde el navegador, pero ahí la
> vigilancia es más limitada (solo detecta si cambian de pestaña y si pegan texto).
> Para exámenes importantes, que usen la app.

## Paso 6 — Publicar en Play Store y App Store (cuando esté lista)

La app se compila **en la nube con EAS** (de Expo), así que **no necesitas una Mac** para iPhone.

1. Crea una cuenta gratis en **expo.dev**.
2. **Android**: cuenta de Google Play Console (pago único de 25 USD). Las cuentas personales nuevas deben hacer una prueba cerrada con testers (actualmente 12 personas durante 14 días) antes de publicar.
3. **iPhone**: Apple Developer Program (99 USD al año).
4. Vas a necesitar una **política de privacidad** (página web) y llenar el formulario de **seguridad de datos**. La app guarda: nombre del alumno, respuestas y eventos del examen; no usa cámara ni micrófono.
5. Los comandos para compilar y subir son:

```bash
npx eas-cli@latest build -p android
```

```bash
npx eas-cli@latest build -p ios
```

```bash
npx eas-cli@latest submit
```

---

### Respuestas para el formulario "Seguridad de los datos" de Google Play

| Pregunta | Respuesta |
|---|---|
| ¿La app recopila o comparte datos del usuario? | **Sí, recopila.** No comparte con terceros. |
| ¿Los datos se cifran en tránsito? | **Sí** (HTTPS). |
| ¿Los usuarios pueden pedir que se borren sus datos? | **Sí**: botón "Eliminar mi cuenta" y la sección 6 de la política. |
| Información personal → **Nombre** | Recopilado · Funcionalidad de la app · Obligatorio |
| Información personal → **Dirección de correo** | Recopilado (solo maestros) · Administración de cuentas · Obligatorio |
| Actividad en la app → **Interacciones con la app** | Recopilado (eventos del examen) · Funcionalidad de la app · Obligatorio |
| Actividad en la app → **Otro contenido generado por el usuario** | Recopilado (respuestas del examen) · Funcionalidad de la app · Obligatorio |
| Identificadores → **ID de usuario** | Recopilado (identificador anónimo) · Funcionalidad de la app |
| Ubicación, fotos, contactos, audio, finanzas, salud | **No** |

URL de la política de privacidad: `https://joshepadiel.github.io/examen-para-trampas/privacidad.html`
URL para borrar la cuenta: `https://joshepadiel.github.io/examen-para-trampas/privacidad.html#eliminar-cuenta`

---

## Cuando haya cambios en la base de datos

Si una versión nueva trae cambios en `supabase/schema.sql`, vuelve a pegarlo
**completo** en el *SQL Editor* de Supabase y presiona **Run**. Es seguro: no
borra exámenes ni respuestas. Si aparece el aviso de "operaciones destructivas",
confirma con **Run this query**.

---

## Estructura del proyecto

```
supabase/schema.sql      Base de datos, seguridad y calificación (se pega en Supabase)
app/                     La app (Expo + React Native) para Android, iPhone y web
  src/lib/config.ts      ← aquí van tu URL y tu clave de Supabase
  src/app/               Pantallas
    index.tsx            Inicio: "Soy alumno" / "Soy maestro"
    alumno/              Entrar con código, examen vigilado, resultado
    maestro/             Iniciar sesión, mis exámenes, crear examen, panel en vivo, detalle de alumno
  src/lib/use-proctoring.ts   La vigilancia (salir de la app, capturas, pantalla dividida…)
  src/lib/export-excel.ts     Descarga de calificaciones en Excel
  modules/exam-guard/         Vigilancia nativa de Android (ventanas flotantes, fijar app…)
  public/privacidad.html      Política de privacidad (se publica en GitHub Pages)
```

La rama `gh-pages` contiene la versión web ya compilada (la genera Claude; no se edita a mano).

Los archivos viejos (`app.py`, `examen.html`, `monitor.html`…) son la versión
web de 2022 y se dejaron como referencia.

## Funciones para el maestro

- **Editar** un examen mientras ningún alumno haya entrado.
- **Duplicar** un examen (con otro código) para usarlo con otro grupo o corregirlo.
- **Descargar Excel** con tres hojas: *Calificaciones* (incluye calificación de 0 a 10), *Respuestas* de cada alumno y *Eventos* sospechosos.
- **Eliminar mi cuenta** (borra la cuenta y todos sus exámenes).

## Lo que sigue (ideas para las próximas versiones)

- Banco de preguntas para reusarlas entre exámenes.
- Avisos al maestro en el celular cuando alguien hace trampa.
- Modo de evaluación de iPhone (necesita un permiso especial de Apple).
