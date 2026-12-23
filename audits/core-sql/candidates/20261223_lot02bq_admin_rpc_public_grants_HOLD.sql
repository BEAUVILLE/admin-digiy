-- HOLD / CANDIDATE ONLY — DIGIY HOLDING LOT 02-BQ
-- DO NOT APPLY until the isolated ADMIN backend is deployed and real login,
-- PAY ABOS, PAY proof queue, and PUBLICATION HUB smoke tests pass.
-- This file is intentionally not a migration and changes no production grants.
--
-- Rationale:
-- - admin_login is called server-side with SUPABASE_SERVICE_KEY by the ADMIN backend.
-- - PAY ABOS dashboard functions currently expose financial/professional data
--   without checking p_token inside the SQL function.
-- - digiy_cockpit_list_pending_payments returns pending payment/proof metadata
--   and has no token check in its SQL definition.
--
-- Keep service_role execution because the trusted backend uses the service key.
-- Preserve all other function grants; this candidate is deliberately narrow.

BEGIN;

REVOKE EXECUTE ON FUNCTION public.admin_login(text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_login(text, text, text)
  TO service_role;

REVOKE EXECUTE ON FUNCTION public.digiy_admin_pay_abos_dashboard(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.digiy_admin_pay_abos_dashboard(text)
  TO service_role;

REVOKE EXECUTE ON FUNCTION public.digiy_admin_pay_abos_dashboard_v2(jsonb, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.digiy_admin_pay_abos_dashboard_v2(jsonb, text)
  TO service_role;

REVOKE EXECUTE ON FUNCTION public.digiy_cockpit_list_pending_payments()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.digiy_cockpit_list_pending_payments()
  TO service_role;

COMMIT;
