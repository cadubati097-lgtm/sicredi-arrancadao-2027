CREATE OR REPLACE FUNCTION public.pilot_status(p_name text)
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
    'pilots', (SELECT count(*) FROM best),
    'times', (
      SELECT coalesce(jsonb_agg(p.reaction_ms ORDER BY p.created_at), '[]'::jsonb)
      FROM public.passes p
      WHERE p.pilot_key = public.pilot_key(p_name)
    )
  )
  FROM me
$$;