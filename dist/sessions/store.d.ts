/**
 * Session Store - Hermes-style per-chat session management
 *
 * Features:
 * - Per-chat sessions with unique IDs
 * - Reset policies: daily (hour-based) and idle (minutes-based)
 * - Session persistence across restarts
 * - Background session isolation
 */
import Database from "better-sqlite3";
export type ResetPolicy = "daily" | "idle" | "both";
export interface SessionConfig {
    id: string;
    platform: string;
    channelId: string;
    userId: string;
    resetPolicy: ResetPolicy;
    dailyHour: number;
    idleMinutes: number;
    lastActivity: number;
    createdAt: number;
    isBackground: boolean;
    parentSessionId?: string;
}
/**
 * Initialize session database
 */
export declare function initSessionStore(): Database.Database;
/**
 * Generate unique session ID
 */
export declare function generateSessionId(): string;
/**
 * Get or create session for a platform/channel
 */
export declare function getOrCreateSession(platform: string, channelId: string, userId: string, config?: Partial<SessionConfig>): SessionConfig;
/**
 * Create a background session (isolated from parent)
 */
export declare function createBackgroundSession(platform: string, channelId: string, userId: string, parentSessionId?: string): SessionConfig;
/**
 * Update session last activity
 */
export declare function touchSession(sessionId: string): void;
/**
 * Get session by ID
 */
export declare function getSession(sessionId: string): SessionConfig | null;
/**
 * Delete session
 */
export declare function deleteSession(sessionId: string): void;
/**
 * List sessions by platform
 */
export declare function listSessions(platform?: string): SessionConfig[];
/**
 * Clean up stale sessions
 */
export declare function cleanupStaleSessions(): number;
/**
 * Get background sessions for delivery
 */
export declare function getPendingBackgroundResults(): SessionConfig[];
