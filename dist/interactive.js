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
import { logger } from "./logger.js";
const pendingUiRequests = new Map();
/** The channel that triggered the current prompt being processed by pi. */
let activeChannel = null;
/** Callback to write to pi's stdin. Set by index.ts */
let writeToStdin = null;
/** Set by index.ts — called after a select/confirm response is sent to pi */
export let streamRedirectHandler = null;
export function setStreamRedirectHandler(fn) {
    streamRedirectHandler = fn;
}
/** Set by index.ts — called immediately when an extension_ui_request
 * arrives on stdout, to flush full accumulated text into the placeholder
 * before the user sees the interactive prompt. */
export let flushHandler = null;
export function setFlushHandler(fn) {
    flushHandler = fn;
}
// ── Public API ──────────────────────────────────────────────────────────────
export function setStdinWriter(fn) {
    writeToStdin = fn;
}
export function setActiveChannel(ch) {
    activeChannel = ch;
}
export function getActiveChannel() {
    return activeChannel;
}
/**
 * Handle an extension_ui_request event from pi's stdout.
 * Called from the RPC stdout handler in index.ts.
 */
export async function handleExtensionUiRequest(msg, adapter) {
    if (!activeChannel) {
        logger.warn("[interactive] No active channel — cannot route UI request");
        return;
    }
    const prompt = {
        requestId: msg.id,
        method: msg.method,
        title: msg.title,
        message: msg.message,
        options: msg.options,
        placeholder: msg.placeholder,
        prefill: msg.prefill,
        notifyType: msg.notifyType,
    };
    // Fire-and-forget methods — display but don't track for response
    const fireAndForget = new Set([
        "notify",
        "setStatus",
        "setWidget",
        "setTitle",
        "set_editor_text",
    ]);
    if (fireAndForget.has(msg.method)) {
        try {
            await adapter.sendInteractive(activeChannel.channelId, prompt);
        }
        catch (err) {
            logger.error(`[interactive] Failed to send ${msg.method}:`, err);
        }
        return;
    }
    // Dialog method — send and track for response
    try {
        const result = await adapter.sendInteractive(activeChannel.channelId, prompt);
        if (!result?.messageId) {
            logger.error(`[interactive] sendInteractive returned no messageId for ${msg.method} — auto-cancelling`);
            sendUiResponse(msg.id, { requestId: msg.id, cancelled: true });
            return;
        }
        pendingUiRequests.set(msg.id, {
            requestId: msg.id,
            platform: activeChannel.platform,
            channelId: activeChannel.channelId,
            messageId: result.messageId,
            adapter,
            options: msg.options,
        });
        logger.info(`[interactive] Sent ${msg.method} prompt ${msg.id.slice(0, 8)}… to ${activeChannel.platform}/${activeChannel.channelId}`);
    }
    catch (err) {
        logger.error("[interactive] Failed to send interactive prompt:", err);
        // Auto-cancel so pi doesn't hang
        sendUiResponse(msg.id, { requestId: msg.id, cancelled: true });
    }
}
/**
 * Handle a user's response to an interactive prompt.
 * Called by adapters when the user clicks a button or replies.
 *
 * If requestId is empty, looks up the most recent pending request
 * for the active channel (used for ForceReply responses on Telegram).
 */
export function handleInteractiveResponse(response) {
    let pending = response.requestId
        ? pendingUiRequests.get(response.requestId)
        : undefined;
    // Fallback for ForceReply: if no requestId, find the most recent
    // pending request for the current active channel.
    if (!pending && activeChannel) {
        for (const [, p] of pendingUiRequests) {
            if (p.platform === activeChannel.platform &&
                p.channelId === activeChannel.channelId) {
                pending = p;
                response.requestId = p.requestId;
                break;
            }
        }
    }
    if (!pending) {
        logger.warn(`[interactive] No pending request for id ${(response.requestId || "(empty)").slice(0, 8)}…`);
        return;
    }
    logger.info(`[interactive] Response for ${response.requestId.slice(0, 8)}…: ${response.value ?? (response.confirmed ? "confirmed" : "?")}${response.cancelled ? " (cancelled)" : ""}`);
    // Resolve index-based select responses back to option text
    // (telegram uses indices in callback_data to stay under the 64-byte limit)
    if (response.value !== undefined && pending.options) {
        const idx = parseInt(response.value, 10);
        if (!isNaN(idx) && idx >= 0 && idx < pending.options.length) {
            response.value = pending.options[idx];
        }
    }
    pendingUiRequests.delete(response.requestId);
    sendUiResponse(response.requestId, response);
    // Redirect subsequent streaming to a new message after select/confirm
    if (streamRedirectHandler &&
        (response.value !== undefined || response.confirmed !== undefined)) {
        streamRedirectHandler();
    }
}
/**
 * Clean up all pending interactive prompts.
 * Called on agent_end or when the active channel changes.
 */
export function cleanupPendingUiRequests() {
    for (const [id, pending] of pendingUiRequests) {
        logger.info(`[interactive] Cleaning up pending request ${id.slice(0, 8)}…`);
        // Try to remove interactive elements from the message
        pending.adapter
            .cleanupInteractive?.(pending.channelId, pending.messageId)
            .catch(() => { });
    }
    pendingUiRequests.clear();
}
// ── Internal ────────────────────────────────────────────────────────────────
function sendUiResponse(requestId, response) {
    const payload = {
        type: "extension_ui_response",
        id: requestId,
    };
    if (response.cancelled) {
        payload.cancelled = true;
    }
    else if (response.confirmed !== undefined) {
        payload.confirmed = response.confirmed;
    }
    else {
        payload.value = response.value ?? "";
    }
    const line = JSON.stringify(payload) + "\n";
    if (writeToStdin) {
        writeToStdin(line);
    }
    else {
        logger.error("[interactive] No stdin writer — cannot send UI response");
    }
}
//# sourceMappingURL=interactive.js.map