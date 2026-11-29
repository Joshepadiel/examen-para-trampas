-- =====================================================================
--  Examen Anti Trampas - Base de datos (Supabase / PostgreSQL)
--
--  Cómo usarlo: en tu proyecto de Supabase abre "SQL Editor",
--  pega TODO este archivo y presiona "Run". Se puede volver a correr
--  sin problema (no borra datos).
--
--  Reglas importantes que se cumplen aquí (no en el celular):
--   * El alumno nunca recibe la respuesta correcta.
--   * La calificación la calcula el servidor al entregar.
--   * Cada evento sospechoso queda guardado y el alumno no lo puede borrar.
--   * Cada maestro solo ve sus propios exámenes.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
--  Tablas
-- ---------------------------------------------------------------------

create table if not exists public.exams (
  id                uuid primary key default gen_random_uuid(),
  teacher_id        uuid not null references auth.users (id) on delete cascade,
  title             text not null check (length(btrim(title)) between 1 and 200),
  code              text not null unique,
  duration_minutes  int  not null default 30 check (duration_minutes between 1 and 600),
  min_seconds       int  not null default 60 check (min_seconds >= 0),
  is_open           boolean not null default true,
  shuffle_questions boolean not null default true,
  created_at        timestamptz not null default now()
);

create table if not exists public.questions (
  id            uuid primary key default gen_random_uuid(),
  exam_id       uuid not null references public.exams (id) on delete cascade,
  position      int  not null,
  kind          text not null check (kind in ('multiple', 'open')),
  prompt        text not null check (length(btrim(prompt)) between 1 and 2000),
  options       jsonb not null default '[]'::jsonb,
  correct_index int,
  points        numeric not null default 1 check (points >= 0),
  check (
    (kind = 'open')
    or (kind = 'multiple'
        and jsonb_typeof(options) = 'array'
        and jsonb_array_length(options) between 2 and 8
        and correct_index between 0 and jsonb_array_length(options) - 1)
  )
);
create index if not exists questions_exam_idx on public.questions (exam_id, position);

create table if not exists public.attempts (
  id              uuid primary key default gen_random_uuid(),
  exam_id         uuid not null references public.exams (id) on delete cascade,
  student_id      uuid not null references auth.users (id) on delete cascade,
  student_name    text not null,
  status          text not null default 'in_progress' check (status in ('in_progress', 'submitted')),
  started_at      timestamptz not null default now(),
  submitted_at    timestamptz,
  score           numeric,
  max_score       numeric,
  suspicion_count int  not null default 0,
  flags           text[] not null default '{}',
  unique (exam_id, student_id)
);
create index if not exists attempts_exam_idx on public.attempts (exam_id);

create table if not exists public.answers (
  attempt_id   uuid not null references public.attempts (id) on delete cascade,
  question_id  uuid not null references public.questions (id) on delete cascade,
  choice_index int,
  text_answer  text,
  is_correct   boolean,
  updated_at   timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

create table if not exists public.events (
  id         bigint generated always as identity primary key,
  attempt_id uuid not null references public.attempts (id) on delete cascade,
  kind       text not null,
  detail     text,
  created_at timestamptz not null default now()
);
create index if not exists events_attempt_idx on public.events (attempt_id, created_at);

-- Intentos con código incorrecto (para frenar a quien adivina códigos al azar).
create table if not exists public.join_failures (
  id         bigint generated always as identity primary key,
  user_id    uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists join_failures_user_idx on public.join_failures (user_id, created_at);
alter table public.join_failures enable row level security;
revoke all on public.join_failures from anon, authenticated;

-- ---------------------------------------------------------------------
--  Seguridad por filas (RLS)
--  Las escrituras de los alumnos pasan SOLO por las funciones de abajo.
-- ---------------------------------------------------------------------

alter table public.exams     enable row level security;
alter table public.questions enable row level security;
alter table public.attempts  enable row level security;
alter table public.answers   enable row level security;
alter table public.events    enable row level security;

create or replace function public.is_exam_owner(p_exam uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from exams where id = p_exam and teacher_id = auth.uid());
$$;

create or replace function public.is_attempt_owner_teacher(p_attempt uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from attempts a join exams e on e.id = a.exam_id
    where a.id = p_attempt and e.teacher_id = auth.uid()
  );
$$;

drop policy if exists exams_teacher_select on public.exams;
drop policy if exists exams_teacher_update on public.exams;
drop policy if exists exams_teacher_delete on public.exams;
create policy exams_teacher_select on public.exams for select using (teacher_id = auth.uid());
create policy exams_teacher_update on public.exams for update using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());
create policy exams_teacher_delete on public.exams for delete using (teacher_id = auth.uid());

drop policy if exists questions_teacher_select on public.questions;
create policy questions_teacher_select on public.questions for select using (public.is_exam_owner(exam_id));

drop policy if exists attempts_select on public.attempts;
drop policy if exists attempts_teacher_delete on public.attempts;
create policy attempts_select on public.attempts for select
  using (student_id = auth.uid() or public.is_exam_owner(exam_id));
create policy attempts_teacher_delete on public.attempts for delete
  using (public.is_exam_owner(exam_id));

drop policy if exists answers_teacher_select on public.answers;
create policy answers_teacher_select on public.answers for select
  using (public.is_attempt_owner_teacher(attempt_id));

drop policy if exists events_teacher_select on public.events;
create policy events_teacher_select on public.events for select
  using (public.is_attempt_owner_teacher(attempt_id));

-- Quitar permisos de escritura directa (todo pasa por funciones).
revoke insert, update, delete on public.questions, public.answers, public.events from anon, authenticated;
revoke insert on public.exams, public.attempts from anon, authenticated;
revoke update on public.attempts from anon, authenticated;
revoke all on public.exams, public.questions, public.attempts, public.answers, public.events from anon;

-- El maestro solo puede cambiar estos campos de su examen.
revoke update on public.exams from authenticated;
grant update (title, is_open, duration_minutes, min_seconds, shuffle_questions) on public.exams to authenticated;

-- Los proyectos nuevos de Supabase ya no dan permisos automáticos a las
-- tablas creadas con SQL: se dan aquí. Las políticas RLS de arriba siguen
-- decidiendo QUÉ filas ve cada quien.
grant usage on schema public to anon, authenticated;
grant select on public.exams, public.questions, public.attempts, public.answers, public.events to authenticated;
grant delete on public.exams, public.attempts to authenticated;

-- ---------------------------------------------------------------------
--  Utilidades
-- ---------------------------------------------------------------------

create or replace function public.norm_text(t text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select lower(regexp_replace(btrim(coalesce(t, '')), '\s+', ' ', 'g'));
$$;

create or replace function public.gen_exam_code()
returns text language plpgsql volatile set search_path = public, pg_temp as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- sin 0/O ni 1/I
  c text;
  b bytea;
begin
  loop
    -- gen_random_uuid() usa el generador aleatorio seguro del sistema;
    -- sus primeros 6 bytes son totalmente aleatorios (256 % 32 = 0: sin sesgo).
    b := uuid_send(gen_random_uuid());
    c := '';
    for i in 0..5 loop
      c := c || substr(alphabet, 1 + (get_byte(b, i) % 32), 1);
    end loop;
    exit when not exists (select 1 from exams where code = c);
  end loop;
  return c;
end $$;

create or replace function public.is_teacher()
returns boolean language sql stable set search_path = public, pg_temp as $$
  select auth.uid() is not null
     and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false;
$$;

-- ---------------------------------------------------------------------
--  Funciones del MAESTRO
-- ---------------------------------------------------------------------

-- Valida y guarda la lista de preguntas de un examen (uso interno).
-- p_questions: [{ "kind": "multiple"|"open", "prompt": "...",
--                 "options": ["a","b"], "correct_index": 0, "points": 1 }, ...]
create or replace function public.insert_questions(p_exam uuid, p_questions jsonb)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  q jsonb;
  i int := 0;
begin
  if jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) = 0 then
    raise exception 'SIN_PREGUNTAS';
  end if;
  if jsonb_array_length(p_questions) > 200 then
    raise exception 'DEMASIADAS_PREGUNTAS';
  end if;
  for q in select * from jsonb_array_elements(p_questions) loop
    i := i + 1;
    if jsonb_typeof(q) <> 'object' then
      raise exception 'PREGUNTA_INVALIDA';
    end if;
    -- Opciones: solo textos de hasta 500 caracteres.
    if q ->> 'kind' = 'multiple' and (
         jsonb_typeof(q -> 'options') <> 'array'
         or exists (select 1 from jsonb_array_elements(q -> 'options') o
                    where jsonb_typeof(o) <> 'string' or length(o #>> '{}') > 500)) then
      raise exception 'PREGUNTA_INVALIDA';
    end if;
    if coalesce((q ->> 'points')::numeric, 1) > 1000 then
      raise exception 'PREGUNTA_INVALIDA';
    end if;
    insert into questions (exam_id, position, kind, prompt, options, correct_index, points)
    values (
      p_exam,
      i,
      q ->> 'kind',
      btrim(q ->> 'prompt'),
      case when q ->> 'kind' = 'multiple' then coalesce(q -> 'options', '[]'::jsonb) else '[]'::jsonb end,
      case when q ->> 'kind' = 'multiple' then (q ->> 'correct_index')::int else null end,
      coalesce((q ->> 'points')::numeric, 1)
    );
  end loop;
end $$;

-- Crea un examen con sus preguntas en una sola operación.
create or replace function public.create_exam(
  p_title text,
  p_duration_minutes int,
  p_min_seconds int,
  p_shuffle boolean,
  p_questions jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_exam exams;
begin
  if not is_teacher() then
    raise exception 'NO_AUTORIZADO';
  end if;
  if (select count(*) from exams where teacher_id = auth.uid()) >= 500 then
    raise exception 'DEMASIADOS_EXAMENES';
  end if;

  insert into exams (teacher_id, title, code, duration_minutes, min_seconds, shuffle_questions)
  values (auth.uid(), btrim(p_title), gen_exam_code(), p_duration_minutes, greatest(p_min_seconds, 0), coalesce(p_shuffle, true))
  returning * into v_exam;

  perform insert_questions(v_exam.id, p_questions);

  return jsonb_build_object('id', v_exam.id, 'code', v_exam.code);
end $$;

-- Edita un examen (datos y preguntas). Solo si NINGÚN alumno ha entrado,
-- para no cambiarle las preguntas a quien ya está contestando.
create or replace function public.update_exam(
  p_exam uuid,
  p_title text,
  p_duration_minutes int,
  p_min_seconds int,
  p_shuffle boolean,
  p_questions jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_exam_owner(p_exam) then
    raise exception 'NO_AUTORIZADO';
  end if;
  if exists (select 1 from attempts where exam_id = p_exam) then
    raise exception 'EXAMEN_CON_ALUMNOS';
  end if;

  update exams
     set title = btrim(p_title),
         duration_minutes = p_duration_minutes,
         min_seconds = greatest(p_min_seconds, 0),
         shuffle_questions = coalesce(p_shuffle, true)
   where id = p_exam;

  delete from questions where exam_id = p_exam;
  perform insert_questions(p_exam, p_questions);

  return jsonb_build_object('id', p_exam);
end $$;

-- Copia un examen (con otro código) para usarlo con otro grupo.
create or replace function public.duplicate_exam(p_exam uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_src exams;
  v_new exams;
begin
  if not is_exam_owner(p_exam) then
    raise exception 'NO_AUTORIZADO';
  end if;
  if (select count(*) from exams where teacher_id = auth.uid()) >= 500 then
    raise exception 'DEMASIADOS_EXAMENES';
  end if;
  select * into v_src from exams where id = p_exam;

  insert into exams (teacher_id, title, code, duration_minutes, min_seconds, shuffle_questions)
  values (v_src.teacher_id, left(v_src.title || ' (copia)', 200), gen_exam_code(),
          v_src.duration_minutes, v_src.min_seconds, v_src.shuffle_questions)
  returning * into v_new;

  insert into questions (exam_id, position, kind, prompt, options, correct_index, points)
  select v_new.id, position, kind, prompt, options, correct_index, points
    from questions where exam_id = p_exam;

  return jsonb_build_object('id', v_new.id, 'code', v_new.code);
end $$;

-- El maestro borra su cuenta y TODOS sus exámenes (lo exigen Google y Apple).
create or replace function public.delete_my_account()
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_teacher() then
    raise exception 'NO_AUTORIZADO';
  end if;
  delete from exams where teacher_id = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;

-- Calificar a mano una respuesta abierta (correcta / incorrecta).
create or replace function public.grade_open_answer(p_attempt uuid, p_question uuid, p_correct boolean)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_attempt_owner_teacher(p_attempt) then
    raise exception 'NO_AUTORIZADO';
  end if;
  insert into answers (attempt_id, question_id, is_correct)
  select p_attempt, p_question, p_correct
  where exists (select 1 from questions q join attempts a on a.exam_id = q.exam_id
                where q.id = p_question and a.id = p_attempt and q.kind = 'open')
  on conflict (attempt_id, question_id) do update set is_correct = excluded.is_correct;
  perform recompute_score(p_attempt);
end $$;

create or replace function public.recompute_score(p_attempt uuid)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update attempts t set
    score = s.score,
    max_score = s.max_score
  from (
    select coalesce(sum(q.points) filter (where an.is_correct), 0) as score,
           coalesce(sum(q.points), 0) as max_score
    from attempts a
    join questions q on q.exam_id = a.exam_id
    left join answers an on an.attempt_id = a.id and an.question_id = q.id
    where a.id = p_attempt
  ) s
  where t.id = p_attempt and t.status = 'submitted';
end $$;

-- ---------------------------------------------------------------------
--  Funciones del ALUMNO
-- ---------------------------------------------------------------------

-- Entra (o vuelve a entrar) a un examen con su código.
-- Devuelve las preguntas SIN la respuesta correcta.
create or replace function public.join_exam(p_code text, p_name text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_exam exams;
  v_attempt attempts;
  v_resumed boolean := false;
  v_flag text;
begin
  if v_uid is null then
    raise exception 'NO_AUTORIZADO';
  end if;
  if length(v_name) < 2 or length(v_name) > 80 then
    raise exception 'NOMBRE_INVALIDO';
  end if;

  -- Máximo 10 códigos incorrectos cada 15 minutos por usuario.
  if (select count(*) from join_failures
       where user_id = v_uid and created_at > now() - interval '15 minutes') >= 10 then
    raise exception 'DEMASIADOS_INTENTOS';
  end if;

  select * into v_exam from exams where code = upper(btrim(coalesce(p_code, '')));
  if not found then
    -- No se lanza error para que el registro del fallo SÍ se guarde.
    insert into join_failures (user_id) values (v_uid);
    delete from join_failures where created_at < now() - interval '1 day';
    return jsonb_build_object('error', 'CODIGO_NO_EXISTE');
  end if;

  select * into v_attempt from attempts where exam_id = v_exam.id and student_id = v_uid;
  if found then
    if v_attempt.status = 'submitted' then
      raise exception 'YA_ENTREGADO';
    end if;
    v_resumed := true;
    -- Volver a entrar significa que cerró la app: queda registrado.
    insert into events (attempt_id, kind, detail) values (v_attempt.id, 'reingreso', null);
    update attempts set suspicion_count = suspicion_count + 1 where id = v_attempt.id
    returning * into v_attempt;
  else
    if not v_exam.is_open then
      raise exception 'EXAMEN_CERRADO';
    end if;
    insert into attempts (exam_id, student_id, student_name)
    values (v_exam.id, v_uid, v_name)
    returning * into v_attempt;

    -- ¿Ya había entrado alguien con el mismo nombre? Puede ser un alumno que
    -- borró la app (o cambió de celular) para empezar de nuevo con más tiempo.
    if exists (select 1 from attempts
                where exam_id = v_exam.id and id <> v_attempt.id
                  and norm_text(student_name) = norm_text(v_name)) then
      v_flag := 'Entró más de una vez con el mismo nombre (posible reinicio del examen)';
      update attempts
         set flags = array_append(flags, v_flag),
             suspicion_count = suspicion_count + 1
       where exam_id = v_exam.id
         and norm_text(student_name) = norm_text(v_name)
         and not (v_flag = any (flags));
      select * into v_attempt from attempts where id = v_attempt.id;
    end if;
  end if;

  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'student_name', v_attempt.student_name,
    'started_at', v_attempt.started_at,
    'server_now', now(),
    'resumed', v_resumed,
    'suspicion_count', v_attempt.suspicion_count,
    'exam', jsonb_build_object(
      'title', v_exam.title,
      'duration_minutes', v_exam.duration_minutes,
      'min_seconds', v_exam.min_seconds,
      'shuffle', v_exam.shuffle_questions
    ),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', q.id, 'kind', q.kind, 'prompt', q.prompt,
               'options', q.options, 'points', q.points)
             order by q.position)
      from questions q where q.exam_id = v_exam.id), '[]'::jsonb),
    'answers', coalesce((
      select jsonb_agg(jsonb_build_object(
               'question_id', a.question_id,
               'choice_index', a.choice_index,
               'text_answer', a.text_answer))
      from answers a where a.attempt_id = v_attempt.id), '[]'::jsonb)
  );
end $$;

-- Guarda (o actualiza) una respuesta mientras el alumno contesta.
create or replace function public.save_answer(p_attempt uuid, p_question uuid, p_choice int, p_text text)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_attempt attempts;
  v_exam exams;
begin
  select * into v_attempt from attempts where id = p_attempt and student_id = auth.uid();
  if not found then
    raise exception 'INTENTO_NO_ENCONTRADO';
  end if;
  if v_attempt.status <> 'in_progress' then
    raise exception 'YA_ENTREGADO';
  end if;
  select * into v_exam from exams where id = v_attempt.exam_id;
  -- 2 minutos de tolerancia por mala conexión.
  if now() > v_attempt.started_at + make_interval(mins => v_exam.duration_minutes) + interval '2 minutes' then
    raise exception 'TIEMPO_AGOTADO';
  end if;
  if not exists (
    select 1 from questions
     where id = p_question and exam_id = v_attempt.exam_id
       and (p_choice is null
            or (kind = 'multiple' and p_choice between 0 and jsonb_array_length(options) - 1))) then
    raise exception 'PREGUNTA_INVALIDA';
  end if;

  insert into answers (attempt_id, question_id, choice_index, text_answer, updated_at)
  values (p_attempt, p_question, p_choice, left(p_text, 5000), now())
  on conflict (attempt_id, question_id)
  do update set choice_index = excluded.choice_index,
                text_answer  = excluded.text_answer,
                updated_at   = now();
end $$;

-- Registra un evento de vigilancia. Devuelve el total de sospechas.
create or replace function public.log_event(p_attempt uuid, p_kind text, p_detail text default null)
returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_count int;
begin
  if p_kind not in ('salio_app', 'regreso', 'perdio_foco', 'captura_pantalla',
                    'grabacion_pantalla', 'pantalla_dividida', 'pegado', 'intento_salir',
                    'sin_conexion') then
    raise exception 'EVENTO_INVALIDO';
  end if;

  update attempts
     set suspicion_count = suspicion_count + case when p_kind = 'regreso' then 0 else 1 end
   where id = p_attempt and student_id = auth.uid() and status = 'in_progress'
  returning suspicion_count into v_count;

  if v_count is null then
    return null; -- ya entregó o no es suyo: se ignora
  end if;

  -- Máximo 300 eventos guardados por alumno (evita llenar la base de datos);
  -- el contador de sospechas sigue subiendo igual.
  if (select count(*) from events where attempt_id = p_attempt) < 300 then
    insert into events (attempt_id, kind, detail) values (p_attempt, p_kind, left(p_detail, 500));
  end if;
  return v_count;
end $$;

-- Entrega el examen y lo califica en el servidor.
create or replace function public.submit_attempt(p_attempt uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_attempt attempts;
  v_exam exams;
  v_elapsed int;
  v_flags text[] := '{}';
  v_flag text;
  r record;
begin
  select * into v_attempt from attempts
   where id = p_attempt and student_id = auth.uid()
   for update;
  if not found then
    raise exception 'INTENTO_NO_ENCONTRADO';
  end if;

  if v_attempt.status = 'in_progress' then
    select * into v_exam from exams where id = v_attempt.exam_id;
    v_elapsed := extract(epoch from now() - v_attempt.started_at)::int;

    if v_elapsed < v_exam.min_seconds then
      v_flags := v_flags || format('Entregó muy rápido (%s s)', v_elapsed);
    end if;
    if v_elapsed > v_exam.duration_minutes * 60 + 120 then
      v_flags := v_flags || 'Entregó fuera de tiempo';
    end if;

    -- Calificar opción múltiple.
    update answers a
       set is_correct = (a.choice_index is not null and a.choice_index = q.correct_index)
      from questions q
     where q.id = a.question_id and a.attempt_id = p_attempt and q.kind = 'multiple';

    -- Respuestas abiertas idénticas a las de otro alumno (posible copia).
    for r in
      select distinct o.id, o.student_name
        from answers a
        join questions q on q.id = a.question_id and q.kind = 'open'
        join answers oa on oa.question_id = a.question_id and oa.attempt_id <> a.attempt_id
        join attempts o on o.id = oa.attempt_id
       where a.attempt_id = p_attempt
         and length(norm_text(a.text_answer)) >= 15
         and norm_text(a.text_answer) = norm_text(oa.text_answer)
    loop
      -- Si el otro alumno entregó antes, esta marca ya puede existir: no duplicar.
      v_flag := 'Respuesta idéntica a la de ' || r.student_name;
      if not (v_flag = any (v_attempt.flags || v_flags)) then
        v_flags := v_flags || v_flag;
      end if;
      v_flag := 'Respuesta idéntica a la de ' || v_attempt.student_name;
      update attempts
         set flags = array_append(flags, v_flag),
             suspicion_count = suspicion_count + 1
       where id = r.id and not (v_flag = any (flags));
    end loop;

    update attempts
       set status = 'submitted',
           submitted_at = now(),
           flags = flags || v_flags,
           suspicion_count = suspicion_count + coalesce(array_length(v_flags, 1), 0)
     where id = p_attempt;

    perform recompute_score(p_attempt);
  end if;

  select * into v_attempt from attempts where id = p_attempt;
  return jsonb_build_object(
    'score', v_attempt.score,
    'max_score', v_attempt.max_score,
    'pending_open', exists (
      select 1 from questions q
      left join answers a on a.question_id = q.id and a.attempt_id = p_attempt
      where q.exam_id = v_attempt.exam_id and q.kind = 'open' and a.is_correct is null)
  );
end $$;

-- ---------------------------------------------------------------------
--  Permisos de las funciones
-- ---------------------------------------------------------------------

revoke execute on function public.create_exam(text, int, int, boolean, jsonb) from public, anon;
revoke execute on function public.grade_open_answer(uuid, uuid, boolean)       from public, anon;
revoke execute on function public.recompute_score(uuid)                        from public, anon, authenticated;
revoke execute on function public.join_exam(text, text)                        from public, anon;
revoke execute on function public.save_answer(uuid, uuid, int, text)           from public, anon;
revoke execute on function public.log_event(uuid, text, text)                  from public, anon;
revoke execute on function public.submit_attempt(uuid)                         from public, anon;
revoke execute on function public.gen_exam_code()                              from public, anon, authenticated;
revoke execute on function public.insert_questions(uuid, jsonb)                from public, anon, authenticated;
revoke execute on function public.update_exam(uuid, text, int, int, boolean, jsonb) from public, anon;
revoke execute on function public.duplicate_exam(uuid)                         from public, anon;
revoke execute on function public.delete_my_account()                          from public, anon;
revoke execute on function public.is_exam_owner(uuid)                          from public, anon;
revoke execute on function public.is_attempt_owner_teacher(uuid)               from public, anon;
revoke execute on function public.is_teacher()                                 from public, anon;
revoke execute on function public.norm_text(text)                              from public, anon;
grant execute on function public.is_exam_owner(uuid)                           to authenticated;
grant execute on function public.is_attempt_owner_teacher(uuid)                to authenticated;
grant execute on function public.is_teacher()                                  to authenticated;
grant execute on function public.norm_text(text)                               to authenticated;

grant execute on function public.create_exam(text, int, int, boolean, jsonb) to authenticated;
grant execute on function public.grade_open_answer(uuid, uuid, boolean)       to authenticated;
grant execute on function public.join_exam(text, text)                        to authenticated;
grant execute on function public.save_answer(uuid, uuid, int, text)           to authenticated;
grant execute on function public.log_event(uuid, text, text)                  to authenticated;
grant execute on function public.submit_attempt(uuid)                         to authenticated;
grant execute on function public.update_exam(uuid, text, int, int, boolean, jsonb) to authenticated;
grant execute on function public.duplicate_exam(uuid)                         to authenticated;
grant execute on function public.delete_my_account()                           to authenticated;

-- ---------------------------------------------------------------------
--  Tiempo real: el panel del maestro se actualiza solo.
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.attempts;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.events;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
