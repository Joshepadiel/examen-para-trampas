import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Body, Button, Card, colors, ErrorBox, MAX_WIDTH, Muted, Screen, Subtitle, Title } from '@/components/ui';
import { formatDuration } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { examSession } from '@/lib/exam-session';
import { isInformational, type ProctorEventKind } from '@/lib/events';
import { seededShuffle } from '@/lib/shuffle';
import { supabase } from '@/lib/supabase';
import type { JoinResult, StudentQuestion, SubmitResult } from '@/lib/types';
import { insertedChunk, looksPasted, useProctoring } from '@/lib/use-proctoring';

type AnswerState = { choice: number | null; text: string };
type SaveStatus = 'saving' | 'saved' | 'pending';


const WARNINGS: Partial<Record<ProctorEventKind, string>> = {
  salio_app: 'Saliste del examen.',
  perdio_foco: 'Abriste algo encima del examen (notificaciones o una ventana flotante).',
  captura_pantalla: 'Tomaste una captura de pantalla.',
  pantalla_dividida: 'Estás usando pantalla dividida o ventana flotante.',
  pegado: 'Pegaste texto en una respuesta.',
  intento_salir: 'No puedes salir mientras haces el examen.',
};

export default function StudentExam() {
  const [data] = useState<JoinResult | null>(() => examSession.get());
  if (!data) return <NoExam />;
  return <ExamRunner data={data} />;
}

function NoExam() {
  return (
    <Screen edgesTop>
      <Title>No hay examen abierto</Title>
      <Body>Vuelve a escribir el código del examen para continuar.</Body>
      <Button title="Ir a escribir el código" onPress={() => router.replace('/alumno')} />
    </Screen>
  );
}

function ExamRunner({ data }: { data: JoinResult }) {
  const attemptId = data.attempt_id;

  // --- Preguntas en orden (mezcladas por alumno si el maestro lo pidió) ---
  const questions = useMemo(() => {
    const qs = data.exam.shuffle ? seededShuffle(data.questions, attemptId) : data.questions;
    return qs.map((q) => ({
      ...q,
      optionOrder: data.exam.shuffle
        ? seededShuffle(q.options.map((_, i) => i), attemptId + q.id)
        : q.options.map((_, i) => i),
    }));
  }, [data, attemptId]);

  // --- Respuestas ---
  const [answers, setAnswers] = useState<Record<string, AnswerState>>(() => {
    const init: Record<string, AnswerState> = {};
    for (const q of data.questions) init[q.id] = { choice: null, text: '' };
    for (const a of data.answers) init[a.question_id] = { choice: a.choice_index, text: a.text_answer ?? '' };
    return init;
  });
  const answersRef = useRef(answers);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const [status, setStatus] = useState<Record<string, SaveStatus>>({});
  const pendingSaves = useRef(new Set<string>());
  const textTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const offline = useRef(false);

  // --- Sospechas y avisos ---
  const [suspicions, setSuspicions] = useState(data.suspicion_count ?? 0);
  const [warning, setWarning] = useState<string | null>(
    data.resumed
      ? 'Cerraste la app y volviste a entrar. Esto quedó registrado y tu maestro lo puede ver.'
      : null,
  );
  const eventQueue = useRef<{ kind: ProctorEventKind; detail?: string }[]>([]);
  const sendingEvents = useRef(false);

  const flushEvents = useCallback(async () => {
    if (sendingEvents.current) return;
    sendingEvents.current = true;
    try {
      while (eventQueue.current.length > 0) {
        const ev = eventQueue.current[0];
        const { data: count, error } = await supabase.rpc('log_event', {
          p_attempt: attemptId,
          p_kind: ev.kind,
          p_detail: ev.detail ?? null,
        });
        if (error) break; // sin internet: se reintenta después
        eventQueue.current.shift();
        if (typeof count === 'number') setSuspicions(count);
      }
    } finally {
      sendingEvents.current = false;
    }
  }, [attemptId]);

  const recordEvent = useCallback(
    (kind: ProctorEventKind, detail?: string) => {
      eventQueue.current.push({ kind, detail });
      if (!isInformational(kind)) {
        setSuspicions((n) => n + 1); // se corrige con el valor del servidor
        const w = WARNINGS[kind];
        if (w) setWarning(`${w} Esto quedó registrado y tu maestro lo puede ver.`);
      }
      void flushEvents();
    },
    [flushEvents],
  );

  // --- Guardado de respuestas ---
  const saveOne = useCallback(
    async (qid: string): Promise<boolean> => {
      const a = answersRef.current[qid];
      setStatus((s) => ({ ...s, [qid]: 'saving' }));
      const { error } = await supabase.rpc('save_answer', {
        p_attempt: attemptId,
        p_question: qid,
        p_choice: a.choice,
        p_text: a.text,
      });
      if (error) {
        pendingSaves.current.add(qid);
        setStatus((s) => ({ ...s, [qid]: 'pending' }));
        if (friendlyError(error) === 'Sin conexión a internet.' && !offline.current) {
          offline.current = true;
          recordEvent('sin_conexion');
        }
        return false;
      }
      offline.current = false;
      pendingSaves.current.delete(qid);
      setStatus((s) => ({ ...s, [qid]: 'saved' }));
      return true;
    },
    [attemptId, recordEvent],
  );

  const flushSaves = useCallback(async (): Promise<boolean> => {
    for (const [qid, t] of textTimers.current) {
      clearTimeout(t);
      pendingSaves.current.add(qid);
    }
    textTimers.current.clear();
    let ok = true;
    for (const qid of Array.from(pendingSaves.current)) {
      if (!(await saveOne(qid))) ok = false;
    }
    return ok;
  }, [saveOne]);

  // Reintentar lo pendiente cada 5 segundos.
  useEffect(() => {
    const id = setInterval(() => {
      if (pendingSaves.current.size > 0) void flushSaves();
      if (eventQueue.current.length > 0) void flushEvents();
    }, 5000);
    return () => clearInterval(id);
  }, [flushSaves, flushEvents]);

  function chooseOption(qid: string, index: number) {
    setAnswers((prev) => ({ ...prev, [qid]: { ...prev[qid], choice: index } }));
    answersRef.current = { ...answersRef.current, [qid]: { ...answersRef.current[qid], choice: index } };
    void saveOne(qid);
  }

  function changeText(qid: string, text: string) {
    const before = answersRef.current[qid]?.text ?? '';
    const chunk = insertedChunk(before, text);
    if (looksPasted(chunk)) {
      const preview = chunk.trim().slice(0, 60);
      recordEvent('pegado', `"${preview}${chunk.trim().length > 60 ? '…' : ''}" (${chunk.trim().length} caracteres de golpe: pegado o dictado por voz)`);
    }
    setAnswers((prev) => ({ ...prev, [qid]: { ...prev[qid], text } }));
    answersRef.current = { ...answersRef.current, [qid]: { ...answersRef.current[qid], text } };
    setStatus((s) => ({ ...s, [qid]: 'pending' }));
    const old = textTimers.current.get(qid);
    if (old) clearTimeout(old);
    textTimers.current.set(
      qid,
      setTimeout(() => {
        textTimers.current.delete(qid);
        void saveOne(qid);
      }, 900),
    );
  }

  // --- Vigilancia ---
  const [finished, setFinished] = useState(false);
  useProctoring({ enabled: !finished, onEvent: recordEvent });

  // Botón "atrás" de Android: no deja salir.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      recordEvent('intento_salir');
      return true;
    });
    return () => sub.remove();
  }, [recordEvent]);

  // Pantalla siempre encendida durante el examen.
  useEffect(() => {
    activateKeepAwakeAsync('examen').catch(() => {});
    return () => {
      deactivateKeepAwake('examen').catch(() => {});
    };
  }, []);

  // --- Tiempo ---
  const [clockOffset] = useState(() => Date.parse(data.server_now) - Date.now());
  const deadline = Date.parse(data.started_at) + data.exam.duration_minutes * 60_000;
  const [now, setNow] = useState(() => Date.now() + clockOffset);
  const submitRef = useRef<(auto: boolean) => Promise<void>>(async () => {});
  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now() + clockOffset;
      setNow(t);
      // Se acabó el tiempo: entregar solo.
      if (t >= deadline) void submitRef.current(true);
    }, 1000);
    return () => clearInterval(id);
  }, [clockOffset, deadline]);
  const remaining = Math.max(0, Math.floor((deadline - now) / 1000));

  // --- Entregar ---
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const finishedRef = useRef(false);

  const submit = useCallback(
    async (auto: boolean) => {
      if (submittingRef.current || finishedRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      setSubmitError(null);
      try {
        const saved = await flushSaves();
        if (!saved && !auto) {
          throw new Error('Sin conexión a internet.');
        }
        await flushEvents();
        const { data: result, error } = await supabase.rpc('submit_attempt', { p_attempt: attemptId });
        if (error) throw error;
        finishedRef.current = true;
        setFinished(true);
        examSession.setResult({ ...(result as SubmitResult), title: data.exam.title });
        examSession.clear();
        router.replace('/alumno/listo');
      } catch (e) {
        const msg = friendlyError(e);
        setSubmitError(
          msg === 'Sin conexión a internet.'
            ? 'No hay internet. Tus respuestas están guardadas en el celular: conéctate y vuelve a presionar "Entregar".'
            : msg,
        );
        submittingRef.current = false;
        setSubmitting(false);
        setConfirming(false);
      }
    },
    [attemptId, data.exam.title, flushEvents, flushSaves, setConfirming],
  );

  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);

  const answeredCount = questions.filter((q) => isAnswered(q, answers[q.id])).length;
  const lowTime = remaining <= 120;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom', 'left', 'right']}>
      {/* Barra superior */}
      <View style={styles.topBar}>
        <View style={styles.topInner}>
          <View style={{ flex: 1 }}>
            <Text style={styles.examTitle} numberOfLines={1}>
              {data.exam.title}
            </Text>
            <Muted>
              {data.student_name} · {answeredCount}/{questions.length} contestadas
            </Muted>
          </View>
          <View style={[styles.pill, lowTime && { backgroundColor: colors.dangerSoft }]}>
            <Text style={[styles.pillText, lowTime && { color: colors.danger }]}>⏱ {formatDuration(remaining)}</Text>
          </View>
          <View style={[styles.pill, suspicions > 0 && { backgroundColor: colors.warnSoft }]}>
            <Text style={[styles.pillText, suspicions > 0 && { color: colors.warn }]}>⚠ {suspicions}</Text>
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          {questions.map((q, i) => (
            <QuestionCard
              key={q.id}
              number={i + 1}
              question={q}
              optionOrder={q.optionOrder}
              answer={answers[q.id]}
              status={status[q.id]}
              onChoose={(idx) => chooseOption(q.id, idx)}
              onText={(t) => changeText(q.id, t)}
            />
          ))}
          <ErrorBox message={submitError} />
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.inner}>
          <Button title="Entregar examen" onPress={() => setConfirming(true)} loading={submitting} />
        </View>
      </View>

      {/* Avisos (se dibujan dentro de la app, sin ventanas del sistema,
          para no disparar falsas alarmas de "perdió el foco"). */}
      {confirming && !submitting ? (
        <Overlay>
          <Subtitle>¿Entregar el examen?</Subtitle>
          <Body>
            {answeredCount < questions.length
              ? `Te faltan ${questions.length - answeredCount} pregunta(s) por contestar.`
              : 'Contestaste todas las preguntas.'}{' '}
            Ya no podrás cambiar tus respuestas.
          </Body>
          <Button title="Sí, entregar" onPress={() => submit(false)} />
          <Button title="Seguir contestando" variant="secondary" onPress={() => setConfirming(false)} />
        </Overlay>
      ) : warning ? (
        <Overlay tone="warn">
          <Text style={{ fontSize: 44, textAlign: 'center' }}>⚠️</Text>
          <Subtitle style={{ textAlign: 'center' }}>Atención</Subtitle>
          <Body style={{ textAlign: 'center' }}>{warning}</Body>
          <Muted style={{ textAlign: 'center' }}>Llevas {suspicions} aviso(s) en este examen.</Muted>
          <Button title="Volver al examen" onPress={() => setWarning(null)} />
        </Overlay>
      ) : null}
    </SafeAreaView>
  );
}

function isAnswered(q: StudentQuestion, a: AnswerState | undefined): boolean {
  if (!a) return false;
  return q.kind === 'multiple' ? a.choice !== null : a.text.trim().length > 0;
}

function QuestionCard({
  number,
  question,
  optionOrder,
  answer,
  status,
  onChoose,
  onText,
}: {
  number: number;
  question: StudentQuestion;
  optionOrder: number[];
  answer: AnswerState;
  status?: SaveStatus;
  onChoose: (index: number) => void;
  onText: (text: string) => void;
}) {
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Muted>
          Pregunta {number} · {question.points} {Number(question.points) === 1 ? 'punto' : 'puntos'}
        </Muted>
        <SaveLabel status={status} />
      </View>
      <Body style={{ fontSize: 18, fontWeight: '600' }}>{question.prompt}</Body>

      {question.kind === 'multiple' ? (
        <View style={{ gap: 8 }}>
          {optionOrder.map((idx) => {
            const selected = answer.choice === idx;
            return (
              <Pressable
                key={idx}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => onChoose(idx)}
                style={[styles.option, selected && styles.optionSelected]}>
                <View style={[styles.radio, selected && styles.radioSelected]}>
                  {selected ? <View style={styles.radioDot} /> : null}
                </View>
                <Text style={[styles.optionText, selected && { color: colors.primary, fontWeight: '700' }]}>
                  {question.options[idx]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <TextInput
          value={answer.text}
          onChangeText={onText}
          multiline
          placeholder="Escribe tu respuesta aquí"
          placeholderTextColor="#98A1B2"
          contextMenuHidden
          autoCorrect={false}
          spellCheck={false}
          maxLength={5000}
          style={styles.textAnswer}
        />
      )}
    </Card>
  );
}

function SaveLabel({ status }: { status?: SaveStatus }) {
  if (!status) return null;
  const map = {
    saving: { t: 'Guardando…', c: colors.muted },
    saved: { t: 'Guardado ✓', c: colors.ok },
    pending: { t: 'Sin guardar', c: colors.warn },
  }[status];
  return <Text style={{ fontSize: 13, fontWeight: '600', color: map.c }}>{map.t}</Text>;
}

function Overlay({ children, tone }: { children: React.ReactNode; tone?: 'warn' }) {
  return (
    <View style={styles.overlay}>
      <View style={[styles.overlayCard, tone === 'warn' && { borderColor: '#F3C98B', borderWidth: 2 }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
  },
  topInner: { width: '100%', maxWidth: MAX_WIDTH, flexDirection: 'row', alignItems: 'center', gap: 8 },
  examTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  pill: { backgroundColor: '#EEF0F4', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  pillText: { fontSize: 15, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  scroll: { paddingHorizontal: 16, paddingVertical: 16, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MAX_WIDTH, gap: 14 },
  footer: {
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    backgroundColor: colors.card,
  },
  optionSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  optionText: { flex: 1, fontSize: 17, color: colors.text },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#9AA3B5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: { borderColor: colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  textAnswer: {
    minHeight: 120,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    fontSize: 17,
    color: colors.text,
    textAlignVertical: 'top',
    backgroundColor: colors.card,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 20, 35, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  overlayCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 22,
    gap: 12,
  },
});
