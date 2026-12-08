CREATE TABLE public.passes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pilot_key text NOT NULL,
  pilot_name text NOT NULL,
  reaction_ms integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX passes_pilot_key_idx ON public.passes (pilot_key);
CREATE INDEX passes_valid_reaction_idx ON public.passes (reaction_ms, created_at) WHERE reaction_ms >= 0;

GRANT SELECT ON public.passes TO anon, authenticated;
GRANT ALL ON public.passes TO service_role;

ALTER TABLE public.passes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read passes"
  ON public.passes FOR SELECT
  TO anon, authenticated
  USING (true);

-- Same person typed with different case, spacing or accents maps to one key.
CREATE FUNCTION public.pilot_key(p_name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT translate(
    lower(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g')),
    'áàâãäéèêëíìîïóòôõöúùûüçñ',
    'aaaaaeeeeiiiiooooouuuucn'
  )
$$;

CREATE FUNCTION public.get_ranking()
RETURNS TABLE (pos bigint, pilot_name text, best_ms integer, attempts bigint)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  WITH best AS (
    SELECT DISTINCT ON (p.pilot_key) p.pilot_key, p.pilot_name, p.reaction_ms, p.created_at
    FROM public.passes p
    WHERE p.reaction_ms >= 0
    ORDER BY p.pilot_key, p.reaction_ms, p.created_at
  )
  SELECT
    row_number() OVER (ORDER BY b.reaction_ms, b.created_at) AS pos,
    b.pilot_name,
    b.reaction_ms AS best_ms,
    (SELECT count(*) FROM public.passes x WHERE x.pilot_key = b.pilot_key) AS attempts
  FROM best b
  ORDER BY 1
  LIMIT 50
$$;

CREATE FUNCTION public.pilot_status(p_name text)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  WITH me AS (
    SELECT count(*) AS attempts,
           min(p.reaction_ms) FILTER (WHERE p.reaction_ms >= 0) AS best_ms,
           min(p.created_at) FILTER (WHERE p.reaction_ms >= 0) AS first_valid
    FROM public.passes p
    WHERE p.pilot_key = public.pilot_key(p_name)
  ),
  mine AS (
    SELECT p.created_at
    FROM public.passes p, me
    WHERE p.pilot_key = public.pilot_key(p_name) AND p.reaction_ms = me.best_ms
    ORDER BY p.created_at
    LIMIT 1
  ),
  best AS (
    SELECT DISTINCT ON (p.pilot_key) p.pilot_key, p.reaction_ms, p.created_at
    FROM public.passes p
    WHERE p.reaction_ms >= 0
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
    'pilots', (SELECT count(*) FROM best)
  )
  FROM me
$$;

-- The only write path: validates the name and enforces 3 passes per pilot (red lights count).
CREATE FUNCTION public.register_pass(p_name text, p_reaction_ms integer)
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
  SELECT count(*) INTO v_count FROM public.passes WHERE pilot_key = v_key;
  IF v_count >= 3 THEN
    RETURN public.pilot_status(v_name) || jsonb_build_object('saved', false);
  END IF;
  INSERT INTO public.passes (pilot_key, pilot_name, reaction_ms)
  VALUES (v_key, v_name, p_reaction_ms);
  RETURN public.pilot_status(v_name) || jsonb_build_object('saved', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.register_pass(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_pass(text, integer) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_ranking() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pilot_status(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pilot_key(text) TO anon, authenticated, service_role;

ALTER PUBLICATION supabase_realtime ADD TABLE public.passes;