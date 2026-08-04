/**
 * Interactive UI Bridge — bridges pi extension_ui_request events
 * to platform-native interactive prompts (inline keyboards, etc.)
 *
 * Protocol (from pi RPC docs):
 *   Pi emits extension_ui_request on stdout when extensions call
 *   ctx.ui.select(), ctx.ui.confirm(), ctx.ui.input(), etc.
 *   The gateway displays these to the user and sends
 *   extension_ui_response back on pi's stdin.
 */
import type { BaseAdapter } from "./adapters/base.js";
export interface InteractiveUiRequest {
    type: "extension_ui_request";
    id: string;
    method: "select" | "confirm" | "input" | "editor" | "notify" | "setStatus" | "setWidget" | "setTitle" | "set_editor_text";
    title: string;
    message?: string;
    options?: string[];
    placeholder?: string;
    prefill?: string;
    notifyType?: "info" | "warning" | "error";
    timeout?: number;
}
/** Platform-agnostic description of an interactive prompt. */
export interface InteractivePrompt {
    requestId: string;
    method: InteractiveUiRequest["method"];
    title: string;
    message?: string;
    options?: string[];
    placeholder?: string;
    prefill?: string;
    notifyType?: "info" | "warning" | "error";
}
/** User's response to an interactive prompt. */
export interface InteractiveResponse {
    requestId: string;
    value?: string;
    confirmed?: boolean;
    cancelled?: boolean;
}
export interface ActiveChannel {
    platform: string;
    channelId: string;
}
/** Set by index.ts — called after a select/confirm response is sent to pi */
export declare let streamRedirectHandler: (() => void) | null;
export declare function setStreamRedirectHandler(fn: (() => void) | null): void;
/** Set by index.ts — called immediately when an extension_ui_request
 * arrives on stdout, to flush full accumulated text into the placeholder
 * before the user sees the interactive prompt. */
export declare let flushHandler: (() => void) | null;
export declare function setFlushHandler(fn: (() => void) | null): void;
export declare function setStdinWriter(fn: (line: string) => void): void;
export declare function setActiveChannel(ch: ActiveChannel | null): void;
export declare function getActiveChannel(): ActiveChannel | null;
/**
 * Handle an extension_ui_request event from pi's stdout.
 * Called from the RPC stdout handler in index.ts.
 */
export declare function handleExtensionUiRequest(msg: InteractiveUiRequest, adapter: BaseAdapter): Promise<void>;
/**
 * Handle a user's response to an interactive prompt.
 * Called by adapters when the user clicks a button or replies.
 *
 * If requestId is empty, looks up the most recent pending request
 * for the active channel (used for ForceReply responses on Telegram).
 */
export declare function handleInteractiveResponse(response: InteractiveResponse): void;
/**
 * Clean up all pending interactive prompts.
 * Called on agent_end or when the active channel changes.
 */
export declare function cleanupPendingUiRequests(): void;
