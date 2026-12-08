CREATE TABLE public.admin_links (
  key_hash text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_links TO service_role;
ALTER TABLE public.admin_links ENABLE ROW LEVEL SECURITY;

INSERT INTO public.admin_links (key_hash)
VALUES ('47fd53794c0d88aadef9e510a87154c4ce19d4ef6cdbdcf53f590a5468f40314');

CREATE FUNCTION public.admin_key_valid(p_key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p_key IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.admin_links
    WHERE key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')
  );
$$;

CREATE FUNCTION public.reset_ranking_with_key(p_key text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer;
BEGIN
  IF NOT public.admin_key_valid(p_key) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  UPDATE public.passes SET archived_at = now() WHERE archived_at IS NULL;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_key_valid(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.reset_ranking_with_key(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_key_valid(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reset_ranking_with_key(text) TO anon, authenticated, service_role;