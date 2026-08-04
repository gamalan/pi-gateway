/**
 * Tool Policy System — per-user/per-platform tool access control
 *
 * Architecture:
 * - Hardcoded DEFAULT_POLICIES provide a secure baseline
 * - Explicit policies (stored in DB) override defaults with
 *   specificity-based resolution: user-specific > platform-specific > global
 * - Ties are broken deny-first (secure by default)
 *
 * Enforcement:
 * - The policy guard is prepended to every forwarded message as a
 *   system directive. pi evaluates it as part of the prompt context.
 *   This is NOT a cryptographic security boundary — a sufficiently
 *   determined prompt-injection attacker can bypass it. For a
 *   hardened boundary, pi itself would need native tool restrictions
 *   at the RPC level.
 */
export interface ToolPolicy {
    id?: number;
    /** null = all platforms */
    platform: string | null;
    /** null = all users on the platform */
    userId: string | null;
    /** exact name or glob (e.g. "bash", "gateway_*") */
    toolName: string;
    action: "allow" | "deny";
    /** higher = more important within same specificity tier */
    priority: number;
    createdAt?: number;
    note?: string;
}
export interface EffectivePolicy {
    allowed: string[];
    denied: string[];
    explicitPolicies: ToolPolicy[];
}
/** Upsert a policy. Matching is by (platform, user_id, tool_name) tuple. */
export declare function setToolPolicy(policy: ToolPolicy): void;
/** Remove a policy by its database id. Returns true if something was deleted. */
export declare function removeToolPolicy(id: number): boolean;
/** List explicit policies, optionally filtered by platform / userId. */
export declare function listToolPolicies(platform?: string, userId?: string): ToolPolicy[];
/** Delete all explicit policies (revert to defaults only). */
export declare function resetToolPolicies(): void;
/**
 * Determine whether `toolName` is allowed for a specific platform+user.
 *
 * Resolution order (highest wins):
 *   1. Specificity: user-specific > platform-specific > global (null,null)
 *   2. Priority: higher numeric priority wins within same specificity
 *   3. Tiebreaker: deny beats allow (secure by default)
 *
 * If no policy matches the tool name at all, the tool is DENIED.
 */
export declare function isToolAllowed(platform: string, userId: string, toolName: string): boolean;
/** Return the effective allow / deny lists for a platform+user. */
export declare function getEffectivePolicySummary(_platform: string, _userId: string): EffectivePolicy;
/**
 * Build a system-directive guard that is prepended to every external
 * message before it reaches pi.
 *
 * The guard tells pi which tools it may or may not use when responding
 * to this specific external user. It is enforced at the prompt level
 * — see the caveat in the module header about prompt-injection.
 */
export declare function buildPolicyGuard(platform: string, userId: string): string;
