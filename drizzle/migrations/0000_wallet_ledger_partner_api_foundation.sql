ALTER TABLE public.wallets
  ADD COLUMN pending_balance numeric(18,2) NOT NULL DEFAULT 0 CHECK (pending_balance >= 0),
  ADD COLUMN status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','frozen','closed'));

ALTER TABLE public.transactions
  ADD COLUMN ledger_transaction_id uuid;

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view their own role" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  );
$$;
REVOKE ALL ON FUNCTION public.has_role(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,text) TO authenticated, service_role;

CREATE TABLE public.ledger_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL,
  account_kind text NOT NULL CHECK (account_kind IN ('wallet','clearing','opening_equity')),
  user_id uuid,
  wallet_id uuid REFERENCES public.wallets(id) ON DELETE RESTRICT,
  currency text NOT NULL CHECK (currency IN ('USD','KES','EUR','GBP')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (code, currency),
  CHECK ((account_kind = 'wallet' AND user_id IS NOT NULL AND wallet_id IS NOT NULL) OR (account_kind <> 'wallet' AND user_id IS NULL AND wallet_id IS NULL))
);
GRANT ALL ON public.ledger_accounts TO service_role;
ALTER TABLE public.ledger_accounts ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.ledger_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  user_id uuid,
  kind text NOT NULL,
  status text NOT NULL DEFAULT 'posted' CHECK (status IN ('pending','posted','failed','reversed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ledger_transactions TO service_role;
ALTER TABLE public.ledger_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_ledger_transaction_fk FOREIGN KEY (ledger_transaction_id) REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX transactions_ledger_transaction_id_key ON public.transactions(ledger_transaction_id) WHERE ledger_transaction_id IS NOT NULL;

CREATE TABLE public.ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ledger_transaction_id uuid NOT NULL REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,
  account_id uuid NOT NULL REFERENCES public.ledger_accounts(id) ON DELETE RESTRICT,
  currency text NOT NULL CHECK (currency IN ('USD','KES','EUR','GBP')),
  entry_side text NOT NULL CHECK (entry_side IN ('debit','credit')),
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ledger_entries TO service_role;
ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;
CREATE INDEX ledger_entries_transaction_idx ON public.ledger_entries(ledger_transaction_id);
CREATE INDEX ledger_entries_account_currency_idx ON public.ledger_entries(account_id, currency);

CREATE OR REPLACE FUNCTION public.assert_ledger_transaction_balanced()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_status text;
  v_transaction_id uuid := NEW.ledger_transaction_id;
BEGIN
  SELECT status INTO v_status FROM public.ledger_transactions WHERE id = v_transaction_id;
  IF v_status = 'posted' AND (
    (SELECT count(*) FROM public.ledger_entries WHERE ledger_transaction_id = v_transaction_id) < 2
    OR EXISTS (
      SELECT 1 FROM public.ledger_entries
      WHERE ledger_transaction_id = v_transaction_id
      GROUP BY currency
      HAVING count(*) < 2 OR sum(CASE WHEN entry_side = 'debit' THEN amount ELSE -amount END) <> 0
    )
  ) THEN
    RAISE EXCEPTION 'Posted ledger transaction must balance by currency';
  END IF;
  RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER ledger_entries_balanced_at_commit
  AFTER INSERT ON public.ledger_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.assert_ledger_transaction_balanced();

CREATE OR REPLACE FUNCTION public.prevent_ledger_entry_mutation()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'Ledger entries are immutable; create a reversal transaction instead';
END;
$$;
CREATE TRIGGER ledger_entries_immutable
  BEFORE UPDATE OR DELETE ON public.ledger_entries
  FOR EACH ROW EXECUTE FUNCTION public.prevent_ledger_entry_mutation();

INSERT INTO public.ledger_accounts (code, account_kind, currency)
SELECT account_code, account_kind, currency
FROM (VALUES
  ('wallet_clearing','clearing','USD'), ('wallet_clearing','clearing','KES'), ('wallet_clearing','clearing','EUR'), ('wallet_clearing','clearing','GBP'),
  ('conversion_clearing','clearing','USD'), ('conversion_clearing','clearing','KES'), ('conversion_clearing','clearing','EUR'), ('conversion_clearing','clearing','GBP'),
  ('demo_opening_balance','opening_equity','USD'), ('demo_opening_balance','opening_equity','KES'), ('demo_opening_balance','opening_equity','EUR'), ('demo_opening_balance','opening_equity','GBP')
) AS system_accounts(account_code, account_kind, currency);

INSERT INTO public.ledger_accounts (code, account_kind, user_id, wallet_id, currency)
SELECT 'wallet:' || id::text, 'wallet', user_id, id, currency FROM public.wallets;

INSERT INTO public.ledger_transactions (id, reference, user_id, kind, status, created_at)
SELECT id, 'KP-OPEN-' || upper(substr(replace(id::text, '-', ''), 1, 12)), user_id, 'demo_opening_balance', 'posted', created_at
FROM public.wallets WHERE balance > 0;

INSERT INTO public.ledger_entries (ledger_transaction_id, account_id, currency, entry_side, amount, created_at)
SELECT w.id, clearing.id, w.currency, 'debit', w.balance, w.created_at
FROM public.wallets w
JOIN public.ledger_accounts clearing ON clearing.code = 'demo_opening_balance' AND clearing.currency = w.currency
WHERE w.balance > 0
UNION ALL
SELECT w.id, wallet_account.id, w.currency, 'credit', w.balance, w.created_at
FROM public.wallets w
JOIN public.ledger_accounts wallet_account ON wallet_account.wallet_id = w.id
WHERE w.balance > 0;

UPDATE public.transactions t
SET ledger_transaction_id = lt.id
FROM public.ledger_transactions lt
WHERE t.id = lt.id;

CREATE OR REPLACE FUNCTION public.create_wallet_ledger_account()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_wallet_account uuid;
  v_opening_account uuid;
  v_transaction_id uuid;
  v_reference text;
BEGIN
  INSERT INTO public.ledger_accounts (code, account_kind, user_id, wallet_id, currency)
  VALUES ('wallet:' || NEW.id::text, 'wallet', NEW.user_id, NEW.id, NEW.currency)
  RETURNING id INTO v_wallet_account;

  IF NEW.balance > 0 THEN
    SELECT id INTO v_opening_account FROM public.ledger_accounts
    WHERE code = 'demo_opening_balance' AND currency = NEW.currency;
    v_transaction_id := gen_random_uuid();
    v_reference := 'KP-OPEN-' || upper(substr(replace(v_transaction_id::text, '-', ''), 1, 12));
    INSERT INTO public.ledger_transactions (id, reference, user_id, kind, status)
    VALUES (v_transaction_id, v_reference, NEW.user_id, 'demo_opening_balance', 'posted');
    INSERT INTO public.ledger_entries (ledger_transaction_id, account_id, currency, entry_side, amount)
    VALUES
      (v_transaction_id, v_opening_account, NEW.currency, 'debit', NEW.balance),
      (v_transaction_id, v_wallet_account, NEW.currency, 'credit', NEW.balance);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER wallets_create_ledger_account
  AFTER INSERT ON public.wallets
  FOR EACH ROW EXECUTE FUNCTION public.create_wallet_ledger_account();

CREATE OR REPLACE FUNCTION public.perform_wallet_action(
  p_user_id uuid, p_kind text, p_source_currency text, p_source_amount numeric,
  p_destination_currency text DEFAULT NULL, p_destination_amount numeric DEFAULT NULL,
  p_counterparty text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tx uuid := gen_random_uuid();
  v_balance numeric;
  v_wallet_id uuid;
  v_source_account uuid;
  v_destination_account uuid;
  v_source_clearing uuid;
  v_destination_clearing uuid;
  v_reference text := 'KP-' || upper(substr(replace(v_tx::text, '-', ''), 1, 10));
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'User required'; END IF;
  IF p_kind NOT IN ('send','receive','deposit','withdraw','convert') THEN RAISE EXCEPTION 'Unsupported action'; END IF;
  IF p_source_currency NOT IN ('USD','KES','EUR','GBP') OR p_source_amount <= 0 OR p_source_amount <> round(p_source_amount, 2) THEN RAISE EXCEPTION 'Invalid amount or currency'; END IF;
  IF p_kind = 'convert' AND (
    p_destination_currency IS NULL OR p_destination_currency NOT IN ('USD','KES','EUR','GBP') OR p_destination_currency = p_source_currency
    OR p_destination_amount IS NULL OR p_destination_amount <= 0 OR p_destination_amount <> round(p_destination_amount, 2)
  ) THEN RAISE EXCEPTION 'Invalid conversion'; END IF;
  IF p_kind IN ('send','withdraw','convert') THEN
    SELECT id, balance INTO v_wallet_id, v_balance FROM public.wallets
    WHERE user_id = p_user_id AND currency = p_source_currency AND status = 'active'
    FOR UPDATE;
    IF v_wallet_id IS NULL OR v_balance < p_source_amount THEN RAISE EXCEPTION 'Insufficient balance or inactive wallet'; END IF;
    UPDATE public.wallets SET balance = balance - p_source_amount WHERE id = v_wallet_id;
  ELSE
    UPDATE public.wallets SET balance = balance + p_source_amount
    WHERE user_id = p_user_id AND currency = p_source_currency AND status = 'active'
    RETURNING id INTO v_wallet_id;
    IF v_wallet_id IS NULL THEN RAISE EXCEPTION 'Wallet not found or inactive'; END IF;
  END IF;
  SELECT id INTO v_source_account FROM public.ledger_accounts WHERE wallet_id = v_wallet_id;
  IF v_source_account IS NULL THEN RAISE EXCEPTION 'Wallet ledger account missing'; END IF;
  INSERT INTO public.ledger_transactions (id, reference, user_id, kind, status)
  VALUES (v_tx, v_reference, p_user_id, p_kind, 'posted');
  IF p_kind IN ('send','withdraw') THEN
    SELECT id INTO v_source_clearing FROM public.ledger_accounts WHERE code = 'wallet_clearing' AND currency = p_source_currency;
    INSERT INTO public.ledger_entries (ledger_transaction_id, account_id, currency, entry_side, amount)
    VALUES (v_tx, v_source_account, p_source_currency, 'debit', p_source_amount),
           (v_tx, v_source_clearing, p_source_currency, 'credit', p_source_amount);
  ELSIF p_kind IN ('receive','deposit') THEN
    SELECT id INTO v_source_clearing FROM public.ledger_accounts WHERE code = 'wallet_clearing' AND currency = p_source_currency;
    INSERT INTO public.ledger_entries (ledger_transaction_id, account_id, currency, entry_side, amount)
    VALUES (v_tx, v_source_clearing, p_source_currency, 'debit', p_source_amount),
           (v_tx, v_source_account, p_source_currency, 'credit', p_source_amount);
  ELSE
    UPDATE public.wallets SET balance = balance + p_destination_amount
    WHERE user_id = p_user_id AND currency = p_destination_currency AND status = 'active'
    RETURNING id INTO v_wallet_id;
    IF v_wallet_id IS NULL THEN RAISE EXCEPTION 'Destination wallet not found or inactive'; END IF;
    SELECT id INTO v_destination_account FROM public.ledger_accounts WHERE wallet_id = v_wallet_id;
    SELECT id INTO v_source_clearing FROM public.ledger_accounts WHERE code = 'conversion_clearing' AND currency = p_source_currency;
    SELECT id INTO v_destination_clearing FROM public.ledger_accounts WHERE code = 'conversion_clearing' AND currency = p_destination_currency;
    INSERT INTO public.ledger_entries (ledger_transaction_id, account_id, currency, entry_side, amount)
    VALUES (v_tx, v_source_account, p_source_currency, 'debit', p_source_amount),
           (v_tx, v_source_clearing, p_source_currency, 'credit', p_source_amount),
           (v_tx, v_destination_clearing, p_destination_currency, 'debit', p_destination_amount),
           (v_tx, v_destination_account, p_destination_currency, 'credit', p_destination_amount);
  END IF;
  INSERT INTO public.transactions(id, user_id, kind, source_currency, source_amount, destination_currency, destination_amount, counterparty, reference, ledger_transaction_id)
  VALUES (v_tx, p_user_id, p_kind, p_source_currency, p_source_amount, p_destination_currency, p_destination_amount, nullif(trim(p_counterparty), ''), v_reference, v_tx);
  RETURN v_tx;
END;
$$;
REVOKE ALL ON FUNCTION public.perform_wallet_action(uuid,text,text,numeric,text,numeric,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.perform_wallet_action(uuid,text,text,numeric,text,numeric,text) TO service_role;

CREATE TABLE public.integration_partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  display_name text NOT NULL CHECK (length(trim(display_name)) BETWEEN 2 AND 120),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','suspended')),
  rate_limit_per_minute integer NOT NULL DEFAULT 60 CHECK (rate_limit_per_minute BETWEEN 1 AND 600),
  approved_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.integration_partners TO service_role;
ALTER TABLE public.integration_partners ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER integration_partners_updated_at BEFORE UPDATE ON public.integration_partners FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.partner_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.integration_partners(id) ON DELETE RESTRICT,
  key_hash text NOT NULL UNIQUE CHECK (length(key_hash) = 64),
  key_prefix text NOT NULL CHECK (length(key_prefix) <= 16),
  environment text NOT NULL DEFAULT 'test' CHECK (environment IN ('test','live')),
  scopes text[] NOT NULL DEFAULT ARRAY[]::text[] CHECK (scopes <@ ARRAY['identity:link','wallets:read','transactions:read','transfers:request','transfers:read','webhooks:manage']::text[]),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz
);
GRANT ALL ON public.partner_credentials TO service_role;
ALTER TABLE public.partner_credentials ENABLE ROW LEVEL SECURITY;
CREATE INDEX partner_credentials_partner_id_idx ON public.partner_credentials(partner_id);

CREATE TABLE public.partner_customer_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.integration_partners(id) ON DELETE RESTRICT,
  external_customer_id text NOT NULL CHECK (length(external_customer_id) BETWEEN 1 AND 160),
  user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  UNIQUE (partner_id, external_customer_id),
  UNIQUE (partner_id, user_id)
);
GRANT ALL ON public.partner_customer_links TO service_role;
ALTER TABLE public.partner_customer_links ENABLE ROW LEVEL SECURITY;
CREATE INDEX partner_customer_links_user_id_idx ON public.partner_customer_links(user_id);

CREATE TABLE public.partner_link_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.integration_partners(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL,
  code_hash text NOT NULL UNIQUE CHECK (length(code_hash) = 64),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
GRANT ALL ON public.partner_link_codes TO service_role;
ALTER TABLE public.partner_link_codes ENABLE ROW LEVEL SECURITY;
CREATE INDEX partner_link_codes_expiry_idx ON public.partner_link_codes(partner_id, expires_at) WHERE used_at IS NULL;

CREATE TABLE public.partner_transfer_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  partner_id uuid NOT NULL REFERENCES public.integration_partners(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL,
  wallet_id uuid NOT NULL REFERENCES public.wallets(id) ON DELETE RESTRICT,
  external_customer_id text NOT NULL,
  direction text NOT NULL CHECK (direction IN ('deposit','withdrawal')),
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL CHECK (currency IN ('USD','KES','EUR','GBP')),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 8 AND 128),
  status text NOT NULL DEFAULT 'awaiting_provider_contract' CHECK (status IN ('awaiting_provider_contract','accepted','confirmed','rejected','failed','reversed','reconciliation_required')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (partner_id, idempotency_key)
);
GRANT ALL ON public.partner_transfer_requests TO service_role;
ALTER TABLE public.partner_transfer_requests ENABLE ROW LEVEL SECURITY;
CREATE INDEX partner_transfer_requests_partner_user_idx ON public.partner_transfer_requests(partner_id, user_id, created_at DESC);
CREATE TRIGGER partner_transfer_requests_updated_at BEFORE UPDATE ON public.partner_transfer_requests FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.partner_request_nonces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  credential_id uuid NOT NULL REFERENCES public.partner_credentials(id) ON DELETE CASCADE,
  nonce text NOT NULL CHECK (length(nonce) BETWEEN 16 AND 128),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  UNIQUE (credential_id, nonce)
);
GRANT ALL ON public.partner_request_nonces TO service_role;
ALTER TABLE public.partner_request_nonces ENABLE ROW LEVEL SECURITY;
CREATE INDEX partner_request_nonces_expiry_idx ON public.partner_request_nonces(credential_id, expires_at);

CREATE OR REPLACE FUNCTION public.consume_partner_request_nonce(p_credential_id uuid, p_nonce text, p_expires_at timestamptz)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_inserted integer;
BEGIN
  IF p_nonce IS NULL OR length(p_nonce) < 16 OR length(p_nonce) > 128 OR p_expires_at <= now() OR p_expires_at > now() + interval '15 minutes' THEN
    RETURN false;
  END IF;
  DELETE FROM public.partner_request_nonces WHERE credential_id = p_credential_id AND expires_at <= now();
  INSERT INTO public.partner_request_nonces (credential_id, nonce, expires_at)
  VALUES (p_credential_id, p_nonce, p_expires_at)
  ON CONFLICT (credential_id, nonce) DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted = 1;
END;
$$;
REVOKE ALL ON FUNCTION public.consume_partner_request_nonce(uuid,text,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_partner_request_nonce(uuid,text,timestamptz) TO service_role;

CREATE TABLE public.partner_api_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL UNIQUE,
  partner_id uuid REFERENCES public.integration_partners(id) ON DELETE RESTRICT,
  credential_id uuid REFERENCES public.partner_credentials(id) ON DELETE RESTRICT,
  method text NOT NULL,
  path text NOT NULL,
  status_code integer NOT NULL CHECK (status_code BETWEEN 100 AND 599),
  body_sha256 text CHECK (body_sha256 IS NULL OR length(body_sha256) = 64),
  error_code text,
  duration_ms integer NOT NULL CHECK (duration_ms >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.partner_api_audit_log TO service_role;
ALTER TABLE public.partner_api_audit_log ENABLE ROW LEVEL SECURITY;
CREATE INDEX partner_api_audit_partner_created_idx ON public.partner_api_audit_log(partner_id, created_at DESC);

CREATE TABLE public.partner_webhook_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.integration_partners(id) ON DELETE RESTRICT,
  callback_url text NOT NULL,
  secret_ciphertext text NOT NULL,
  secret_iv text NOT NULL,
  secret_version integer NOT NULL DEFAULT 1 CHECK (secret_version > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','suspended')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (partner_id, callback_url)
);
GRANT ALL ON public.partner_webhook_subscriptions TO service_role;
ALTER TABLE public.partner_webhook_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER partner_webhook_subscriptions_updated_at BEFORE UPDATE ON public.partner_webhook_subscriptions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.partner_webhook_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES public.partner_webhook_subscriptions(id) ON DELETE RESTRICT,
  partner_id uuid NOT NULL REFERENCES public.integration_partners(id) ON DELETE RESTRICT,
  event_type text NOT NULL,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','delivered','retry','dead')),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_http_status integer CHECK (last_http_status IS NULL OR last_http_status BETWEEN 100 AND 599),
  last_error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subscription_id, event_id)
);
GRANT ALL ON public.partner_webhook_deliveries TO service_role;
ALTER TABLE public.partner_webhook_deliveries ENABLE ROW LEVEL SECURITY;
CREATE INDEX partner_webhook_delivery_due_idx ON public.partner_webhook_deliveries(status, next_attempt_at);
CREATE TRIGGER partner_webhook_deliveries_updated_at BEFORE UPDATE ON public.partner_webhook_deliveries FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.partner_transfer_requests IS 'Partner requests only; no wallet balance changes or settlement are performed by this table.';
COMMENT ON TABLE public.ledger_transactions IS 'Append-only balanced journal for new wallet operations; historical demo activity before ledger activation is not reconstructed.';
COMMENT ON COLUMN public.wallets.balance IS 'Available balance; current seeded balances and historical actions are demo-only.';
COMMENT ON COLUMN public.wallets.pending_balance IS 'Reserved amount awaiting settlement; external provider settlement remains disabled.';
