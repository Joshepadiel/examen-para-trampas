import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import {
  Badge,
  Body,
  Button,
  Card,
  colors,
  ErrorBox,
  InfoBox,
  Loading,
  Muted,
  Row,
  Screen,
  Subtitle,
  suspicionTone,
} from '@/components/ui';
import { confirmAsync, formatDateTime, formatDuration } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { eventLabel, isInformational } from '@/lib/events';
import { supabase } from '@/lib/supabase';
import type { Answer, Attempt, ExamEvent, TeacherQuestion } from '@/lib/types';

export default function AttemptDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [questions, setQuestions] = useState<TeacherQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [events, setEvents] = useState<ExamEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [grading, setGrading] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);

  const load = useCallback(async () => {
    const at = await supabase.from('attempts').select('*').eq('id', id).single();
    if (at.error) {
      setError(friendlyError(at.error));
      return;
    }
    const a = at.data as Attempt;
    const [qs, an, ev] = await Promise.all([
      supabase.from('questions').select('*').eq('exam_id', a.exam_id).order('position'),
      supabase.from('answers').select('*').eq('attempt_id', id),
      supabase.from('events').select('*').eq('attempt_id', id).order('created_at'),
    ]);
    const err = qs.error ?? an.error ?? ev.error;
    if (err) {
      setError(friendlyError(err));
      return;
    }
    setError(null);
    setNow(Date.now());
    setAttempt(a);
    setQuestions(qs.data as TeacherQuestion[]);
    const map: Record<string, Answer> = {};
    for (const x of an.data as Answer[]) map[x.question_id] = x;
    setAnswers(map);
    setEvents(ev.data as ExamEvent[]);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    // Mientras el alumno sigue haciendo el examen, actualizar seguido.
    const poll = setInterval(() => void load(), 10000);
    return () => clearInterval(poll);
  }, [load]);

  async function grade(questionId: string, correct: boolean) {
    setGrading(questionId);
    const { error: e } = await supabase.rpc('grade_open_answer', {
      p_attempt: id,
      p_question: questionId,
      p_correct: correct,
    });
    setGrading(null);
    if (e) setError(friendlyError(e));
    else void load();
  }

  async function removeAttempt() {
    if (!attempt) return;
    const ok = await confirmAsync(
      'Borrar intento',
      `Se borrará el examen de ${attempt.student_name}. Podrá volver a hacerlo desde el principio con el mismo código.`,
      'Borrar',
    );
    if (!ok) return;
    const { error: e } = await supabase.from('attempts').delete().eq('id', attempt.id);
    if (e) setError(friendlyError(e));
    else router.back();
  }

  if (!attempt) {
    return error ? (
      <Screen>
        <ErrorBox message={error} />
      </Screen>
    ) : (
      <Loading />
    );
  }

  const elapsed =
    ((attempt.submitted_at ? Date.parse(attempt.submitted_at) : (now ?? Date.parse(attempt.started_at))) - Date.parse(attempt.started_at)) / 1000;
  const suspiciousEvents = events.filter((e) => !isInformational(e.kind));

  return (
    <Screen>
      <Stack.Screen options={{ title: attempt.student_name }} />

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Subtitle>{attempt.student_name}</Subtitle>
          <Badge
            text={attempt.status === 'submitted' ? 'Entregó' : 'Haciendo examen'}
            tone={attempt.status === 'submitted' ? 'info' : 'neutral'}
          />
        </Row>
        <Muted>
          Empezó {formatDateTime(attempt.started_at)} · {attempt.status === 'submitted' ? 'tardó' : 'lleva'}{' '}
          {formatDuration(elapsed)}
        </Muted>
        {attempt.status === 'submitted' && attempt.max_score !== null ? (
          <Text style={{ fontSize: 30, fontWeight: '900', color: colors.primary }}>
            {fmt(attempt.score)} / {fmt(attempt.max_score)} puntos
          </Text>
        ) : null}
        <Badge
          text={attempt.suspicion_count === 0 ? 'Sin avisos de trampa' : `⚠ ${attempt.suspicion_count} aviso(s) de trampa`}
          tone={suspicionTone(attempt.suspicion_count)}
        />
      </Card>

      {attempt.flags.length > 0 ? (
        <InfoBox tone="warn">
          <View style={{ gap: 4 }}>
            {attempt.flags.map((f, i) => (
              <Body key={i} style={{ color: colors.warn, fontWeight: '600' }}>
                • {f}
              </Body>
            ))}
          </View>
        </InfoBox>
      ) : null}

      <ErrorBox message={error} />

      <Subtitle>Qué pasó durante el examen</Subtitle>
      <Card>
        {events.length === 0 ? (
          <Muted>No se registró nada raro.</Muted>
        ) : (
          events.map((e) => (
            <View key={e.id} style={{ flexDirection: 'row', gap: 10 }}>
              <Muted style={{ width: 76, fontVariant: ['tabular-nums'] }}>{formatDateTime(e.created_at).slice(6)}</Muted>
              <View style={{ flex: 1 }}>
                <Body
                  style={{
                    fontWeight: isInformational(e.kind) ? '400' : '700',
                    color: isInformational(e.kind) ? colors.muted : colors.text,
                  }}>
                  {isInformational(e.kind) ? '' : '⚠ '}
                  {eventLabel(e.kind)}
                </Body>
                {e.detail ? <Muted>{e.detail}</Muted> : null}
              </View>
            </View>
          ))
        )}
        {suspiciousEvents.length > 0 ? (
          <Muted>Total: {suspiciousEvents.length} evento(s) sospechoso(s).</Muted>
        ) : null}
      </Card>

      <Subtitle>Respuestas</Subtitle>
      {questions.map((q, i) => {
        const a = answers[q.id];
        return (
          <Card key={q.id}>
            <Muted>
              Pregunta {i + 1} · {q.points} pt
            </Muted>
            <Body style={{ fontWeight: '600' }}>{q.prompt}</Body>
            {q.kind === 'multiple' ? (
              <View style={{ gap: 4 }}>
                {q.options.map((opt, oi) => {
                  const chosen = a?.choice_index === oi;
                  const correct = q.correct_index === oi;
                  return (
                    <Body
                      key={oi}
                      style={{
                        color: correct ? colors.ok : chosen ? colors.danger : colors.muted,
                        fontWeight: chosen || correct ? '700' : '400',
                      }}>
                      {chosen ? '● ' : '○ '}
                      {opt}
                      {correct ? '  (correcta)' : ''}
                    </Body>
                  );
                })}
                {a?.choice_index === null || a?.choice_index === undefined ? <Muted>No contestó.</Muted> : null}
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                <View style={{ backgroundColor: colors.bg, borderRadius: 10, padding: 12 }}>
                  <Body>{a?.text_answer?.trim() ? a.text_answer : '(sin respuesta)'}</Body>
                </View>
                {attempt.status === 'submitted' ? (
                  <Row>
                    <Button
                      title="✓ Correcta"
                      small
                      variant={a?.is_correct === true ? 'primary' : 'secondary'}
                      loading={grading === q.id}
                      onPress={() => grade(q.id, true)}
                      style={{ flex: 1 }}
                    />
                    <Button
                      title="✗ Incorrecta"
                      small
                      variant={a?.is_correct === false ? 'primary' : 'secondary'}
                      onPress={() => grade(q.id, false)}
                      style={{ flex: 1 }}
                    />
                  </Row>
                ) : (
                  <Muted>Podrás calificarla cuando el alumno entregue.</Muted>
                )}
              </View>
            )}
          </Card>
        );
      })}

      <Button title="Borrar intento (dejar que lo repita)" variant="danger" onPress={removeAttempt} style={{ marginTop: 16 }} />
    </Screen>
  );
}

function fmt(n: number | null) {
  const v = Number(n ?? 0);
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}
