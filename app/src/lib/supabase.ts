import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { isConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from './config';

export const supabase = createClient(
  isConfigured ? SUPABASE_URL : 'https://sin-configurar.supabase.co',
  isConfigured ? SUPABASE_ANON_KEY : 'sin-configurar',
  {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);

// En el celular, renovar la sesión solo mientras la app está abierta.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Sesión actual (o null) y si todavía se está cargando. */
export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setLoading(false);
    });
    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return { session, loading };
}

/** Un maestro es un usuario con correo (no anónimo). */
export function isTeacherSession(session: Session | null): boolean {
  return !!session && !session.user.is_anonymous;
}

/** Asegura que el alumno tenga una sesión (anónima) para poder entrar a un examen. */
export async function ensureStudentSession(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (data.session) return;
  const { error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
}
