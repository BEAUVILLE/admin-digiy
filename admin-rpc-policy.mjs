// Shared ADMIN RPC policy — Node.js tests + Deno backend.
export const ADMIN_RPC_ALLOWLIST = Object.freeze({
  digiy_admin_pay_abos_dashboard: { injectAdminToken: false, roles: ["owner"] },
  digiy_admin_pay_abos_dashboard_v2: { injectAdminToken: false, roles: ["owner"] },
  digiy_pay_admin_list_public_proofs: { injectAdminToken: false, roles: ["owner"] },
  digiy_pay_public_proof_validate: { injectAdminToken: false, roles: ["owner"] },
  digiy_hub_publish_partner: { injectAdminToken: false, roles: ["owner"] },
});

export function normalizeAdminRpcName(pathname) {
  const prefix = "/api/rpc/";
  if (typeof pathname !== "string" || !pathname.startsWith(prefix)) return "";
  const name = pathname.slice(prefix.length).trim();
  if (!name || name.includes("/") || name.includes("\\\\") || name.includes("%")) return "";
  return name;
}

export function prepareAdminRpc(rpcName, body, session) {
  const policy = ADMIN_RPC_ALLOWLIST[rpcName];
  if (!policy) return { ok: false, status: 403, error: "rpc_not_allowed" };

  const role = String(session?.role || "").trim().toLowerCase();
  if (!policy.roles.includes(role)) {
    return { ok: false, status: 403, error: "admin_role_required" };
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, status: 400, error: "invalid_rpc_arguments" };
  }

  const args = { ...body };
  const tokenDirective = args.inject_token;
  delete args.inject_token;

  if (tokenDirective !== undefined && tokenDirective !== policy.injectAdminToken) {
    return { ok: false, status: 400, error: "rpc_token_policy_mismatch" };
  }

  if (policy.injectAdminToken) {
    if (!session?.adminId) return { ok: false, status: 401, error: "missing_admin_token" };
    args.p_token = session.adminId;
  } else if (Object.prototype.hasOwnProperty.call(args, "p_token")) {
    return { ok: false, status: 400, error: "unexpected_rpc_argument" };
  }

  return { ok: true, args };
}
