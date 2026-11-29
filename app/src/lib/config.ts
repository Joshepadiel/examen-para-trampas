// =====================================================================
//  CONFIGURACIÓN — lo único que tienes que cambiar.
//
//  En tu proyecto de Supabase ve a: Project Settings → API
//  y copia aquí:
//    * "Project URL"           → SUPABASE_URL
//    * "anon public" (o "Publishable key") → SUPABASE_ANON_KEY
//
//  Estas dos claves son públicas por diseño: se pueden poner en la app.
//  (NUNCA pongas aquí la clave "service_role" / "secret").
// =====================================================================

export const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://opddyflratikixackkav.supabase.co';

export const SUPABASE_ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_vWwUW3Qlws_z5jDOGC1PXw_di0NLmk8';

export const isConfigured =
  /^https?:\/\//.test(SUPABASE_URL) && !SUPABASE_ANON_KEY.startsWith('PEGA_AQUI');

export const APP_NAME = 'Examen Anti Trampas';
