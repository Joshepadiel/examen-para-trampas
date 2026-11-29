import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import {
  Badge,
  Body,
  Button,
  Card,
  colors,
  ErrorBox,
  Field,
  InfoBox,
  Loading,
  Muted,
  Screen,
  Segmented,
  Subtitle,
} from '@/components/ui';
import { PRIVACY_URL } from '@/lib/config';
import { confirmAsync } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { isTeacherSession, supabase, useSession } from '@/lib/supabase';
import type { Exam } from '@/lib/types';

export default function TeacherHome() {
  const { session, loading } = useSession();
  if (loading) return <Loading />;
  if (!isTeacherSession(session)) return <TeacherAuth />;
  return <ExamList email={session?.user.email ?? ''} />;
}

// ---------------------------------------------------------------------
//  Iniciar sesión / crear cuenta
// ---------------------------------------------------------------------
function TeacherAuth() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function submit() {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const creds = { email: email.trim(), password };
      if (mode === 'login') {
        const { error: e } = await supabase.auth.signInWithPassword(creds);
        if (e) throw e;
      } else {
        const { data, error: e } = await supabase.auth.signUp(creds);
        if (e) throw e;
        if (!data.session) {
          setInfo('Te enviamos un correo. Ábrelo, confirma tu cuenta y luego inicia sesión aquí.');
          setMode('login');
        }
      }
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Segmented
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError(null);
        }}
        options={[
          { value: 'login', label: 'Iniciar sesión' },
          { value: 'signup', label: 'Crear cuenta' },
        ]}
      />
      <Field
        label="Correo"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        placeholder="maestro@escuela.com"
      />
      <Field
        label="Contraseña"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        placeholder="Mínimo 6 caracteres"
        onSubmitEditing={submit}
      />
      {info ? <InfoBox tone="ok">{info}</InfoBox> : null}
      <ErrorBox message={error} />
      <Button
        title={mode === 'login' ? 'Entrar' : 'Crear cuenta'}
        onPress={submit}
        loading={loading}
        disabled={!email.includes('@') || password.length < 6}
      />
      <Muted style={{ textAlign: 'center' }}>Los alumnos no necesitan cuenta: entran solo con el código.</Muted>
      <Muted style={{ textAlign: 'center' }}>
        Al crear tu cuenta aceptas la{' '}
        <Text style={{ color: colors.primary, textDecorationLine: 'underline' }} onPress={() => Linking.openURL(PRIVACY_URL)}>
          política de privacidad
        </Text>
        .
      </Muted>
    </Screen>
  );
}

// ---------------------------------------------------------------------
//  Lista de exámenes
// ---------------------------------------------------------------------
type ExamRow = Exam & { attempts: { count: number }[] };

function ExamList({ email }: { email: string }) {
  const [exams, setExams] = useState<ExamRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function deleteAccount() {
    const ok = await confirmAsync(
      'Eliminar mi cuenta',
      'Se borrarán tu cuenta, todos tus exámenes y las respuestas de tus alumnos. No se puede deshacer.',
      'Eliminar todo',
    );
    if (!ok) return;
    setDeleting(true);
    const { error: e } = await supabase.rpc('delete_my_account');
    setDeleting(false);
    if (e) {
      setError(friendlyError(e));
      return;
    }
    await supabase.auth.signOut();
  }

  const load = useCallback(async () => {
    const { data, error: e } = await supabase
      .from('exams')
      .select('*, attempts(count)')
      .order('created_at', { ascending: false });
    if (e) setError(friendlyError(e));
    else {
      setError(null);
      setExams(data as ExamRow[]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
      footer={<Button title="+ Nuevo examen" onPress={() => router.push('/maestro/nuevo')} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Muted style={{ flex: 1 }} >{email}</Muted>
        <Button title="Cerrar sesión" variant="ghost" small onPress={() => supabase.auth.signOut()} />
      </View>
      <ErrorBox message={error} />

      {exams === null ? (
        <Loading />
      ) : exams.length === 0 ? (
        <Card>
          <Subtitle>Todavía no tienes exámenes</Subtitle>
          <Body>Crea tu primer examen. Al terminar te daremos un código de 6 letras para tus alumnos.</Body>
        </Card>
      ) : (
        exams.map((e) => (
          <Pressable
            key={e.id}
            accessibilityRole="button"
            onPress={() => router.push(`/maestro/examen/${e.id}`)}
            style={({ pressed }) => [styles.examRow, pressed && { opacity: 0.85 }]}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.examTitle}>{e.title}</Text>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <Badge text={`Código ${e.code}`} tone="info" />
                <Badge text={e.is_open ? 'Abierto' : 'Cerrado'} tone={e.is_open ? 'ok' : 'neutral'} />
                <Badge text={`${e.attempts?.[0]?.count ?? 0} alumno(s)`} />
              </View>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        ))
      )}

      <View style={{ marginTop: 32, gap: 8 }}>
        <Button title="Política de privacidad" variant="ghost" small onPress={() => Linking.openURL(PRIVACY_URL)} />
        <Button title="Eliminar mi cuenta" variant="danger" small loading={deleting} onPress={deleteAccount} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  examRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 12,
  },
  examTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  chevron: { fontSize: 28, color: colors.muted },
});
