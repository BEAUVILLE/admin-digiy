const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.resolve(__dirname, '..', 'backend · TS'), 'utf8');
const sqlCandidate = fs.readFileSync(path.resolve(__dirname, '..', 'audits/core-sql/candidates/20261223_lot02bq_admin_rpc_public_grants_HOLD.sql'), 'utf8');
const policyPromise = import('../admin-rpc-policy.mjs');

test('backend delegates RPC routing and authorization to the shared tested policy', () => {
  assert.match(source, /import \{ normalizeAdminRpcName, prepareAdminRpc \} from "\.\/admin-rpc-policy\.mjs"/);
  assert.match(source, /normalizeAdminRpcName\(pathname\)/);
  assert.match(source, /prepareAdminRpc\(rpcName, body, auth\.session\)/);
  assert.doesNotMatch(source, /ADMIN_RPC_ALLOWLIST\s*:/);
});

test('privileged direct ADMIN endpoints require the owner session before work', () => {
  for (const name of ['handleReseauRequests', 'handleReseauValidate', 'handleReseauReject', 'handleActivate']) {
    const start = source.indexOf('async function ' + name + '(');
    assert.notEqual(start, -1, name + ' exists');
    const next = source.indexOf('\nasync function ', start + 1);
    const body = source.slice(start, next === -1 ? source.length : next);
    assert.match(body, /requireOwnerSession\(req\)/, name + ' is owner-gated');
  }
  assert.match(source, /async function requireOwnerSession\(req: Request\)/);
});

test('RPC name normalization accepts only exact /api/rpc/<name> paths', async () => {
  const policy = await policyPromise;
  assert.equal(policy.normalizeAdminRpcName('/api/rpc/digiy_admin_pay_abos_dashboard'), 'digiy_admin_pay_abos_dashboard');
  assert.equal(policy.normalizeAdminRpcName('/api/rpc/digiy_admin_pay_abos_dashboard_v2'), 'digiy_admin_pay_abos_dashboard_v2');
  assert.equal(policy.normalizeAdminRpcName('/api/rpc/'), '');
  assert.equal(policy.normalizeAdminRpcName('/api/rpc/../../admin_login'), '');
  assert.equal(policy.normalizeAdminRpcName('/api/rpc/a%2Fadmin_login'), '');
  assert.equal(policy.normalizeAdminRpcName('/api/rpc/foo\\\\bar'), '');
  assert.equal(policy.normalizeAdminRpcName('/other/digiy_admin_pay_abos_dashboard'), '');
});

test('only the audited five RPC names are reachable and only by owner', async () => {
  const policy = await policyPromise;
  const names = [
    'digiy_admin_pay_abos_dashboard',
    'digiy_admin_pay_abos_dashboard_v2',
    'digiy_pay_admin_list_public_proofs',
    'digiy_pay_public_proof_validate',
    'digiy_hub_publish_partner',
  ];
  for (const name of names) {
    assert.equal(policy.prepareAdminRpc(name, {}, { role: 'owner', adminId: 'test-token' }).ok, true);
    assert.equal(policy.prepareAdminRpc(name, {}, { role: 'OPS', adminId: 'test-token' }).error, 'admin_role_required');
  }
  assert.equal(policy.prepareAdminRpc('admin_login', {}, { role: 'owner', adminId: 'test-token' }).error, 'rpc_not_allowed');
});

test('dashboard RPCs do not forward a browser-selected database token', async () => {
  const policy = await policyPromise;
  const good = policy.prepareAdminRpc('digiy_admin_pay_abos_dashboard_v2', { payload: {} }, { role: 'owner', adminId: 'server-token' });
  assert.equal(good.ok, true);
  assert.deepEqual(good.args, { payload: {} });

  const forged = policy.prepareAdminRpc('digiy_admin_pay_abos_dashboard_v2', { payload: {}, p_token: 'attacker-token' }, { role: 'owner', adminId: 'server-token' });
  assert.equal(forged.error, 'unexpected_rpc_argument');
});

test('token directive is stripped and mismatched directives are rejected', async () => {
  const policy = await policyPromise;
  const good = policy.prepareAdminRpc('digiy_pay_admin_list_public_proofs', { p_limit: 20, inject_token: false }, { role: 'owner' });
  assert.equal(good.ok, true);
  assert.deepEqual(good.args, { p_limit: 20 });
  const bad = policy.prepareAdminRpc('digiy_pay_admin_list_public_proofs', { inject_token: true }, { role: 'owner' });
  assert.equal(bad.error, 'rpc_token_policy_mismatch');
});

test('invalid bodies and unexpected p_token are rejected', async () => {
  const policy = await policyPromise;
  assert.equal(policy.prepareAdminRpc('digiy_hub_publish_partner', null, { role: 'owner' }).error, 'invalid_rpc_arguments');
  assert.equal(policy.prepareAdminRpc('digiy_hub_publish_partner', [], { role: 'owner' }).error, 'invalid_rpc_arguments');
  assert.equal(policy.prepareAdminRpc('digiy_hub_publish_partner', { p_token: 'x' }, { role: 'owner' }).error, 'unexpected_rpc_argument');
});

test('held SQL resolves owner role from active operator registry before falling back to PIN role', () => {
  assert.match(sqlCandidate, /coalesce\(op\.role, v_pin_row\.role, 'OPS'\)/);
  assert.match(sqlCandidate, /o\.user_id = da\.user_id/);
  assert.match(sqlCandidate, /o\.is_active = true/);
});

test('held SQL revokes public execution only for the five identified admin functions', () => {
  assert.match(sqlCandidate, /REVOKE EXECUTE ON FUNCTION public\.admin_login\(text, text, text\)/);
  assert.match(sqlCandidate, /REVOKE EXECUTE ON FUNCTION public\.digiy_admin_pay_abos_dashboard\(text\)/);
  assert.match(sqlCandidate, /REVOKE EXECUTE ON FUNCTION public\.digiy_admin_pay_abos_dashboard_v2\(jsonb, text\)/);
  assert.match(sqlCandidate, /REVOKE EXECUTE ON FUNCTION public\.digiy_cockpit_list_pending_payments\(\)/);
  assert.ok(sqlCandidate.includes("REVOKE EXECUTE ON FUNCTION public.digiy_admin_activate_reseau_digiy(text, text, text, integer, text, text, integer, text)"));
  assert.equal((sqlCandidate.match(/REVOKE EXECUTE ON FUNCTION/g) || []).length, 5);
  assert.match(sqlCandidate, /DO NOT APPLY until the isolated ADMIN backend is deployed/);
  assert.match(sqlCandidate, /GRANT EXECUTE ON FUNCTION public\.admin_login\(text, text, text\)\s+TO service_role/);
});
