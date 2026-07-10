-- ==========================================================
-- ENUMS
-- ==========================================================
CREATE TYPE public.app_role AS ENUM ('admin', 'user');
CREATE TYPE public.poll_status AS ENUM ('approved', 'pending', 'rejected');
CREATE TYPE public.poll_source AS ENUM ('admin', 'user');

-- ==========================================================
-- UPDATED_AT HELPER
-- ==========================================================
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- ==========================================================
-- PROFILES
-- ==========================================================
CREATE TABLE public.profiles (
  id UUID NOT NULL PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT 'New User',
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Profiles are viewable by authenticated users"
  ON public.profiles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can insert their own profile"
  ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==========================================================
-- USER ROLES
-- ==========================================================
CREATE TABLE public.user_roles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE POLICY "Users can view their own roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- ==========================================================
-- NEW USER TRIGGER (profile + default role)
-- ==========================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data ->> 'display_name', split_part(NEW.email, '@', 1)));

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ==========================================================
-- POLLS
-- ==========================================================
CREATE TABLE public.polls (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_anonymous BOOLEAN NOT NULL DEFAULT true,
  results_public BOOLEAN NOT NULL DEFAULT false,
  source poll_source NOT NULL DEFAULT 'user',
  status poll_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.polls TO authenticated;
GRANT ALL ON public.polls TO service_role;

ALTER TABLE public.polls ENABLE ROW LEVEL SECURITY;

-- Enforce rules: non-admins can only create anonymous, pending, user-sourced polls;
-- editing a non-admin poll sends it back to pending for re-approval.
CREATE OR REPLACE FUNCTION public.enforce_poll_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
    IF public.has_role(auth.uid(), 'admin') THEN
      NEW.source := 'admin';
      IF NEW.status IS NULL THEN NEW.status := 'approved'; END IF;
    ELSE
      NEW.source := 'user';
      NEW.is_anonymous := true;
      NEW.status := 'pending';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NOT public.has_role(auth.uid(), 'admin') THEN
      -- users cannot change ownership/source and edits require re-approval
      NEW.created_by := OLD.created_by;
      NEW.source := 'user';
      NEW.is_anonymous := true;
      -- only bump back to pending when content actually changes
      IF (NEW.title, NEW.description, NEW.results_public)
         IS DISTINCT FROM (OLD.title, OLD.description, OLD.results_public) THEN
        NEW.status := 'pending';
      ELSE
        NEW.status := OLD.status;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_poll_rules_trigger
  BEFORE INSERT OR UPDATE ON public.polls
  FOR EACH ROW EXECUTE FUNCTION public.enforce_poll_rules();

CREATE TRIGGER update_polls_updated_at
  BEFORE UPDATE ON public.polls
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Approved polls or own polls or admin are viewable"
  ON public.polls FOR SELECT TO authenticated
  USING (
    status = 'approved'
    OR created_by = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
  );

CREATE POLICY "Authenticated users can create polls"
  ON public.polls FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Owners and admins can update polls"
  ON public.polls FOR UPDATE TO authenticated
  USING (created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Owners and admins can delete polls"
  ON public.polls FOR DELETE TO authenticated
  USING (created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- ==========================================================
-- POLL OPTIONS
-- ==========================================================
CREATE TABLE public.poll_options (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  poll_id UUID NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.poll_options TO authenticated;
GRANT ALL ON public.poll_options TO service_role;

ALTER TABLE public.poll_options ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Poll options follow poll visibility"
  ON public.poll_options FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.polls p
      WHERE p.id = poll_id
        AND (p.status = 'approved' OR p.created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'))
    )
  );

CREATE POLICY "Poll owners and admins can manage options"
  ON public.poll_options FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.polls p
      WHERE p.id = poll_id
        AND (p.created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.polls p
      WHERE p.id = poll_id
        AND (p.created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'))
    )
  );

-- ==========================================================
-- VOTES
-- ==========================================================
CREATE TABLE public.votes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  poll_id UUID NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  option_id UUID NOT NULL REFERENCES public.poll_options(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (poll_id, user_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.votes TO authenticated;
GRANT ALL ON public.votes TO service_role;

ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;

-- Only allow voting on approved polls
CREATE OR REPLACE FUNCTION public.is_poll_approved(_poll_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.polls WHERE id = _poll_id AND status = 'approved')
$$;

CREATE POLICY "Users can view their own votes"
  ON public.votes FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can vote on approved polls"
  ON public.votes FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.is_poll_approved(poll_id));

CREATE POLICY "Users can update their own votes"
  ON public.votes FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND public.is_poll_approved(poll_id));

CREATE POLICY "Users can delete their own votes"
  ON public.votes FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- ==========================================================
-- RESULTS FUNCTION (anonymous aggregate)
-- ==========================================================
CREATE OR REPLACE FUNCTION public.get_poll_results(_poll_id UUID)
RETURNS TABLE (option_id UUID, option_text TEXT, vote_count BIGINT)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT o.id, o.text, COUNT(v.id)
  FROM public.poll_options o
  LEFT JOIN public.votes v ON v.option_id = o.id
  WHERE o.poll_id = _poll_id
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
  GROUP BY o.id, o.text, o.position
  ORDER BY o.position;
$$;

GRANT EXECUTE ON FUNCTION public.get_poll_results(UUID) TO authenticated;

-- Count of polls a user has responded to (for profile stats)
CREATE OR REPLACE FUNCTION public.count_user_votes(_user_id UUID)
RETURNS BIGINT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*) FROM public.votes WHERE user_id = _user_id
$$;

GRANT EXECUTE ON FUNCTION public.count_user_votes(UUID) TO authenticated;