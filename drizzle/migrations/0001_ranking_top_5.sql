CREATE OR REPLACE FUNCTION public.get_ranking()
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
  LIMIT 5
$$;