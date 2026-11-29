import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { eventLabel } from './events';
import { supabase } from './supabase';
import type { Answer, Attempt, Exam, ExamEvent, TeacherQuestion } from './types';
import { buildXlsx, type Cell } from './xlsx';

function fullDate(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function fileNameFor(exam: Exam): string {
  const base = exam.title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 60);
  return `${base || 'examen'}_${exam.code}.xlsx`;
}

/** Descarga todos los datos del examen y arma el archivo de Excel. */
export async function buildExamWorkbook(exam: Exam): Promise<Uint8Array> {
  const at = await supabase.from('attempts').select('*').eq('exam_id', exam.id).order('student_name');
  if (at.error) throw at.error;
  const attempts = at.data as Attempt[];
  const ids = attempts.map((a) => a.id);

  const qs = await supabase.from('questions').select('*').eq('exam_id', exam.id).order('position');
  if (qs.error) throw qs.error;
  const questions = qs.data as TeacherQuestion[];

  let answers: (Answer & { attempt_id: string })[] = [];
  let events: (ExamEvent & { attempt_id: string })[] = [];
  if (ids.length > 0) {
    const [an, ev] = await Promise.all([
      supabase.from('answers').select('*').in('attempt_id', ids),
      supabase.from('events').select('*').in('attempt_id', ids).order('created_at'),
    ]);
    if (an.error) throw an.error;
    if (ev.error) throw ev.error;
    answers = an.data as typeof answers;
    events = ev.data as typeof events;
  }

  const byAttempt = new Map(attempts.map((a) => [a.id, a]));
  const answerOf = (attemptId: string, questionId: string) =>
    answers.find((x) => x.attempt_id === attemptId && x.question_id === questionId);

  // --- Hoja 1: calificaciones ---
  const gradeRows: Cell[][] = attempts.map((a) => {
    const submitted = a.status === 'submitted';
    const max = Number(a.max_score ?? 0);
    const score = Number(a.score ?? 0);
    const pending = questions.some((q) => q.kind === 'open' && answerOf(a.id, q.id)?.is_correct == null);
    const minutes = submitted && a.submitted_at
      ? round1((Date.parse(a.submitted_at) - Date.parse(a.started_at)) / 60000)
      : null;
    return [
      a.student_name,
      submitted ? (pending ? 'Entregó (abiertas por revisar)' : 'Entregó') : 'No entregó',
      submitted ? score : null,
      submitted ? max : null,
      submitted && max > 0 ? round1((score / max) * 10) : null,
      submitted && max > 0 ? round1((score / max) * 100) : null,
      a.suspicion_count,
      a.flags.join(' | '),
      fullDate(a.started_at),
      a.submitted_at ? fullDate(a.submitted_at) : null,
      minutes,
    ];
  });

  // --- Hoja 2: respuestas ---
  const answerRows: Cell[][] = [];
  for (const a of attempts) {
    questions.forEach((q, i) => {
      const ans = answerOf(a.id, q.id);
      const given =
        q.kind === 'multiple'
          ? ans?.choice_index != null
            ? q.options[ans.choice_index] ?? ''
            : ''
          : ans?.text_answer ?? '';
      const correct =
        ans?.is_correct === true ? 'Sí' : ans?.is_correct === false ? 'No' : q.kind === 'open' ? 'Por revisar' : 'No contestó';
      answerRows.push([
        a.student_name,
        i + 1,
        q.prompt,
        q.kind === 'multiple' ? 'Opción múltiple' : 'Abierta',
        given,
        q.kind === 'multiple' && q.correct_index != null ? q.options[q.correct_index] : null,
        correct,
        ans?.is_correct === true ? Number(q.points) : 0,
      ]);
    });
  }

  // --- Hoja 3: eventos sospechosos ---
  const eventRows: Cell[][] = events.map((e) => [
    byAttempt.get(e.attempt_id)?.student_name ?? '',
    fullDate(e.created_at),
    eventLabel(e.kind),
    e.detail,
  ]);

  return buildXlsx([
    {
      name: 'Calificaciones',
      header: [
        'Alumno',
        'Estado',
        'Puntos',
        'Puntos máximos',
        'Calificación (0-10)',
        'Porcentaje',
        'Avisos de trampa',
        'Marcas',
        'Inicio',
        'Entrega',
        'Minutos',
      ],
      rows: gradeRows,
      widths: [28, 28, 9, 15, 18, 12, 16, 50, 16, 16, 10],
    },
    {
      name: 'Respuestas',
      header: ['Alumno', 'N°', 'Pregunta', 'Tipo', 'Respuesta', 'Respuesta correcta', '¿Correcta?', 'Puntos'],
      rows: answerRows,
      widths: [28, 5, 45, 16, 45, 25, 13, 8],
    },
    {
      name: 'Eventos',
      header: ['Alumno', 'Hora', 'Evento', 'Detalle'],
      rows: eventRows,
      widths: [28, 16, 45, 50],
    },
  ]);
}

/** Genera el Excel y lo descarga (web) o abre el menú de compartir (celular). */
export async function exportExamToExcel(exam: Exam): Promise<void> {
  const bytes = await buildExamWorkbook(exam);
  const name = fileNameFor(exam);

  if (Platform.OS === 'web') {
    const blob = new Blob([bytes as BlobPart], { type: XLSX_MIME });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }

  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(bytes);
  await Sharing.shareAsync(file.uri, {
    mimeType: XLSX_MIME,
    UTI: 'org.openxmlformats.spreadsheetml.sheet',
    dialogTitle: 'Guardar o enviar el Excel',
  });
}
