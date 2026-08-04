/**
 * Slack adapter with outbound webhook/Web API support and two-way Socket Mode.
 */
import { BaseAdapter, type InteractivePrompt, type PlatformConfig } from "./base.js";
export interface SlackConfig extends PlatformConfig {
    platform: "slack";
    webhookUrl?: string;
    botToken?: string;
    /** App-level token (xapp-...) with connections:write. */
    appToken?: string;
    signingSecret?: string;
    teamId?: string;
    defaultChannel?: string;
}
interface SlackEvent {
    type?: string;
    subtype?: string;
    bot_id?: string;
    channel?: string;
    channel_type?: string;
    user?: string;
    text?: string;
    ts?: string;
    thread_ts?: string;
    event_ts?: string;
    client_msg_id?: string;
    team?: string;
}
/** Preserve a Slack thread in the platform channel id used by gateway sessions. */
export declare function encodeSlackRoute(channelId: string, threadTs?: string): string;
/** Split the gateway session route back into Slack API channel/thread fields. */
export declare function decodeSlackRoute(route: string): {
    channelId: string;
    threadTs?: string;
};
export declare function parseSlackConfirmation(content: string): boolean | undefined;
export declare function resolveSlackSelection(content: string, options: string[]): string | undefined;
export declare class SlackAdapter extends BaseAdapter {
    readonly platform: "slack";
    config: SlackConfig;
    private connected;
    private botUserId?;
    private socket;
    private reconnectTimer;
    private reconnectDelayMs;
    private pendingInteractions;
    constructor(config: SlackConfig);
    initialize(): Promise<void>;
    private apiRequest;
    start(callbacks: Parameters<BaseAdapter["start"]>[0]): Promise<void>;
    stop(): Promise<void>;
    private openSocketModeUrl;
    private connectSocketMode;
    private scheduleReconnect;
    private handleSocketMessage;
    sendMessage(route: string, content: string): Promise<string>;
    sendInteractive(route: string, prompt: InteractivePrompt): Promise<{
        messageId: string;
    }>;
    cleanupInteractive(route: string, messageId: string): Promise<void>;
    private handleInteractiveReply;
    postMessage(route: string, content: string, blocks?: unknown[]): Promise<string>;
    replyToThread(channelId: string, threadTs: string, content: string): Promise<string>;
    editMessage(route: string, messageTs: string, content: string): Promise<void>;
    deleteMessage(route: string, messageTs: string): Promise<void>;
    setTyping(_channelId: string, _isTyping: boolean): Promise<void>;
    getChannelInfo(route: string): Promise<{
        id: string;
        name: string;
        numMembers: number;
        topic: string;
    } | null>;
    listChannels(): Promise<Array<{
        id: string;
        name: string;
    }>>;
    getStatus(): Promise<{
        connected: boolean;
        latency?: number;
    }>;
    handleIncomingEvent(event: SlackEvent, teamId?: string): Promise<void>;
}
export {};
