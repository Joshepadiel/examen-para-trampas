import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Switch, Text, View } from 'react-native';

import {
  Badge,
  Body,
  Button,
  Card,
  colors,
  ErrorBox,
  Loading,
  Muted,
  Row,
  Screen,
  Subtitle,
  suspicionTone,
} from '@/components/ui';
import { confirmAsync } from '@/lib/confirm';
import { exportExamToExcel } from '@/lib/export-excel';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { Attempt, Exam } from '@/lib/types';

export default function TeacherExam() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [exam, setExam] = useState<Exam | null>(null);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [live, setLive] = useState(false);

  const load = useCallback(async () => {
    const [ex, at] = await Promise.all([
      supabase.from('exams').select('*').eq('id', id).single(),
      supabase.from('attempts').select('*').eq('exam_id', id).order('started_at', { ascending: true }),
    ]);
    if (ex.error || at.error) {
      setError(friendlyError(ex.error ?? at.error));
      return;
    }
    setError(null);
    setExam(ex.data as Exam);
    setAttempts(at.data as Attempt[]);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Tiempo real: cuando un alumno entra, entrega o hace algo sospechoso.
  useEffect(() => {
    const channel = supabase
      .channel(`exam-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attempts', filter: `exam_id=eq.${id}` }, () => {
        void load();
      })
      .subscribe((status) => setLive(status === 'SUBSCRIBED'));
    // Respaldo por si el tiempo real no está disponible.
    const poll = setInterval(() => void load(), 15000);
    return () => {
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [id, load]);

  async function toggleOpen(value: boolean) {
    if (!exam) return;
    setExam({ ...exam, is_open: value });
    const { error: e } = await supabase.from('exams').update({ is_open: value }).eq('id', exam.id);
    if (e) {
      setError(friendlyError(e));
      setExam({ ...exam });
    }
  }

  const [busy, setBusy] = useState<string | null>(null);

  async function duplicateExam() {
    if (!exam) return;
    setBusy('duplicar');
    const { data, error: e } = await supabase.rpc('duplicate_exam', { p_exam: exam.id });
    setBusy(null);
    if (e) setError(friendlyError(e));
    else router.push(`/maestro/examen/${(data as { id: string }).id}`);
  }

  async function downloadExcel() {
    if (!exam) return;
    setBusy('excel');
    try {
      await exportExamToExcel(exam);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  }

  async function deleteExam() {
    if (!exam) return;
    const ok = await confirmAsync(
      'Borrar examen',
      `Se borrará "${exam.title}" con todas las respuestas de los alumnos. No se puede deshacer.`,
      'Borrar',
    );
    if (!ok) return;
    const { error: e } = await supabase.from('exams').delete().eq('id', exam.id);
    if (e) setError(friendlyError(e));
    else router.back();
  }

  if (!exam) {
    return error ? (
      <Screen>
        <ErrorBox message={error} />
      </Screen>
    ) : (
      <Loading />
    );
  }

  const inProgress = attempts.filter((a) => a.status === 'in_progress').length;
  const submitted = attempts.length - inProgress;
  const suspicious = attempts.filter((a) => a.suspicion_count > 0).length;
  // Primero los más sospechosos.
  const sorted = [...attempts].sort((a, b) => b.suspicion_count - a.suspicion_count);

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
      }>
      <Stack.Screen options={{ title: exam.title }} />

      <Card style={{ alignItems: 'center' }}>
        <Muted>Código para tus alumnos</Muted>
        <Text selectable style={styles.code}>
          {exam.code}
        </Text>
        <Muted style={{ textAlign: 'center' }}>
          Los alumnos abren la app, tocan “Soy alumno” y escriben este código. Duración: {exam.duration_minutes} min.
        </Muted>
        <Row style={{ marginTop: 6 }}>
          <Body style={{ fontWeight: '600' }}>{exam.is_open ? 'Abierto: pueden entrar' : 'Cerrado: nadie nuevo entra'}</Body>
          <Switch value={exam.is_open} onValueChange={toggleOpen} />
        </Row>
      </Card>

      <Row style={{ gap: 10 }}>
        <Stat label="Haciendo" value={inProgress} />
        <Stat label="Entregaron" value={submitted} />
        <Stat label="Sospechosos" value={suspicious} danger={suspicious > 0} />
      </Row>

      <Row style={{ flexWrap: 'wrap' }}>
        {attempts.length === 0 ? (
          <Button
            title="✏️ Editar"
            variant="secondary"
            small
            style={{ flexGrow: 1 }}
            onPress={() => router.push(`/maestro/editar/${exam.id}`)}
          />
        ) : null}
        <Button
          title="⧉ Duplicar"
          variant="secondary"
          small
          style={{ flexGrow: 1 }}
          loading={busy === 'duplicar'}
          onPress={duplicateExam}
        />
        <Button
          title="📊 Descargar Excel"
          variant="secondary"
          small
          style={{ flexGrow: 1 }}
          loading={busy === 'excel'}
          onPress={downloadExcel}
        />
      </Row>
      {attempts.length > 0 ? (
        <Muted>Como ya entraron alumnos, este examen no se puede editar. Duplícalo para hacer cambios.</Muted>
      ) : null}

      <Row style={{ justifyContent: 'space-between' }}>
        <Subtitle>Alumnos</Subtitle>
        <Badge text={live ? '● En vivo' : 'Actualiza cada 15 s'} tone={live ? 'ok' : 'neutral'} />
      </Row>
      <ErrorBox message={error} />

      {sorted.length === 0 ? (
        <Card>
          <Body>Aún no entra nadie. Comparte el código {exam.code} con tus alumnos.</Body>
        </Card>
      ) : (
        sorted.map((a) => (
          <Pressable
            key={a.id}
            accessibilityRole="button"
            onPress={() => router.push(`/maestro/intento/${a.id}`)}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.name}>{a.student_name}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Badge
                  text={a.status === 'submitted' ? 'Entregó' : 'Haciendo examen'}
                  tone={a.status === 'submitted' ? 'info' : 'neutral'}
                />
                <Badge
                  text={a.suspicion_count === 0 ? 'Sin avisos' : `⚠ ${a.suspicion_count} aviso(s)`}
                  tone={suspicionTone(a.suspicion_count)}
                />
                {a.flags.length > 0 ? <Badge text="Posible copia / rapidez" tone="danger" /> : null}
              </View>
            </View>
            {a.status === 'submitted' && a.max_score !== null ? (
              <Text style={styles.score}>
                {fmt(a.score)}/{fmt(a.max_score)}
              </Text>
            ) : null}
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        ))
      )}

      <Button title="Borrar examen" variant="danger" onPress={deleteExam} style={{ marginTop: 20 }} />
    </Screen>
  );
}

function Stat({ label, value, danger }: { label: string; value: number; danger?: boolean }) {
  return (
    <View style={[styles.stat, danger && { backgroundColor: colors.dangerSoft, borderColor: '#F2C4C4' }]}>
      <Text style={[styles.statValue, danger && { color: colors.danger }]}>{value}</Text>
      <Muted>{label}</Muted>
    </View>
  );
}

function fmt(n: number | null) {
  const v = Number(n ?? 0);
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

const styles = StyleSheet.create({
  code: { fontSize: 44, fontWeight: '900', letterSpacing: 8, color: colors.primary },
  stat: {
    flex: 1,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  statValue: { fontSize: 28, fontWeight: '900', color: colors.text },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 10,
  },
  name: { fontSize: 17, fontWeight: '700', color: colors.text },
  score: { fontSize: 18, fontWeight: '800', color: colors.primary },
  chevron: { fontSize: 26, color: colors.muted },
});
