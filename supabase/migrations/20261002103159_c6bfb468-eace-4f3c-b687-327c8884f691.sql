CREATE TABLE public.profiles (
  user_id uuid PRIMARY KEY,
  full_name text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  country text NOT NULL DEFAULT 'Kenya',
  preferred_currency text NOT NULL DEFAULT 'KES' CHECK (preferred_currency IN ('USD','KES','EUR','GBP')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Customers view own profile" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Customers create own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Customers update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  currency text NOT NULL CHECK (currency IN ('USD','KES','EUR','GBP')),
  balance numeric(18,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, currency)
);
GRANT SELECT ON public.wallets TO authenticated;
GRANT ALL ON public.wallets TO service_role;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Customers view own wallets" ON public.wallets FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE TABLE public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('send','receive','deposit','withdraw','convert')),
  source_currency text NOT NULL CHECK (source_currency IN ('USD','KES','EUR','GBP')),
  source_amount numeric(18,2) NOT NULL CHECK (source_amount > 0),
  destination_currency text CHECK (destination_currency IS NULL OR destination_currency IN ('USD','KES','EUR','GBP')),
  destination_amount numeric(18,2) CHECK (destination_amount IS NULL OR destination_amount > 0),
  counterparty text,
  reference text NOT NULL,
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.transactions TO authenticated;
GRANT ALL ON public.transactions TO service_role;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Customers view own transactions" ON public.transactions FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER wallets_updated_at BEFORE UPDATE ON public.wallets FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.initialize_kitepay_account(
  p_full_name text DEFAULT '', p_phone text DEFAULT '', p_country text DEFAULT 'Kenya', p_preferred_currency text DEFAULT 'KES'
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_preferred_currency NOT IN ('USD','KES','EUR','GBP') THEN RAISE EXCEPTION 'Unsupported currency'; END IF;
  INSERT INTO public.profiles(user_id, full_name, phone, country, preferred_currency)
  VALUES (v_user, trim(p_full_name), trim(p_phone), trim(p_country), p_preferred_currency)
  ON CONFLICT (user_id) DO UPDATE SET
    full_name = CASE WHEN excluded.full_name <> '' THEN excluded.full_name ELSE profiles.full_name END,
    phone = CASE WHEN excluded.phone <> '' THEN excluded.phone ELSE profiles.phone END,
    country = excluded.country,
    preferred_currency = excluded.preferred_currency;
  INSERT INTO public.wallets(user_id, currency, balance) VALUES
    (v_user, 'USD', 4200.00), (v_user, 'KES', 820300.00), (v_user, 'EUR', 3150.00), (v_user, 'GBP', 1040.00)
  ON CONFLICT (user_id, currency) DO NOTHING;
END; $$;
REVOKE ALL ON FUNCTION public.initialize_kitepay_account(text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.initialize_kitepay_account(text,text,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.perform_wallet_action(
  p_kind text, p_source_currency text, p_source_amount numeric,
  p_destination_currency text DEFAULT NULL, p_destination_amount numeric DEFAULT NULL,
  p_counterparty text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := auth.uid();
  v_tx uuid := gen_random_uuid();
  v_balance numeric;
  v_reference text := 'KP-' || upper(substr(replace(v_tx::text, '-', ''), 1, 10));
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_kind NOT IN ('send','receive','deposit','withdraw','convert') THEN RAISE EXCEPTION 'Unsupported action'; END IF;
  IF p_source_currency NOT IN ('USD','KES','EUR','GBP') OR p_source_amount <= 0 THEN RAISE EXCEPTION 'Invalid amount or currency'; END IF;
  IF p_kind = 'convert' AND (p_destination_currency IS NULL OR p_destination_currency = p_source_currency OR p_destination_amount IS NULL OR p_destination_amount <= 0) THEN RAISE EXCEPTION 'Invalid conversion'; END IF;
  IF p_kind IN ('send','withdraw','convert') THEN
    SELECT balance INTO v_balance FROM public.wallets WHERE user_id = v_user AND currency = p_source_currency FOR UPDATE;
    IF v_balance IS NULL OR v_balance < p_source_amount THEN RAISE EXCEPTION 'Insufficient balance'; END IF;
    UPDATE public.wallets SET balance = balance - p_source_amount WHERE user_id = v_user AND currency = p_source_currency;
  ELSE
    UPDATE public.wallets SET balance = balance + p_source_amount WHERE user_id = v_user AND currency = p_source_currency;
  END IF;
  IF p_kind = 'convert' THEN
    UPDATE public.wallets SET balance = balance + p_destination_amount WHERE user_id = v_user AND currency = p_destination_currency;
  END IF;
  INSERT INTO public.transactions(id, user_id, kind, source_currency, source_amount, destination_currency, destination_amount, counterparty, reference)
  VALUES (v_tx, v_user, p_kind, p_source_currency, p_source_amount, p_destination_currency, p_destination_amount, nullif(trim(p_counterparty), ''), v_reference);
  RETURN v_tx;
END; $$;
REVOKE ALL ON FUNCTION public.perform_wallet_action(text,text,numeric,text,numeric,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.perform_wallet_action(text,text,numeric,text,numeric,text) TO authenticated;