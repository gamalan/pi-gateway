/**
 * Platform Adapter Base - Interface for Hermes-style platform adapters
 */
/**
 * Abstract base class for adapters
 */
export class BaseAdapter {
    callbacks = null;
    running = false;
    async initialize() {
        // Override in subclass
    }
    async start(callbacks) {
        this.callbacks = callbacks;
        this.running = true;
    }
    async stop() {
        this.running = false;
        this.callbacks = null;
    }
    /** Clean up interactive elements (remove buttons, etc.). No-op by default. */
    async cleanupInteractive(_channelId, _messageId) {
        // Default: nothing to clean up
    }
    /**
     * Default interactive prompt — sends as text with instructions.
     * Override in platform-specific adapters for native interactive UI.
     */
    async sendInteractive(channelId, prompt) {
        const text = formatGenericPrompt(prompt);
        // Skip empty notifications (e.g. widget/status clears with no content)
        if (!text) {
            return { messageId: "0" };
        }
        const messageId = await this.sendMessage(channelId, text);
        return { messageId };
    }
    emitMessage(message) {
        if (this.callbacks?.onMessage) {
            return this.callbacks.onMessage(message).catch((err) => {
                // Log but don't crash the adapter loop
                console.error(`[${this.platform}] Error in onMessage callback:`, err);
            });
        }
        return Promise.resolve();
    }
    generateMessageId() {
        return `${this.platform}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }
}
// ── Generic interactive prompt formatter (fallback for non-interactive platforms) ─┐
function formatGenericPrompt(prompt) {
    switch (prompt.method) {
        case "select": {
            const options = prompt.options || [];
            const numbered = options.map((opt, i) => `${i + 1}. ${opt}`).join("\n");
            return `**${prompt.title}**\n\n${numbered}\n\n_Reply with the number of your choice._`;
        }
        case "confirm": {
            const msg = prompt.message ? `\n\n_${prompt.message}_` : "";
            return `**${prompt.title}**${msg}\n\n_Reply yes or no._`;
        }
        case "input":
        case "editor": {
            const hint = prompt.placeholder ? `\n\n_(${prompt.placeholder})_` : "";
            const pre = prompt.prefill
                ? `\n\n\`\`\`\n${prompt.prefill}\n\`\`\`\n\n_Reply with your ${prompt.method === "editor" ? "changes" : "input"}._`
                : `\n\n_Reply with your ${prompt.method === "editor" ? "text" : "input"}._`;
            return `**${prompt.title}**${hint}${pre}`;
        }
        case "notify":
        case "setStatus":
        case "setWidget":
        case "setTitle":
        case "set_editor_text": {
            const text = prompt.message || prompt.title;
            // Skip if pi clears a widget/status with no content (e.g. setWidget(name, undefined))
            if (!text) {
                return "";
            }
            const icon = prompt.notifyType === "warning"
                ? "⚠️"
                : prompt.notifyType === "error"
                    ? "❌"
                    : "ℹ️";
            return `${icon} ${text}`;
        }
        default: {
            console.warn(`[base] Unknown interactive method "${prompt.method}", falling back to plain text`);
            return `**${prompt.title}**${prompt.message ? `\n\n_${prompt.message}_` : ""}\n\n_Reply with your response._`;
        }
    }
}
//# sourceMappingURL=base.js.map