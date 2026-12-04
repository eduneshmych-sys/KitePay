CREATE POLICY "Service role manages ledger accounts" ON public.ledger_accounts FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role manages ledger transactions" ON public.ledger_transactions FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role manages ledger entries" ON public.ledger_entries FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role manages integration partners" ON public.integration_partners FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role manages partner credentials" ON public.partner_credentials FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role manages partner customer links" ON public.partner_customer_links FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role manages partner link codes" ON public.partner_link_codes FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role manages partner transfer requests" ON public.partner_transfer_requests FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role manages partner request nonces" ON public.partner_request_nonces FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role manages partner API audit log" ON public.partner_api_audit_log FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role manages webhook subscriptions" ON public.partner_webhook_subscriptions FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role manages webhook deliveries" ON public.partner_webhook_deliveries FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT _user_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  );
$$;
REVOKE ALL ON FUNCTION public.has_role(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.assert_ledger_transaction_balanced()
RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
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
REVOKE ALL ON FUNCTION public.assert_ledger_transaction_balanced() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assert_ledger_transaction_balanced() TO service_role;

CREATE OR REPLACE FUNCTION public.create_wallet_ledger_account()
RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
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
REVOKE ALL ON FUNCTION public.create_wallet_ledger_account() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_wallet_ledger_account() TO service_role;

CREATE OR REPLACE FUNCTION public.prevent_ledger_entry_mutation()
RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'Ledger entries are immutable; create a reversal transaction instead';
END;
$$;
REVOKE ALL ON FUNCTION public.prevent_ledger_entry_mutation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prevent_ledger_entry_mutation() TO service_role;

CREATE UNIQUE INDEX ledger_accounts_wallet_id_key ON public.ledger_accounts(wallet_id) WHERE wallet_id IS NOT NULL;
CREATE INDEX partner_api_audit_log_credential_id_idx ON public.partner_api_audit_log(credential_id);
CREATE INDEX partner_transfer_requests_wallet_id_idx ON public.partner_transfer_requests(wallet_id);
CREATE INDEX partner_webhook_deliveries_partner_id_idx ON public.partner_webhook_deliveries(partner_id);
