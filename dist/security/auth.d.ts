/**
 * Security Layer - Hermes-style allowlists and DM pairing
 *
 * Features:
 * - Per-platform user allowlists
 * - DM pairing flow with one-time codes
 * - Rate limiting
 * - Token authentication for gateway access
 */
import Database from "better-sqlite3";
export type Platform = "discord" | "telegram" | "slack" | "whatsapp" | "signal" | "sms" | "email" | "matrix" | "web" | "websocket";
interface AllowlistEntry {
    platform: Platform;
    userId: string;
    addedAt: number;
    note?: string;
}
interface AdminEntry {
    platform: Platform | "*";
    userId: string;
    addedAt: number;
    note?: string;
}
/**
 * Initialize security database
 */
export declare function initSecurityStore(): Database.Database;
/**
 * Generate pairing code
 */
export declare function generatePairingCode(platform: Platform, userId: string): string;
/**
 * Approve pairing code
 */
export declare function approvePairingCode(code: string): boolean;
/**
 * List pending pairing codes
 */
export declare function listPendingPairingCodes(): Array<{
    code: string;
    platform: Platform;
    userId: string;
    createdAt: number;
    expiresIn: number;
}>;
/**
 * Revoke user access
 */
export declare function revokeUserAccess(platform: Platform, userId: string): boolean;
/**
 * Check if user is allowed
 */
export declare function isUserAllowed(platform: Platform, userId: string): boolean;
/**
 * Add user to allowlist
 */
export declare function addToAllowlist(platform: Platform, userId: string, note?: string): void;
/**
 * List allowlisted users
 */
export declare function listAllowlistedUsers(platform?: Platform): AllowlistEntry[];
/**
 * Rate limiting
 */
export declare function checkRateLimit(identifier: string, maxRequests?: number, windowMs?: number): boolean;
/**
 * Clean up expired pairing codes
 */
export declare function cleanupExpiredCodes(): number;
export interface SecurityConfig {
    allowAll: boolean;
    requirePairing: boolean;
    allowedUids: Record<string, string[]>;
    adminUids: Record<string, string[]>;
    rateLimit: {
        maxRequests: number;
        windowMs: number;
    };
}
/**
 * Check if a user has admin privileges.
 * Looks at both DB admins table and config adminUids.
 */
export declare function isAdmin(platform: Platform | string, userId: string): boolean;
/** Add a user as admin. Platform "*" means admin on all platforms. */
export declare function addAdmin(platform: Platform | "*", userId: string, note?: string): void;
/** Remove admin privileges from a user. Returns true if removed. */
export declare function removeAdmin(platform: Platform | "*", userId: string): boolean;
/** List all admin entries. */
export declare function listAdmins(): AdminEntry[];
export {};
