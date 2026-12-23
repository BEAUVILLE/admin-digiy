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

-- Resolve the effective ADMIN role from the operator registry before falling
-- back to the PIN label. Production currently has one active owner operator
-- whose user_id is also the active digiy_admins user; active PINs are labelled OPS.
BEGIN;

CREATE OR REPLACE FUNCTION public.admin_login(
  p_pin text,
  p_user_agent text,
  p_ip text
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'extensions'
AS $function$
declare
  v_pin_row record;
  v_user_id uuid;
  v_role text := 'OPS';
  v_label text := 'Admin';
  v_token text;
  v_expires_at timestamptz;
begin
  select id, label, role
  into v_pin_row
  from public.digiy_admin_pins
  where is_active = true
    and pin_hash = crypt(p_pin, pin_hash)
  order by created_at desc
  limit 1;

  if v_pin_row.id is null then
    return json_build_object('ok', false, 'error', 'Mauvais PIN');
  end if;

  select
    da.user_id,
    coalesce(op.role, v_pin_row.role, 'OPS'),
    coalesce(da.label, v_pin_row.label, 'Admin')
  into v_user_id, v_role, v_label
  from public.digiy_admins da
  left join lateral (
    select o.role
    from public.digiy_admin_operators o
    where o.user_id = da.user_id
      and o.is_active = true
    order by o.created_at desc
    limit 1
  ) op on true
  where da.is_active = true
  order by da.created_at desc
  limit 1;

  if v_user_id is null then
    select
      dao.user_id,
      coalesce(dao.role, v_pin_row.role, 'OPS'),
      coalesce(v_pin_row.label, 'Admin')
    into v_user_id, v_role, v_label
    from public.digiy_admin_operators dao
    where dao.is_active = true
    order by dao.created_at desc
    limit 1;
  end if;

  if v_user_id is null then
    return json_build_object('ok', false, 'error', 'ADMIN_USER_NOT_FOUND');
  end if;

  update public.digiy_admin_tokens
  set revoked = true
  where user_id = v_user_id
    and revoked = false
    and expires_at > now();

  v_token := encode(gen_random_bytes(32), 'hex');
  v_expires_at := now() + interval '8 hours';

  insert into public.digiy_admin_tokens (
    token, created_at, expires_at, revoked, user_id
  ) values (
    v_token, now(), v_expires_at, false, v_user_id
  );

  return json_build_object(
    'ok', true,
    'token', v_token,
    'role', v_role,
    'label', v_label,
    'expires_at', v_expires_at
  );
end;
$function$;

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

REVOKE EXECUTE ON FUNCTION public.digiy_admin_activate_reseau_digiy(text, text, text, integer, text, text, integer, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.digiy_admin_activate_reseau_digiy(text, text, text, integer, text, text, integer, text)
  TO service_role;

COMMIT;
