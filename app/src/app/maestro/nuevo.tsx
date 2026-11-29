import { router } from 'expo-router';

import { ExamEditor } from '@/components/exam-editor';
import { supabase } from '@/lib/supabase';

export default function NewExam() {
  return (
    <ExamEditor
      submitLabel="Guardar y obtener código"
      onSubmit={async (payload) => {
        const { data, error } = await supabase.rpc('create_exam', payload);
        if (error) throw error;
        router.replace(`/maestro/examen/${(data as { id: string }).id}`);
      }}
    />
  );
}
