/**
 * Slack adapter with outbound webhook/Web API support and two-way Socket Mode.
 */
import { WebSocket } from "ws";
import { BaseAdapter, } from "./base.js";
import { logger } from "../logger.js";
const SLACK_ROUTE_SEPARATOR = "|";
const INITIAL_RECONNECT_DELAY_MS = 1_000;
const MAX_RECONNECT_DELAY_MS = 30_000;
/** Preserve a Slack thread in the platform channel id used by gateway sessions. */
export function encodeSlackRoute(channelId, threadTs) {
    return threadTs ? `${channelId}${SLACK_ROUTE_SEPARATOR}${threadTs}` : channelId;
}
/** Split the gateway session route back into Slack API channel/thread fields. */
export function decodeSlackRoute(route) {
    const separatorIndex = route.indexOf(SLACK_ROUTE_SEPARATOR);
    if (separatorIndex < 0)
        return { channelId: route };
    const channelId = route.slice(0, separatorIndex);
    const threadTs = route.slice(separatorIndex + SLACK_ROUTE_SEPARATOR.length);
    return threadTs ? { channelId, threadTs } : { channelId };
}
export function parseSlackConfirmation(content) {
    const normalized = content.trim().toLowerCase();
    if (["y", "yes", "approve", "approved", "confirm", "confirmed"].includes(normalized)) {
        return true;
    }
    if (["n", "no", "deny", "denied", "reject", "rejected"].includes(normalized)) {
        return false;
    }
    return undefined;
}
export function resolveSlackSelection(content, options) {
    const trimmed = content.trim();
    const selectedNumber = Number.parseInt(trimmed, 10);
    if (Number.isInteger(selectedNumber) &&
        selectedNumber >= 1 &&
        selectedNumber <= options.length) {
        return options[selectedNumber - 1];
    }
    return options.find((option) => option.toLowerCase() === trimmed.toLowerCase());
}
export class SlackAdapter extends BaseAdapter {
    platform = "slack";
    config;
    connected = false;
    botUserId;
    socket = null;
    reconnectTimer = null;
    reconnectDelayMs = INITIAL_RECONNECT_DELAY_MS;
    pendingInteractions = new Map();
    constructor(config) {
        super();
        this.config = {
            enabled: true,
            platform: "slack",
            ...config,
        };
    }
    async initialize() {
        if (this.config.appToken && !this.config.botToken) {
            throw new Error("Slack Socket Mode requires botToken as well as appToken");
        }
        if (this.config.botToken) {
            const response = await this.apiRequest("auth.test", { method: "POST" });
            const data = (await response.json());
            if (!data.ok) {
                throw new Error(`Slack auth failed: ${data.error || "unknown error"}`);
            }
            this.botUserId = data.user_id;
            logger.info(`[Slack] Bot initialized for team: ${data.team_id}`);
        }
        else if (this.config.webhookUrl) {
            logger.info("[Slack] Using webhook mode (outbound only)");
        }
        else {
            throw new Error("Slack requires botToken or webhookUrl");
        }
    }
    async apiRequest(endpoint, options = {}) {
        const url = `https://slack.com/api/${endpoint}`;
        return fetch(url, {
            ...options,
            headers: {
                "Content-Type": "application/json; charset=utf-8",
                Authorization: `Bearer ${this.config.botToken}`,
                ...options.headers,
            },
        });
    }
    async start(callbacks) {
        await super.start(callbacks);
        if (!this.config.appToken) {
            this.connected = true;
            logger.info("[Slack] Started in outbound-only mode");
            return;
        }
        try {
            await this.connectSocketMode();
        }
        catch (error) {
            await super.stop();
            throw error;
        }
    }
    async stop() {
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        this.connected = false;
        const socket = this.socket;
        this.socket = null;
        if (socket && socket.readyState < WebSocket.CLOSING) {
            socket.close(1000, "Gateway stopped");
        }
        await super.stop();
    }
    async openSocketModeUrl() {
        const response = await fetch("https://slack.com/api/apps.connections.open", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${this.config.appToken}`,
                "Content-Type": "application/x-www-form-urlencoded",
            },
        });
        const data = (await response.json());
        if (!response.ok || !data.ok || !data.url) {
            throw new Error(`Slack Socket Mode connection failed: ${data.error || response.status}`);
        }
        return data.url;
    }
    async connectSocketMode() {
        const socketUrl = await this.openSocketModeUrl();
        if (!this.running)
            return;
        await new Promise((resolve, reject) => {
            const socket = new WebSocket(socketUrl);
            this.socket = socket;
            let opened = false;
            socket.once("open", () => {
                opened = true;
                this.connected = true;
                this.reconnectDelayMs = INITIAL_RECONNECT_DELAY_MS;
                logger.info("[Slack] Socket Mode connected");
                resolve();
            });
            socket.on("message", (data) => {
                this.handleSocketMessage(socket, data);
            });
            socket.on("error", (error) => {
                logger.error("[Slack] Socket Mode error:", error);
                if (!opened)
                    reject(error);
            });
            socket.once("close", (code, reason) => {
                if (this.socket === socket) {
                    this.socket = null;
                    this.connected = false;
                }
                logger.warn(`[Slack] Socket Mode disconnected (${code}${reason.length ? `: ${reason.toString()}` : ""})`);
                if (!opened)
                    reject(new Error(`Slack Socket Mode closed (${code})`));
                if (this.running)
                    this.scheduleReconnect();
            });
        });
    }
    scheduleReconnect() {
        if (this.reconnectTimer || !this.running)
            return;
        const delay = this.reconnectDelayMs;
        this.reconnectDelayMs = Math.min(this.reconnectDelayMs * 2, MAX_RECONNECT_DELAY_MS);
        logger.info(`[Slack] Reconnecting Socket Mode in ${delay}ms`);
        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.connectSocketMode().catch((error) => {
                logger.error("[Slack] Socket Mode reconnect failed:", error);
                this.scheduleReconnect();
            });
        }, delay);
    }
    handleSocketMessage(socket, raw) {
        let envelope;
        try {
            envelope = JSON.parse(raw.toString());
        }
        catch (error) {
            logger.warn("[Slack] Ignoring invalid Socket Mode payload", error);
            return;
        }
        // Slack requires every envelope to be acknowledged within three seconds.
        if (envelope.envelope_id && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ envelope_id: envelope.envelope_id }));
        }
        if (envelope.type === "disconnect") {
            logger.info(`[Slack] Socket Mode refresh requested: ${envelope.reason || "unknown"}`);
            socket.close(1000, "Slack requested reconnect");
            return;
        }
        if (envelope.type !== "events_api" || !envelope.payload?.event)
            return;
        void this.handleIncomingEvent(envelope.payload.event, envelope.payload.team_id);
    }
    async sendMessage(route, content) {
        const { channelId, threadTs } = decodeSlackRoute(route);
        // Prefer the Web API when available because it supports threads and editing.
        if (this.config.botToken) {
            const response = await this.apiRequest("chat.postMessage", {
                method: "POST",
                body: JSON.stringify({
                    channel: channelId,
                    text: content,
                    ...(threadTs ? { thread_ts: threadTs } : {}),
                }),
            });
            const data = (await response.json());
            if (!data.ok)
                throw new Error(`Slack API error: ${data.error}`);
            return data.ts || String(Date.now());
        }
        if (this.config.webhookUrl) {
            const response = await fetch(this.config.webhookUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    text: content,
                    ...(channelId.startsWith("#") ? { channel: channelId } : {}),
                }),
            });
            if (!response.ok)
                throw new Error(`Slack webhook failed: ${response.status}`);
            return `webhook-${Date.now()}`;
        }
        throw new Error("No Slack credentials configured");
    }
    async sendInteractive(route, prompt) {
        const lines = [`*${prompt.title}*`];
        if (prompt.message)
            lines.push(prompt.message);
        switch (prompt.method) {
            case "confirm":
                lines.push("Reply with `yes` or `no`.");
                break;
            case "select":
                if (prompt.options?.length) {
                    lines.push(prompt.options.map((option, index) => `${index + 1}. ${option}`).join("\n"));
                }
                lines.push("Reply with an option number or its exact text.");
                break;
            case "input":
            case "editor":
                if (prompt.placeholder)
                    lines.push(`_${prompt.placeholder}_`);
                if (prompt.prefill)
                    lines.push(`\`\`\`\n${prompt.prefill}\n\`\`\``);
                lines.push("Reply in this thread with your answer.");
                break;
            default:
                break;
        }
        const messageId = await this.sendMessage(route, lines.filter(Boolean).join("\n\n"));
        if (["confirm", "select", "input", "editor"].includes(prompt.method)) {
            this.pendingInteractions.set(route, {
                requestId: prompt.requestId,
                messageId,
                method: prompt.method,
                options: prompt.options,
            });
        }
        return { messageId };
    }
    async cleanupInteractive(route, messageId) {
        const pending = this.pendingInteractions.get(route);
        if (pending?.messageId === messageId)
            this.pendingInteractions.delete(route);
    }
    async handleInteractiveReply(route, content) {
        const pending = this.pendingInteractions.get(route);
        if (!pending || !this.callbacks?.onInteractiveResponse)
            return false;
        if (pending.method === "confirm") {
            const confirmed = parseSlackConfirmation(content);
            if (confirmed === undefined) {
                await this.sendMessage(route, "Please reply with `yes` or `no`.");
                return true;
            }
            this.pendingInteractions.delete(route);
            this.callbacks.onInteractiveResponse({
                requestId: pending.requestId,
                confirmed,
            });
            return true;
        }
        if (pending.method === "select" && pending.options?.length) {
            const selected = resolveSlackSelection(content, pending.options);
            if (!selected) {
                await this.sendMessage(route, "Please reply with a listed option number or exact text.");
                return true;
            }
            this.pendingInteractions.delete(route);
            this.callbacks.onInteractiveResponse({
                requestId: pending.requestId,
                value: selected,
            });
            return true;
        }
        this.pendingInteractions.delete(route);
        this.callbacks.onInteractiveResponse({
            requestId: pending.requestId,
            value: content,
        });
        return true;
    }
    async postMessage(route, content, blocks) {
        if (!this.config.botToken)
            throw new Error("Bot token required for rich messages");
        const { channelId, threadTs } = decodeSlackRoute(route);
        const response = await this.apiRequest("chat.postMessage", {
            method: "POST",
            body: JSON.stringify({
                channel: channelId,
                text: content,
                ...(blocks ? { blocks } : {}),
                ...(threadTs ? { thread_ts: threadTs } : {}),
            }),
        });
        const data = (await response.json());
        if (!data.ok)
            throw new Error(`Slack API error: ${data.error}`);
        return data.ts || String(Date.now());
    }
    async replyToThread(channelId, threadTs, content) {
        return this.sendMessage(encodeSlackRoute(channelId, threadTs), content);
    }
    async editMessage(route, messageTs, content) {
        if (!this.config.botToken)
            throw new Error("Bot token required for editing");
        const { channelId } = decodeSlackRoute(route);
        const response = await this.apiRequest("chat.update", {
            method: "POST",
            body: JSON.stringify({ channel: channelId, ts: messageTs, text: content }),
        });
        const data = (await response.json());
        if (!data.ok)
            throw new Error(`Slack API error: ${data.error}`);
    }
    async deleteMessage(route, messageTs) {
        if (!this.config.botToken)
            throw new Error("Bot token required for deletion");
        const { channelId } = decodeSlackRoute(route);
        const response = await this.apiRequest("chat.delete", {
            method: "POST",
            body: JSON.stringify({ channel: channelId, ts: messageTs }),
        });
        const data = (await response.json());
        if (!data.ok)
            throw new Error(`Slack API error: ${data.error}`);
    }
    async setTyping(_channelId, _isTyping) {
        // Slack has no bot typing-indicator API. The gateway's placeholder message
        // provides visible progress and is edited as the response streams.
    }
    async getChannelInfo(route) {
        if (!this.config.botToken)
            throw new Error("Bot token required");
        const { channelId } = decodeSlackRoute(route);
        const response = await this.apiRequest("conversations.info", {
            method: "POST",
            body: JSON.stringify({ channel: channelId }),
        });
        const data = (await response.json());
        if (!data.ok || !data.channel)
            return null;
        return {
            id: data.channel.id,
            name: data.channel.name,
            numMembers: data.channel.num_members,
            topic: data.channel.topic?.value || "",
        };
    }
    async listChannels() {
        if (!this.config.botToken)
            throw new Error("Bot token required");
        const response = await this.apiRequest("conversations.list", {
            method: "POST",
            body: JSON.stringify({ types: "public_channel,private_channel" }),
        });
        const data = (await response.json());
        return data.ok ? data.channels || [] : [];
    }
    async getStatus() {
        return { connected: this.connected };
    }
    async handleIncomingEvent(event, teamId) {
        if (event.type !== "message" && event.type !== "app_mention")
            return;
        if (event.subtype ||
            event.bot_id ||
            !event.channel ||
            !event.user ||
            !event.text ||
            event.user === this.botUserId) {
            return;
        }
        const isDirectMessage = event.channel_type === "im";
        const threadTs = isDirectMessage
            ? event.thread_ts
            : event.thread_ts || event.ts;
        const content = this.botUserId
            ? event.text.replaceAll(`<@${this.botUserId}>`, "").trim()
            : event.text.trim();
        if (!content)
            return;
        const route = encodeSlackRoute(event.channel, threadTs);
        if (await this.handleInteractiveReply(route, content))
            return;
        const message = {
            id: event.client_msg_id ||
                event.event_ts ||
                event.ts ||
                this.generateMessageId(),
            platform: "slack",
            channelId: route,
            userId: event.user,
            content,
            timestamp: event.ts ? Number.parseFloat(event.ts) * 1000 : Date.now(),
            metadata: {
                team: event.team || teamId,
                threadTs,
                channelType: event.channel_type,
            },
        };
        await this.emitMessage(message);
    }
}
//# sourceMappingURL=slack.js.map