CREATE TYPE public.app_role AS ENUM ('admin');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE POLICY "Users can read own roles"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can read all roles"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- An invitation gives its role the first time that email signs in; a used one never grants again.
CREATE TABLE public.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  role public.app_role NOT NULL DEFAULT 'admin',
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX invitations_email_role_idx ON public.invitations (lower(email), role);

GRANT SELECT, INSERT, DELETE ON public.invitations TO authenticated;
GRANT ALL ON public.invitations TO service_role;

ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read invitations"
  ON public.invitations FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can create invitations"
  ON public.invitations FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete invitations"
  ON public.invitations FOR DELETE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE roles && array['public', 'anon']::name[] AND concat(qual, ' ', with_check) ~ '(^|[^A-Za-z0-9_.]|public\.)has_role\(') THEN
    RAISE EXCEPTION 'a policy that calls has_role still applies to anon: add to authenticated before this revoke';
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

-- Resetting the ranking archives passes instead of deleting them.
ALTER TABLE public.passes ADD COLUMN archived_at timestamptz;
CREATE INDEX passes_active_pilot_key_idx ON public.passes (pilot_key) WHERE archived_at IS NULL;

CREATE OR REPLACE FUNCTION public.get_ranking()
RETURNS TABLE (pos bigint, pilot_name text, best_ms integer, attempts bigint)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  WITH best AS (
    SELECT DISTINCT ON (p.pilot_key) p.pilot_key, p.pilot_name, p.reaction_ms, p.created_at
    FROM public.passes p
    WHERE p.reaction_ms >= 0 AND p.archived_at IS NULL
    ORDER BY p.pilot_key, p.reaction_ms, p.created_at
  )
  SELECT
    row_number() OVER (ORDER BY b.reaction_ms, b.created_at) AS pos,
    b.pilot_name,
    b.reaction_ms AS best_ms,
    (SELECT count(*) FROM public.passes x WHERE x.pilot_key = b.pilot_key AND x.archived_at IS NULL) AS attempts
  FROM best b
  ORDER BY 1
  LIMIT 5
$$;

CREATE OR REPLACE FUNCTION public.pilot_status(p_name text)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  WITH me AS (
    SELECT count(*) AS attempts,
           min(p.reaction_ms) FILTER (WHERE p.reaction_ms >= 0) AS best_ms
    FROM public.passes p
    WHERE p.pilot_key = public.pilot_key(p_name) AND p.archived_at IS NULL
  ),
  mine AS (
    SELECT p.created_at
    FROM public.passes p, me
    WHERE p.pilot_key = public.pilot_key(p_name) AND p.archived_at IS NULL
      AND p.reaction_ms = me.best_ms
    ORDER BY p.created_at
    LIMIT 1
  ),
  best AS (
    SELECT DISTINCT ON (p.pilot_key) p.pilot_key, p.reaction_ms, p.created_at
    FROM public.passes p
    WHERE p.reaction_ms >= 0 AND p.archived_at IS NULL
    ORDER BY p.pilot_key, p.reaction_ms, p.created_at
  )
  SELECT jsonb_build_object(
    'attempts', me.attempts,
    'best_ms', me.best_ms,
    'pos', CASE WHEN me.best_ms IS NULL THEN NULL ELSE (
      SELECT count(*) + 1 FROM best b
      WHERE b.pilot_key <> public.pilot_key(p_name)
        AND (b.reaction_ms < me.best_ms
          OR (b.reaction_ms = me.best_ms AND b.created_at < (SELECT created_at FROM mine)))
    ) END,
    'pilots', (SELECT count(*) FROM best),
    'times', (
      SELECT coalesce(jsonb_agg(p.reaction_ms ORDER BY p.created_at), '[]'::jsonb)
      FROM public.passes p
      WHERE p.pilot_key = public.pilot_key(p_name) AND p.archived_at IS NULL
    )
  )
  FROM me
$$;

CREATE OR REPLACE FUNCTION public.register_pass(p_name text, p_reaction_ms integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_key text;
  v_count integer;
BEGIN
  IF char_length(v_name) < 5 OR char_length(v_name) > 60 OR position(' ' IN v_name) = 0 THEN
    RAISE EXCEPTION 'invalid_name';
  END IF;
  IF p_reaction_ms IS NULL OR p_reaction_ms < -10000 OR p_reaction_ms > 60000 THEN
    RAISE EXCEPTION 'invalid_reaction';
  END IF;
  v_key := public.pilot_key(v_name);
  PERFORM pg_advisory_xact_lock(hashtextextended(v_key, 0));
  SELECT count(*) INTO v_count FROM public.passes WHERE pilot_key = v_key AND archived_at IS NULL;
  IF v_count >= 3 THEN
    RETURN public.pilot_status(v_name) || jsonb_build_object('saved', false);
  END IF;
  INSERT INTO public.passes (pilot_key, pilot_name, reaction_ms)
  VALUES (v_key, v_name, p_reaction_ms);
  RETURN public.pilot_status(v_name) || jsonb_build_object('saved', true);
END;
$$;

-- Only a signed-in admin can reset; returns how many passes were archived.
CREATE FUNCTION public.reset_ranking()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  UPDATE public.passes SET archived_at = now() WHERE archived_at IS NULL;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reset_ranking() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_ranking() TO authenticated, service_role;