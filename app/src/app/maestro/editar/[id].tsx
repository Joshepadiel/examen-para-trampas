import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { ExamEditor, type ExamInitial } from '@/components/exam-editor';
import { ErrorBox, Loading, Screen } from '@/components/ui';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { Exam, TeacherQuestion } from '@/lib/types';

export default function EditExam() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [initial, setInitial] = useState<ExamInitial | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [ex, qs] = await Promise.all([
        supabase.from('exams').select('*').eq('id', id).single(),
        supabase.from('questions').select('*').eq('exam_id', id).order('position'),
      ]);
      if (!alive) return;
      if (ex.error || qs.error) {
        setError(friendlyError(ex.error ?? qs.error));
        return;
      }
      const exam = ex.data as Exam;
      setInitial({
        title: exam.title,
        durationMinutes: exam.duration_minutes,
        minSeconds: exam.min_seconds,
        shuffle: exam.shuffle_questions,
        questions: qs.data as TeacherQuestion[],
      });
    })();
    return () => {
      alive = false;
    };
  }, [id]);

  if (error) {
    return (
      <Screen>
        <ErrorBox message={error} />
      </Screen>
    );
  }
  if (!initial) return <Loading />;

  return (
    <ExamEditor
      initial={initial}
      submitLabel="Guardar cambios"
      onSubmit={async (payload) => {
        const { error: e } = await supabase.rpc('update_exam', { p_exam: id, ...payload });
        if (e) throw e;
        router.back();
      }}
    />
  );
}
