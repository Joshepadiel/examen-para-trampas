export type QuestionKind = 'multiple' | 'open';

/** Pregunta tal como la ve el ALUMNO (sin respuesta correcta). */
export type StudentQuestion = {
  id: string;
  kind: QuestionKind;
  prompt: string;
  options: string[];
  points: number;
};

export type JoinResult = {
  attempt_id: string;
  student_name: string;
  started_at: string;
  server_now: string;
  resumed: boolean;
  suspicion_count: number;
  exam: {
    title: string;
    duration_minutes: number;
    min_seconds: number;
    shuffle: boolean;
  };
  questions: StudentQuestion[];
  answers: { question_id: string; choice_index: number | null; text_answer: string | null }[];
};

export type SubmitResult = {
  score: number | null;
  max_score: number | null;
  pending_open: boolean;
};

export type Exam = {
  id: string;
  title: string;
  code: string;
  duration_minutes: number;
  min_seconds: number;
  is_open: boolean;
  shuffle_questions: boolean;
  created_at: string;
};

export type Attempt = {
  id: string;
  exam_id: string;
  student_name: string;
  status: 'in_progress' | 'submitted';
  started_at: string;
  submitted_at: string | null;
  score: number | null;
  max_score: number | null;
  suspicion_count: number;
  flags: string[];
};

/** Pregunta tal como la ve el MAESTRO. */
export type TeacherQuestion = {
  id: string;
  position: number;
  kind: QuestionKind;
  prompt: string;
  options: string[];
  correct_index: number | null;
  points: number;
};

export type Answer = {
  question_id: string;
  choice_index: number | null;
  text_answer: string | null;
  is_correct: boolean | null;
};

export type ExamEvent = {
  id: number;
  kind: string;
  detail: string | null;
  created_at: string;
};
