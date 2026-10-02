DROP FUNCTION public.initialize_kitepay_account(text,text,text,text);
DROP FUNCTION public.perform_wallet_action(text,text,numeric,text,numeric,text);

CREATE OR REPLACE FUNCTION public.initialize_kitepay_account(
  p_user_id uuid, p_full_name text DEFAULT '', p_phone text DEFAULT '', p_country text DEFAULT 'Kenya', p_preferred_currency text DEFAULT 'KES'
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'User required'; END IF;
  IF p_preferred_currency NOT IN ('USD','KES','EUR','GBP') THEN RAISE EXCEPTION 'Unsupported currency'; END IF;
  INSERT INTO public.profiles(user_id, full_name, phone, country, preferred_currency)
  VALUES (p_user_id, trim(p_full_name), trim(p_phone), trim(p_country), p_preferred_currency)
  ON CONFLICT (user_id) DO UPDATE SET
    full_name = CASE WHEN excluded.full_name <> '' THEN excluded.full_name ELSE profiles.full_name END,
    phone = CASE WHEN excluded.phone <> '' THEN excluded.phone ELSE profiles.phone END,
    country = excluded.country,
    preferred_currency = excluded.preferred_currency;
  INSERT INTO public.wallets(user_id, currency, balance) VALUES
    (p_user_id, 'USD', 4200.00), (p_user_id, 'KES', 820300.00), (p_user_id, 'EUR', 3150.00), (p_user_id, 'GBP', 1040.00)
  ON CONFLICT (user_id, currency) DO NOTHING;
END; $$;
REVOKE ALL ON FUNCTION public.initialize_kitepay_account(uuid,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.initialize_kitepay_account(uuid,text,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.perform_wallet_action(
  p_user_id uuid, p_kind text, p_source_currency text, p_source_amount numeric,
  p_destination_currency text DEFAULT NULL, p_destination_amount numeric DEFAULT NULL,
  p_counterparty text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tx uuid := gen_random_uuid();
  v_balance numeric;
  v_reference text := 'KP-' || upper(substr(replace(v_tx::text, '-', ''), 1, 10));
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'User required'; END IF;
  IF p_kind NOT IN ('send','receive','deposit','withdraw','convert') THEN RAISE EXCEPTION 'Unsupported action'; END IF;
  IF p_source_currency NOT IN ('USD','KES','EUR','GBP') OR p_source_amount <= 0 THEN RAISE EXCEPTION 'Invalid amount or currency'; END IF;
  IF p_kind = 'convert' AND (p_destination_currency IS NULL OR p_destination_currency = p_source_currency OR p_destination_amount IS NULL OR p_destination_amount <= 0) THEN RAISE EXCEPTION 'Invalid conversion'; END IF;
  IF p_kind IN ('send','withdraw','convert') THEN
    SELECT balance INTO v_balance FROM public.wallets WHERE user_id = p_user_id AND currency = p_source_currency FOR UPDATE;
    IF v_balance IS NULL OR v_balance < p_source_amount THEN RAISE EXCEPTION 'Insufficient balance'; END IF;
    UPDATE public.wallets SET balance = balance - p_source_amount WHERE user_id = p_user_id AND currency = p_source_currency;
  ELSE
    UPDATE public.wallets SET balance = balance + p_source_amount WHERE user_id = p_user_id AND currency = p_source_currency;
  END IF;
  IF p_kind = 'convert' THEN
    UPDATE public.wallets SET balance = balance + p_destination_amount WHERE user_id = p_user_id AND currency = p_destination_currency;
  END IF;
  INSERT INTO public.transactions(id, user_id, kind, source_currency, source_amount, destination_currency, destination_amount, counterparty, reference)
  VALUES (v_tx, p_user_id, p_kind, p_source_currency, p_source_amount, p_destination_currency, p_destination_amount, nullif(trim(p_counterparty), ''), v_reference);
  RETURN v_tx;
END; $$;
REVOKE ALL ON FUNCTION public.perform_wallet_action(uuid,text,text,numeric,text,numeric,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.perform_wallet_action(uuid,text,text,numeric,text,numeric,text) TO service_role;