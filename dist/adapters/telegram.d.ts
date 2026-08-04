/**
 * Telegram Adapter - Hermes-style Telegram platform adapter
 *
 * Features:
 * - Polling and webhook modes
 * - DM and group chat support
 * - Inline queries
 * - Callback buttons
 */
import { BaseAdapter, type PlatformConfig, type InteractivePrompt } from "./base.js";
interface TelegramConfig extends PlatformConfig {
    platform: "telegram";
    token: string;
    /** Public URL Telegram sends updates to (e.g. https://example.com/webhook/telegram).
     *  When set, webhook mode is used. When omitted, long polling is used. */
    webhookUrl?: string;
    webhookSecret?: string;
    allowedChats?: string[];
    requireUsername?: boolean;
}
export type { TelegramConfig };
export declare class TelegramAdapter extends BaseAdapter {
    readonly platform: "telegram";
    config: TelegramConfig;
    private offset;
    private pollingActive;
    private connected;
    constructor(config: TelegramConfig);
    initialize(): Promise<void>;
    private apiRequest;
    start(callbacks: any): Promise<void>;
    /**
     * Long polling via getUpdates.
     *
     * Telegram holds the connection open (up to `timeout` seconds) and
     * returns immediately when a message arrives. This is NOT interval-
     * based polling — it is near-real-time, similar to a persistent
     * connection. Used as a fallback when no webhookUrl is configured.
     */
    private startLongPolling;
    private longPoll;
    private handleUpdate;
    private sleep;
    stop(): Promise<void>;
    sendMessage(channelId: string, content: string): Promise<string>;
    sendPhoto(channelId: string, photoUrl: string, caption?: string): Promise<string>;
    sendButtons(channelId: string, text: string, buttons: Array<Array<{
        text: string;
        data: string;
    }>>): Promise<string>;
    /** Send an interactive prompt with native Telegram UI. */
    sendInteractive(channelId: string, prompt: InteractivePrompt): Promise<{
        messageId: string;
    }>;
    editMessage(channelId: string, messageId: string, content: string): Promise<void>;
    deleteMessage(channelId: string, messageId: string): Promise<void>;
    /** Remove inline keyboard from a message. */
    cleanupInteractive(channelId: string, messageId: string): Promise<void>;
    setTyping(channelId: string, isTyping: boolean): Promise<void>;
    getStatus(): Promise<{
        connected: boolean;
        latency?: number;
    }>;
    getMe(): Promise<{
        id: number;
        username: string;
        first_name: string;
    }>;
    handleWebhookUpdate(update: any): Promise<void>;
}
