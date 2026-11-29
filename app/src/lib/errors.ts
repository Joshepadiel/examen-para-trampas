const MESSAGES: Record<string, string> = {
  NO_AUTORIZADO: 'No tienes permiso para hacer esto.',
  NOMBRE_INVALIDO: 'Escribe tu nombre completo (mínimo 2 letras).',
  CODIGO_NO_EXISTE: 'Ese código no existe. Revisa que esté bien escrito.',
  YA_ENTREGADO: 'Ya entregaste este examen.',
  EXAMEN_CERRADO: 'Este examen está cerrado. Pregúntale a tu maestro.',
  INTENTO_NO_ENCONTRADO: 'No se encontró tu examen. Vuelve a entrar con el código.',
  TIEMPO_AGOTADO: 'Se terminó el tiempo del examen.',
  PREGUNTA_INVALIDA: 'Pregunta no válida.',
  SIN_PREGUNTAS: 'El examen necesita al menos una pregunta.',
  DEMASIADAS_PREGUNTAS: 'Máximo 200 preguntas por examen.',
  DEMASIADOS_INTENTOS: 'Escribiste demasiados códigos incorrectos. Espera 15 minutos y vuelve a intentar.',
  DEMASIADOS_EXAMENES: 'Llegaste al máximo de 500 exámenes. Borra algunos que ya no uses.',
  EXAMEN_CON_ALUMNOS:
    'Ya entraron alumnos a este examen, así que no se puede editar. Usa "Duplicar" para hacer una copia y editar esa.',
};

/** Convierte cualquier error (Supabase, red, etc.) en un mensaje claro en español. */
export function friendlyError(error: unknown): string {
  const raw =
    typeof error === 'string'
      ? error
      : error && typeof error === 'object' && 'message' in error
        ? String((error as { message: unknown }).message)
        : 'Error desconocido';

  for (const code of Object.keys(MESSAGES)) {
    if (raw.includes(code)) return MESSAGES[code];
  }
  const lower = raw.toLowerCase();
  if (lower.includes('invalid login credentials')) return 'Correo o contraseña incorrectos.';
  if (lower.includes('email not confirmed'))
    return 'Primero confirma tu correo: abre el mensaje que te enviamos.';
  if (lower.includes('already registered')) return 'Ese correo ya tiene cuenta. Inicia sesión.';
  if (lower.includes('password should be')) return 'La contraseña debe tener al menos 6 caracteres.';
  if (lower.includes('unable to validate email') || lower.includes('invalid format'))
    return 'Ese correo no es válido.';
  if (lower.includes('anonymous sign-ins are disabled'))
    return 'Falta activar "Anonymous sign-ins" en Supabase (Authentication → Sign In / Providers).';
  if (lower.includes('permission denied'))
    return 'La base de datos no tiene los permisos listos. Vuelve a correr supabase/schema.sql en el SQL Editor de Supabase.';
  if (lower.includes('rate limit')) return 'Demasiados intentos. Espera un momento.';
  if (
    lower.includes('network request failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('fetch failed')
  )
    return 'Sin conexión a internet.';
  return raw;
}
