# Contexto del proyecto (para continuar en un chat nuevo)

Este archivo resume dónde va el proyecto para que cualquier sesión nueva de Claude
(en la nube o en tu laptop) pueda seguir sin perder contexto. Pídele a Claude:
**"Lee CONTEXTO.md y GUIA.md y sigamos con el proyecto"**.

## Qué es

**Examen Anti Trampas**: app para Android, iPhone y web. El maestro crea exámenes y ve en
vivo quién hace trampa; el alumno entra con un código de 6 letras, sin cuenta.
El dueño del proyecto **no programa**: explicar todo paso a paso, en español, y darle
comandos listos para copiar (en Windows usa `npm.cmd` / `npx.cmd` por la política de PowerShell).

## Dónde está cada cosa

- Rama de trabajo: **`app-movil`** (la rama `main` tiene la versión vieja de 2022 en Flask).
- `app/`: app Expo (SDK 58, expo-router, TypeScript). Ver `app/AGENTS.md`.
- `app/modules/exam-guard/`: módulo nativo de Android (Kotlin) para ocultar ventanas flotantes,
  detectar pérdida de foco y pantalla dividida, fijar la app y borrar el portapapeles.
  **Nunca se ha compilado ni probado en un dispositivo real** (en Expo Go no existe).
- `supabase/schema.sql`: toda la base de datos (tablas, RLS, funciones). Es idempotente:
  se vuelve a pegar completo en el SQL Editor de Supabase para actualizar.
- Rama **`gh-pages`**: versión web ya compilada, publicada en
  https://joshepadiel.github.io/examen-para-trampas/ (se regenera con
  `npx expo export -p web`, copiando `index.html` a `404.html` y agregando `.nojekyll`).
- `app/public/privacidad.html`: política de privacidad (publicada en la web).

## Supabase

- Proyecto: `opddyflratikixackkav` (URL y clave publishable en `app/src/lib/config.ts`).
- Necesita **"Allow anonymous sign-ins" activado** (los alumnos entran como usuarios anónimos).
- Los proyectos nuevos de Supabase no dan permisos automáticos: `schema.sql` hace los `grant` explícitos.

## Estado (29/11/2026)

Hecho y probado (con pruebas en Postgres local y en navegador con Playwright):
crear/editar/duplicar exámenes, examen del alumno con vigilancia, panel en vivo,
calificación automática y manual, Excel (.xlsx con 3 hojas), ícono, política de privacidad,
eliminar cuenta, versión web, y endurecimiento de seguridad (límite de códigos incorrectos,
detección de reinicio con el mismo nombre, topes, validaciones, search_path seguro).

Probado por el usuario en Expo Go (Android): crear cuenta, crear examen, panel en vivo y web.
En Expo Go NO funcionan: notificaciones, ventanas flotantes, pantalla dividida (se necesita la
app compilada con EAS; el usuario no quiere instalar el APK en su teléfono por ahora).

## Pendiente

1. Que el usuario vuelva a correr la **última** versión de `supabase/schema.sql`
   (el Security Advisor del 29/11 mostró que la base todavía no tenía la tabla `join_failures`
   ni los `search_path` nuevos).
2. Correo de contacto para la política de privacidad (hoy dice `CORREO_DE_CONTACTO`).
3. Antes de publicar: activar "Confirm email", contraseña mínima de 8, y si el plan lo permite,
   "Leaked password protection".
4. CAPTCHA (Cloudflare Turnstile) para los inicios de sesión: el usuario crea la cuenta y pasa la
   Site Key; la Secret Key va solo en Supabase.
5. Play Integrity / App Attest para que solo la app original pueda contestar exámenes.
6. Compilar con EAS y publicar en Play Store (cuenta de 25 USD, prueba cerrada con testers).
7. Ficha de la tienda (textos y capturas).
