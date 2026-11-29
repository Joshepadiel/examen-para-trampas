import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import {
  Body,
  Button,
  Card,
  colors,
  ErrorBox,
  Field,
  Muted,
  Row,
  Screen,
  Segmented,
  Subtitle,
} from '@/components/ui';
import { friendlyError } from '@/lib/errors';
import type { QuestionKind, TeacherQuestion } from '@/lib/types';

type DraftQuestion = {
  key: string;
  kind: QuestionKind;
  prompt: string;
  options: string[];
  correct: number | null;
  points: string;
};

/** Datos que se mandan al servidor (create_exam / update_exam). */
export type ExamPayload = {
  p_title: string;
  p_duration_minutes: number;
  p_min_seconds: number;
  p_shuffle: boolean;
  p_questions: unknown[];
};

export type ExamInitial = {
  title: string;
  durationMinutes: number;
  minSeconds: number;
  shuffle: boolean;
  questions: TeacherQuestion[];
};

let keyCounter = 0;
const newQuestion = (kind: QuestionKind = 'multiple'): DraftQuestion => ({
  key: `q${++keyCounter}`,
  kind,
  prompt: '',
  options: kind === 'multiple' ? ['', '', ''] : [],
  correct: null,
  points: '1',
});

function fromTeacherQuestion(q: TeacherQuestion): DraftQuestion {
  return {
    key: `q${++keyCounter}`,
    kind: q.kind,
    prompt: q.prompt,
    options: q.kind === 'multiple' ? [...q.options] : [],
    correct: q.kind === 'multiple' ? q.correct_index : null,
    points: String(q.points),
  };
}

type EditorProps = {
  initial?: ExamInitial;
  submitLabel: string;
  onSubmit: (payload: ExamPayload) => Promise<void>;
};

export function ExamEditor({ initial, submitLabel, onSubmit }: EditorProps) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [duration, setDuration] = useState(String(initial?.durationMinutes ?? 30));
  const [minMinutes, setMinMinutes] = useState(initial ? String(Math.round((initial.minSeconds / 60) * 10) / 10) : '2');
  const [shuffle, setShuffle] = useState(initial?.shuffle ?? true);
  const [questions, setQuestions] = useState<DraftQuestion[]>(() =>
    initial && initial.questions.length > 0 ? initial.questions.map(fromTeacherQuestion) : [newQuestion()],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update(key: string, patch: Partial<DraftQuestion>) {
    setQuestions((qs) => qs.map((q) => (q.key === key ? { ...q, ...patch } : q)));
  }

  function validate(): string | null {
    if (!title.trim()) return 'Escribe el nombre del examen.';
    const d = parseInt(duration, 10);
    if (!d || d < 1 || d > 600) return 'La duración debe ser de 1 a 600 minutos.';
    const m = parseFloat(minMinutes || '0');
    if (Number.isNaN(m) || m < 0 || m >= d) return 'El tiempo mínimo debe ser menor que la duración.';
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const n = i + 1;
      if (!q.prompt.trim()) return `Escribe el texto de la pregunta ${n}.`;
      const pts = parseFloat(q.points);
      if (Number.isNaN(pts) || pts < 0) return `Los puntos de la pregunta ${n} no son válidos.`;
      if (q.kind === 'multiple') {
        const filled = q.options.filter((o) => o.trim());
        if (filled.length < 2) return `La pregunta ${n} necesita al menos 2 opciones.`;
        if (q.correct === null || !q.options[q.correct]?.trim())
          return `Marca cuál es la respuesta correcta de la pregunta ${n}.`;
      }
    }
    return null;
  }

  async function save() {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const payload = questions.map((q) => {
        if (q.kind === 'open') {
          return { kind: 'open', prompt: q.prompt.trim(), points: parseFloat(q.points) };
        }
        // Quitar opciones vacías y recalcular el índice de la correcta.
        const kept: string[] = [];
        let correctIndex = 0;
        q.options.forEach((o, i) => {
          if (!o.trim()) return;
          if (i === q.correct) correctIndex = kept.length;
          kept.push(o.trim());
        });
        return {
          kind: 'multiple',
          prompt: q.prompt.trim(),
          options: kept,
          correct_index: correctIndex,
          points: parseFloat(q.points),
        };
      });
      await onSubmit({
        p_title: title.trim(),
        p_duration_minutes: parseInt(duration, 10),
        p_min_seconds: Math.round(parseFloat(minMinutes || '0') * 60),
        p_shuffle: shuffle,
        p_questions: payload,
      });
    } catch (e) {
      setError(friendlyError(e));
      setSaving(false);
    }
  }

  return (
    <Screen footer={<Button title={submitLabel} onPress={save} loading={saving} />}>
      <Card>
        <Field label="Nombre del examen" value={title} onChangeText={setTitle} placeholder="Ej. Matemáticas – Parcial 1" />
        <Row style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Field
              label="Duración (min)"
              value={duration}
              onChangeText={(t) => setDuration(t.replace(/\D/g, ''))}
              keyboardType="number-pad"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Tiempo mínimo (min)"
              value={minMinutes}
              onChangeText={(t) => setMinMinutes(t.replace(/[^\d.]/g, ''))}
              keyboardType="decimal-pad"
            />
          </View>
        </Row>
        <Muted>Si un alumno entrega antes del tiempo mínimo, se marca como sospechoso.</Muted>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Body style={{ fontWeight: '600' }}>Mezclar preguntas y opciones</Body>
            <Muted>Cada alumno las ve en distinto orden.</Muted>
          </View>
          <Switch value={shuffle} onValueChange={setShuffle} />
        </Row>
      </Card>

      {questions.map((q, i) => (
        <Card key={q.key}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Subtitle>Pregunta {i + 1}</Subtitle>
            {questions.length > 1 ? (
              <Button
                title="Quitar"
                variant="ghost"
                small
                onPress={() => setQuestions((qs) => qs.filter((x) => x.key !== q.key))}
              />
            ) : null}
          </Row>
          <Segmented
            value={q.kind}
            onChange={(kind) =>
              update(q.key, {
                kind,
                options: kind === 'multiple' && q.options.length < 2 ? ['', '', ''] : q.options,
              })
            }
            options={[
              { value: 'multiple', label: 'Opción múltiple' },
              { value: 'open', label: 'Respuesta abierta' },
            ]}
          />
          <Field
            label="Pregunta"
            value={q.prompt}
            onChangeText={(prompt) => update(q.key, { prompt })}
            multiline
            placeholder="Escribe la pregunta"
            style={{ minHeight: 70 }}
          />

          {q.kind === 'multiple' ? (
            <View style={{ gap: 8 }}>
              <Muted>Escribe las opciones y toca el círculo de la correcta.</Muted>
              {q.options.map((opt, oi) => {
                const isCorrect = q.correct === oi;
                return (
                  <Row key={oi}>
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityState={{ selected: isCorrect }}
                      accessibilityLabel={`Marcar opción ${oi + 1} como correcta`}
                      onPress={() => update(q.key, { correct: oi })}
                      style={[styles.radio, isCorrect && styles.radioOn]}>
                      {isCorrect ? <Text style={styles.check}>✓</Text> : null}
                    </Pressable>
                    <TextInput
                      value={opt}
                      onChangeText={(t) => {
                        const options = q.options.slice();
                        options[oi] = t;
                        update(q.key, { options });
                      }}
                      placeholder={`Opción ${oi + 1}`}
                      placeholderTextColor="#98A1B2"
                      style={[styles.optionInput, isCorrect && { borderColor: colors.ok }]}
                    />
                    {q.options.length > 2 ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Quitar opción ${oi + 1}`}
                        onPress={() => {
                          const options = q.options.filter((_, k) => k !== oi);
                          let correct = q.correct;
                          if (correct === oi) correct = null;
                          else if (correct !== null && correct > oi) correct -= 1;
                          update(q.key, { options, correct });
                        }}
                        hitSlop={8}>
                        <Text style={styles.remove}>✕</Text>
                      </Pressable>
                    ) : null}
                  </Row>
                );
              })}
              {q.options.length < 8 ? (
                <Button
                  title="+ Agregar opción"
                  variant="ghost"
                  small
                  onPress={() => update(q.key, { options: [...q.options, ''] })}
                  style={{ alignSelf: 'flex-start' }}
                />
              ) : null}
            </View>
          ) : (
            <Muted>El alumno escribe su respuesta. Tú la calificas después en el panel.</Muted>
          )}

          <View style={{ width: 120 }}>
            <Field
              label="Puntos"
              value={q.points}
              onChangeText={(t) => update(q.key, { points: t.replace(/[^\d.]/g, '') })}
              keyboardType="decimal-pad"
            />
          </View>
        </Card>
      ))}

      <Row>
        <Button
          title="+ Opción múltiple"
          variant="secondary"
          style={{ flex: 1 }}
          onPress={() => setQuestions((qs) => [...qs, newQuestion('multiple')])}
        />
        <Button
          title="+ Abierta"
          variant="secondary"
          style={{ flex: 1 }}
          onPress={() => setQuestions((qs) => [...qs, newQuestion('open')])}
        />
      </Row>

      <ErrorBox message={error} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  radio: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: '#9AA3B5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.ok, backgroundColor: colors.ok },
  check: { color: '#fff', fontWeight: '900', fontSize: 16 },
  optionInput: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.card,
  },
  remove: { fontSize: 18, color: colors.muted, paddingHorizontal: 6 },
});
