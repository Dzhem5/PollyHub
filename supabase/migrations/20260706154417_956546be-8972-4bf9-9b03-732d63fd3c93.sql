-- ==========================================================
-- MULTI-QUESTION SURVEYS
-- ==========================================================

-- Questions belonging to a poll (survey)
CREATE TABLE public.poll_questions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  poll_id UUID NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.poll_questions TO authenticated;
GRANT ALL ON public.poll_questions TO service_role;

ALTER TABLE public.poll_questions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Poll questions follow poll visibility"
  ON public.poll_questions FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.polls p
    WHERE p.id = poll_questions.poll_id
      AND (p.status = 'approved' OR p.created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));

CREATE POLICY "Poll owners and admins can manage questions"
  ON public.poll_questions FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.polls p
    WHERE p.id = poll_questions.poll_id
      AND (p.created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.polls p
    WHERE p.id = poll_questions.poll_id
      AND (p.created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));

-- ==========================================================
-- LINK OPTIONS + VOTES TO QUESTIONS
-- ==========================================================
ALTER TABLE public.poll_options
  ADD COLUMN question_id UUID REFERENCES public.poll_questions(id) ON DELETE CASCADE;

ALTER TABLE public.votes
  ADD COLUMN question_id UUID REFERENCES public.poll_questions(id) ON DELETE CASCADE;

-- ==========================================================
-- BACKFILL EXISTING POLL(S)
-- Create one question per existing poll and attach its options.
-- ==========================================================
DO $$
DECLARE
  r RECORD;
  q_id UUID;
BEGIN
  FOR r IN SELECT DISTINCT poll_id FROM public.poll_options WHERE question_id IS NULL LOOP
    INSERT INTO public.poll_questions (poll_id, text, position)
    SELECT p.id, p.title, 0 FROM public.polls p WHERE p.id = r.poll_id
    RETURNING id INTO q_id;

    UPDATE public.poll_options SET question_id = q_id
      WHERE poll_id = r.poll_id AND question_id IS NULL;

    UPDATE public.votes SET question_id = q_id
      WHERE poll_id = r.poll_id AND question_id IS NULL;
  END LOOP;
END $$;

-- Make question_id required now that data is backfilled
ALTER TABLE public.poll_options ALTER COLUMN question_id SET NOT NULL;

-- ==========================================================
-- VOTE UNIQUENESS: one vote per user per question
-- ==========================================================
ALTER TABLE public.votes
  ADD CONSTRAINT votes_user_question_unique UNIQUE (user_id, question_id);

-- ==========================================================
-- RESULTS RPC: return per-question results for a whole survey
-- ==========================================================
DROP FUNCTION IF EXISTS public.get_poll_results(uuid);

CREATE OR REPLACE FUNCTION public.get_poll_results(_poll_id uuid)
RETURNS TABLE(question_id uuid, question_text text, question_position int, option_id uuid, option_text text, vote_count bigint)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT q.id, q.text, q.position, o.id, o.text, COUNT(v.id)
  FROM public.poll_questions q
  JOIN public.poll_options o ON o.question_id = q.id
  LEFT JOIN public.votes v ON v.option_id = o.id
  WHERE q.poll_id = _poll_id
    AND EXISTS (
      SELECT 1 FROM public.polls p
      WHERE p.id = _poll_id
        AND (
          p.results_public
          OR p.created_by = auth.uid()
          OR public.has_role(auth.uid(), 'admin')
          OR EXISTS (SELECT 1 FROM public.votes mv WHERE mv.poll_id = _poll_id AND mv.user_id = auth.uid())
        )
    )
  GROUP BY q.id, q.text, q.position, o.id, o.text, o.position
  ORDER BY q.position, o.position;
$$;