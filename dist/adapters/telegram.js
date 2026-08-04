/**
 * Telegram Adapter - Hermes-style Telegram platform adapter
 *
 * Features:
 * - Polling and webhook modes
 * - DM and group chat support
 * - Inline queries
 * - Callback buttons
 */
import { BaseAdapter, } from "./base.js";
import { logger } from "../logger.js";
export class TelegramAdapter extends BaseAdapter {
    platform = "telegram";
    config;
    offset = 0;
    pollingActive = false;
    connected = false;
    constructor(config) {
        super();
        this.config = {
            enabled: true,
            platform: "telegram",
            ...config,
        };
    }
    async initialize() {
        // Test bot token
        const response = await this.apiRequest("/getMe");
        const data = (await response.json());
        if (!response.ok || !data.ok) {
            throw new Error(`Telegram auth failed: ${response.status}`);
        }
        logger.info(`[Telegram] Bot initialized: @${data.result?.username}`);
        // Set webhook if URL configured; otherwise long polling is used
        if (this.config.webhookUrl) {
            await this.apiRequest("/setWebhook", {
                method: "POST",
                body: JSON.stringify({
                    url: this.config.webhookUrl,
                    ...(this.config.webhookSecret
                        ? { secret_token: this.config.webhookSecret }
                        : {}),
                }),
            });
            logger.info(`[Telegram] Webhook set → ${this.config.webhookUrl}`);
        }
        else {
            logger.info("[Telegram] No webhookUrl — will use long polling");
        }
    }
    async apiRequest(endpoint, options = {}) {
        const url = `https://api.telegram.org/bot${this.config.token}${endpoint}`;
        return fetch(url, {
            ...options,
            signal: AbortSignal.timeout(35_000), // slightly above Telegram's 30s long-poll
            headers: {
                "Content-Type": "application/json",
                Connection: "close", // prevent stale undici connections
                ...options.headers,
            },
        });
    }
    async start(callbacks) {
        await super.start(callbacks);
        if (!this.config.webhookUrl) {
            // Long polling — keep a persistent connection and receive messages near-real-time
            this.startLongPolling();
        }
        // Webhook mode: gateway's HTTP server calls handleWebhookUpdate() on each POST
    }
    /**
     * Long polling via getUpdates.
     *
     * Telegram holds the connection open (up to `timeout` seconds) and
     * returns immediately when a message arrives. This is NOT interval-
     * based polling — it is near-real-time, similar to a persistent
     * connection. Used as a fallback when no webhookUrl is configured.
     */
    startLongPolling() {
        this.connected = true;
        this.pollingActive = true;
        this.longPoll();
    }
    async longPoll() {
        let backoff = 1000; // start at 1s, max ~30s
        while (this.pollingActive) {
            try {
                const response = await this.apiRequest("/getUpdates", {
                    method: "POST",
                    body: JSON.stringify({
                        offset: this.offset,
                        timeout: 30, // Telegram long-poll timeout (seconds)
                    }),
                });
                // Reset backoff on successful connection
                backoff = 1000;
                if (!response.ok) {
                    logger.error(`[Telegram] Poll HTTP ${response.status}`);
                    await this.sleep(5000);
                    continue;
                }
                const data = (await response.json());
                if (data.ok && data.result && data.result.length > 0) {
                    for (const update of data.result) {
                        // Fire-and-forget: do NOT await — msg processing blocks up to 5 min
                        // while waiting for agent_end. If we await, no new /getUpdates
                        // requests can be made, and callback queries get buffered by Telegram.
                        this.handleUpdate(update).catch((err) => {
                            logger.error(`[Telegram] Error handling update: ${err.message || err}`);
                        });
                        this.offset = update.update_id + 1;
                    }
                }
            }
            catch (err) {
                // Transient network errors are expected on long-lived connections
                logger.warn(`[Telegram] Poll retry in ${Math.round(backoff / 1000)}s — ${err.message || err}`);
                await this.sleep(backoff);
                backoff = Math.min(backoff * 2, 30_000);
            }
        }
    }
    async handleUpdate(update) {
        // Handle messages
        if (update.message || update.edited_message) {
            const msg = update.message || update.edited_message;
            // Check if this is a ForceReply response (reply to an interactive prompt)
            if (msg.reply_to_message?.reply_markup?.force_reply &&
                this.callbacks?.onInteractiveResponse) {
                const content = msg.text || msg.caption || "";
                if (content) {
                    // Generate a requestId — we don't have the original ID
                    // from the message text, so we use a correlation approach.
                    // The ForceReply message was sent for the current active prompt.
                    // We just forward it; interactive.ts will correlate.
                    this.callbacks.onInteractiveResponse({
                        requestId: "", // filled by interactive.ts via activeChannel
                        value: content,
                    });
                    return;
                }
            }
            // Check if chat is allowed
            if (this.config.allowedChats &&
                !this.config.allowedChats.includes(String(msg.chat.id))) {
                return;
            }
            // Check if username is required
            if (this.config.requireUsername && !msg.from?.username) {
                // Could send "Please set a username" message here
                return;
            }
            const content = msg.text || msg.caption || "";
            // Skip empty messages
            if (!content)
                return;
            const message = {
                id: this.generateMessageId(),
                platform: "telegram",
                channelId: String(msg.chat.id),
                userId: String(msg.from?.id || 0),
                content,
                timestamp: msg.date * 1000,
                metadata: {
                    username: msg.from?.username,
                    firstName: msg.from?.first_name,
                    chatType: msg.chat.type,
                    chatTitle: msg.chat.title,
                    isEdited: !!update.edited_message,
                },
            };
            await this.emitMessage(message);
        }
        // Handle callback queries (button presses)
        if (update.callback_query) {
            const query = update.callback_query;
            const data = query.data || "";
            logger.info(`[Telegram] Callback query received: ${data}`);
            // Route interactive UI callbacks (buttons from sendInteractive)
            // Formats:
            //   ui:s:requestId:optionLabel  → select (value = label)
            //   ui:c:requestId:1|0          → confirm (confirmed = boolean)
            //   ui:requestId:value          → legacy fallback
            if (data.startsWith("ui:") && this.callbacks?.onInteractiveResponse) {
                const parts = data.split(":");
                logger.info(`[Telegram] Routing interactive callback: parts=${JSON.stringify(parts)}`);
                if (parts[1] === "s" || parts[1] === "c") {
                    // New format: ui:s:requestId:... or ui:c:requestId:...
                    const methodType = parts[1];
                    const requestId = parts[2];
                    const rawValue = parts.slice(3).join(":");
                    logger.info(`[Telegram] Interactive callback — method=${methodType}, requestId=${requestId.slice(0, 8)}…, rawValue=${rawValue}`);
                    if (methodType === "c") {
                        // Confirm: rawValue is "1" (yes) or "0" (no)
                        this.callbacks.onInteractiveResponse({
                            requestId,
                            confirmed: rawValue === "1",
                        });
                    }
                    else {
                        // Select: rawValue is the option index
                        this.callbacks.onInteractiveResponse({
                            requestId,
                            value: rawValue,
                        });
                    }
                }
                else {
                    // Legacy format: ui:requestId:value
                    const requestId = parts[1];
                    const rawValue = parts.slice(2).join(":");
                    this.callbacks.onInteractiveResponse({
                        requestId,
                        value: rawValue,
                    });
                }
                // Answer callback to dismiss loading spinner
                await this.apiRequest("/answerCallbackQuery", {
                    method: "POST",
                    body: JSON.stringify({ callback_query_id: query.id }),
                });
                // Remove inline keyboard so the user can't click again
                if (query.message) {
                    this.apiRequest("/editMessageReplyMarkup", {
                        method: "POST",
                        body: JSON.stringify({
                            chat_id: query.message.chat.id,
                            message_id: query.message.message_id,
                        }),
                    }).catch(() => {
                        // Ignore — message may have been deleted
                    });
                }
                return;
            }
            const message = {
                id: this.generateMessageId(),
                platform: "telegram",
                channelId: String(query.message?.chat.id || query.from.id),
                userId: String(query.from.id),
                content: `Callback: ${query.data}`,
                timestamp: query.message?.date ? query.message.date * 1000 : Date.now(),
                metadata: {
                    callbackId: query.id,
                    callbackData: query.data,
                    username: query.from.username,
                },
            };
            await this.emitMessage(message);
            // Answer callback to remove loading state
            await this.apiRequest("/answerCallbackQuery", {
                method: "POST",
                body: JSON.stringify({ callback_query_id: query.id }),
            });
        }
    }
    sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
    async stop() {
        this.connected = false;
        this.pollingActive = false;
        await super.stop();
    }
    async sendMessage(channelId, content) {
        const response = await this.apiRequest("/sendMessage", {
            method: "POST",
            body: JSON.stringify({
                chat_id: channelId,
                text: content,
                parse_mode: "HTML",
            }),
        });
        const data = (await response.json());
        if (!data.ok) {
            throw new Error(`Failed to send message: ${JSON.stringify(data)}`);
        }
        return String(data.result?.message_id || 0);
    }
    async sendPhoto(channelId, photoUrl, caption) {
        const response = await this.apiRequest("/sendPhoto", {
            method: "POST",
            body: JSON.stringify({
                chat_id: channelId,
                photo: photoUrl,
                caption,
                parse_mode: "HTML",
            }),
        });
        const data = (await response.json());
        if (!data.ok) {
            throw new Error(`Failed to send photo: ${JSON.stringify(data)}`);
        }
        return String(data.result?.message_id || 0);
    }
    async sendButtons(channelId, text, buttons) {
        const replyMarkup = {
            inline_keyboard: buttons.map((row) => row.map((btn) => ({ text: btn.text, callback_data: btn.data }))),
        };
        const response = await this.apiRequest("/sendMessage", {
            method: "POST",
            body: JSON.stringify({
                chat_id: channelId,
                text,
                parse_mode: "HTML",
                reply_markup: replyMarkup,
            }),
        });
        const data = (await response.json());
        if (!data.ok) {
            throw new Error(`Failed to send buttons: ${JSON.stringify(data)}`);
        }
        return String(data.result?.message_id || 0);
    }
    /** Send an interactive prompt with native Telegram UI. */
    async sendInteractive(channelId, prompt) {
        switch (prompt.method) {
            case "select": {
                const options = prompt.options || [];
                if (options.length === 0) {
                    // No options to display — fall back to a plain message
                    const messageId = await this.sendMessage(channelId, `<b>${escapeHtml(prompt.title)}</b>`);
                    return { messageId };
                }
                const buttons = options.map((opt, i) => [
                    {
                        text: opt,
                        data: `ui:s:${prompt.requestId}:${i}`,
                    },
                ]);
                const messageId = await this.sendButtons(channelId, `<b>${escapeHtml(prompt.title)}</b>`, buttons);
                return { messageId };
            }
            case "confirm": {
                const text = prompt.message
                    ? `<b>${escapeHtml(prompt.title)}</b>\n\n<i>${escapeHtml(prompt.message)}</i>`
                    : `<b>${escapeHtml(prompt.title)}</b>`;
                const buttons = [
                    [
                        { text: "✅ Yes", data: `ui:c:${prompt.requestId}:1` },
                        { text: "❌ No", data: `ui:c:${prompt.requestId}:0` },
                    ],
                ];
                const messageId = await this.sendButtons(channelId, text, buttons);
                return { messageId };
            }
            case "input":
            case "editor": {
                const hint = prompt.placeholder
                    ? `\n<i>${escapeHtml(prompt.placeholder)}</i>`
                    : "";
                const prefill = prompt.prefill
                    ? `\n\n<pre>${escapeHtml(prompt.prefill)}</pre>`
                    : "";
                const text = `<b>${escapeHtml(prompt.title)}</b>${hint}${prefill}\n\n` +
                    `<i>Reply to this message with your ${prompt.method === "editor" ? "text" : "input"}.</i>`;
                const response = await this.apiRequest("/sendMessage", {
                    method: "POST",
                    body: JSON.stringify({
                        chat_id: channelId,
                        text,
                        parse_mode: "HTML",
                        reply_markup: { force_reply: true },
                    }),
                });
                const data = (await response.json());
                if (!data.ok) {
                    throw new Error(`Failed to send ForceReply: ${JSON.stringify(data)}`);
                }
                return { messageId: String(data.result?.message_id || 0) };
            }
            case "notify":
            case "setStatus":
            case "setWidget":
            case "setTitle":
            case "set_editor_text": {
                const text = prompt.message || prompt.title;
                // Skip if pi clears a widget/status with no content (e.g. setWidget(name, undefined))
                if (!text) {
                    return { messageId: "0" };
                }
                const icon = prompt.notifyType === "warning"
                    ? "⚠️"
                    : prompt.notifyType === "error"
                        ? "❌"
                        : "ℹ️";
                const messageId = await this.sendMessage(channelId, `${icon} ${text}`);
                return { messageId };
            }
            default: {
                logger.warn(`[telegram] Unknown interactive method "${prompt.method}", falling back to text`);
                return super.sendInteractive(channelId, prompt);
            }
        }
    }
    async editMessage(channelId, messageId, content) {
        await this.apiRequest("/editMessageText", {
            method: "POST",
            body: JSON.stringify({
                chat_id: channelId,
                message_id: parseInt(messageId),
                text: content,
                parse_mode: "HTML",
            }),
        });
    }
    async deleteMessage(channelId, messageId) {
        await this.apiRequest("/deleteMessage", {
            method: "POST",
            body: JSON.stringify({
                chat_id: channelId,
                message_id: parseInt(messageId),
            }),
        });
    }
    /** Remove inline keyboard from a message. */
    async cleanupInteractive(channelId, messageId) {
        await this.apiRequest("/editMessageReplyMarkup", {
            method: "POST",
            body: JSON.stringify({
                chat_id: channelId,
                message_id: parseInt(messageId),
            }),
        });
    }
    async setTyping(channelId, isTyping) {
        const action = isTyping ? "typing" : "cancel";
        await this.apiRequest("/sendChatAction", {
            method: "POST",
            body: JSON.stringify({
                chat_id: channelId,
                action,
            }),
        });
    }
    async getStatus() {
        return { connected: this.connected };
    }
    async getMe() {
        const response = await this.apiRequest("/getMe");
        const data = (await response.json());
        return data.result;
    }
    // Handle webhook update (called from HTTP handler)
    async handleWebhookUpdate(update) {
        if (this.config.webhookSecret) {
            // Verify secret here
        }
        await this.handleUpdate(update);
    }
}
// ── Helpers ─────────────────────────────────────────────────────────────────┐
function escapeHtml(text) {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}
//# sourceMappingURL=telegram.js.map