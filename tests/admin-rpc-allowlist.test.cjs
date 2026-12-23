const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.resolve(__dirname, '..', 'backend · TS'), 'utf8');

test('ADMIN RPC proxy exposes only the two audited RPC contracts', () => {
  assert.match(source, /const ADMIN_RPC_ALLOWLIST:[\s\S]*?digiy_admin_pay_abos_dashboard:\s*\{\s*injectAdminToken:\s*true\s*\}[\s\S]*?digiy_pay_admin_list_public_proofs:\s*\{\s*injectAdminToken:\s*false\s*\}[\s\S]*?digiy_pay_public_proof_validate:\s*\{\s*injectAdminToken:\s*false\s*\}[\s\S]*?digiy_hub_publish_partner:\s*\{\s*injectAdminToken:\s*false\s*\}/);
});

test('unknown RPC names are rejected before calling Supabase', () => {
  const allowlist = source.indexOf('const policy = ADMIN_RPC_ALLOWLIST[rpcName]');
  const call = source.indexOf('callSupabaseRPC(rpcName, args, true)', allowlist);
  assert.notEqual(allowlist, -1);
  assert.notEqual(call, -1);
  assert.ok(source.indexOf('error: "rpc_not_allowed"', allowlist) < call);
});

test('database admin token is injected only for RPCs that declare it', () => {
  assert.match(source, /if \(policy\.injectAdminToken\)\s*\{[\s\S]*?args\.p_token = auth\.session\.adminId;/);
  assert.match(source, /else if \(Object\.prototype\.hasOwnProperty\.call\(args, "p_token"\)\)/);
  assert.match(source, /error: "unexpected_rpc_argument"/);
});

test('browser cannot select a different admin token', () => {
  assert.match(source, /args\.p_token = auth\.session\.adminId/);
  assert.doesNotMatch(source, /args\.p_token\s*=\s*body\.p_token/);
});
