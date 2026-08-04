/**
 * Background Task Manager - Hermes-style background session handling
 *
 * Features:
 * - Isolated sessions for background tasks
 * - Result delivery to parent session
 * - Progress notifications
 * - Timeout handling
 */
import Database from "better-sqlite3";
export type BackgroundStatus = "running" | "completed" | "failed" | "timeout" | "delivered";
export interface BackgroundTask {
    id: string;
    sessionId: string;
    parentSessionId: string;
    command: string;
    status: BackgroundStatus;
    progress: number;
    progressMessage?: string;
    result?: unknown;
    error?: string;
    createdAt: number;
    startedAt?: number;
    completedAt?: number;
    deliveredAt?: number;
}
/**
 * Initialize background tasks database
 */
export declare function initBackgroundTasks(): Database.Database;
/**
 * Start a background task
 */
export declare function startBackgroundTask(parentSessionId: string, command: string, onProgress?: (task: BackgroundTask) => void): BackgroundTask;
/**
 * Update task progress
 */
export declare function updateTaskProgress(taskId: string, progress: number, message?: string): void;
/**
 * Complete a task successfully
 */
export declare function completeTask(taskId: string, result: unknown): void;
/**
 * Fail a task
 */
export declare function failTask(taskId: string, error: string): void;
/**
 * Mark task as delivered to user
 */
export declare function markTaskDelivered(taskId: string): void;
/**
 * Get task by ID
 */
export declare function getTask(taskId: string): BackgroundTask | null;
/**
 * Get pending results for parent session
 */
export declare function getPendingResultsForSession(parentSessionId: string): BackgroundTask[];
/**
 * List all tasks
 */
export declare function listTasks(status?: BackgroundStatus): BackgroundTask[];
/**
 * Cancel a running task
 */
export declare function cancelTask(taskId: string): boolean;
/**
 * Clean up old tasks
 */
export declare function cleanupOldTasks(maxAgeMs?: number): number;
