/**
 * Platform Adapter Base - Interface for Hermes-style platform adapters
 */
/** Platform-agnostic description of an interactive prompt from pi. */
export interface InteractivePrompt {
    requestId: string;
    method: "select" | "confirm" | "input" | "editor" | "notify" | "setStatus" | "setWidget" | "setTitle" | "set_editor_text";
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
export interface PlatformMessage {
    id: string;
    platform: string;
    channelId: string;
    userId: string;
    content: string;
    timestamp: number;
    metadata?: Record<string, unknown>;
}
export interface PlatformConfig {
    enabled: boolean;
    platform: string;
    token?: string;
    botToken?: string;
    webhookSecret?: string;
}
export interface AdapterCallbacks {
    onMessage: (message: PlatformMessage) => Promise<void>;
    onTyping?: (userId: string, isTyping: boolean) => void;
    onDisconnect?: () => void;
    /** Fired when a user responds to an interactive prompt (button click, reply). */
    onInteractiveResponse?: (response: InteractiveResponse) => void;
}
export interface PlatformAdapter {
    readonly platform: string;
    readonly config: PlatformConfig;
    /**
     * Initialize the adapter
     */
    initialize(): Promise<void>;
    /**
     * Start listening for messages
     */
    start(callbacks: AdapterCallbacks): Promise<void>;
    /**
     * Stop listening
     */
    stop(): Promise<void>;
    /**
     * Send a message to a channel
     */
    sendMessage(channelId: string, content: string): Promise<string>;
    /**
     * Edit an existing message
     */
    editMessage(channelId: string, messageId: string, content: string): Promise<void>;
    /**
     * Delete a message
     */
    deleteMessage(channelId: string, messageId: string): Promise<void>;
    /**
     * Set typing indicator
     */
    setTyping(channelId: string, isTyping: boolean): Promise<void>;
    /**
     * Get adapter health status
     */
    getStatus(): Promise<{
        connected: boolean;
        latency?: number;
    }>;
    /**
     * Send an interactive prompt (select, confirm, input, etc.).
     * Returns the platform-specific message ID for potential cleanup.
     */
    sendInteractive(channelId: string, prompt: InteractivePrompt): Promise<{
        messageId: string;
    }>;
    /**
     * Clean up interactive elements from a message (remove buttons, etc.).
     * Optional — only needed if the platform can't auto-expire interactions.
     */
    cleanupInteractive?(channelId: string, messageId: string): Promise<void>;
}
/**
 * Abstract base class for adapters
 */
export declare abstract class BaseAdapter implements PlatformAdapter {
    abstract readonly platform: string;
    abstract config: PlatformConfig;
    protected callbacks: AdapterCallbacks | null;
    protected running: boolean;
    initialize(): Promise<void>;
    start(callbacks: AdapterCallbacks): Promise<void>;
    stop(): Promise<void>;
    /** Clean up interactive elements (remove buttons, etc.). No-op by default. */
    cleanupInteractive(_channelId: string, _messageId: string): Promise<void>;
    abstract sendMessage(channelId: string, content: string): Promise<string>;
    abstract editMessage(channelId: string, messageId: string, content: string): Promise<void>;
    abstract deleteMessage(channelId: string, messageId: string): Promise<void>;
    abstract setTyping(channelId: string, isTyping: boolean): Promise<void>;
    abstract getStatus(): Promise<{
        connected: boolean;
        latency?: number;
    }>;
    /**
     * Default interactive prompt — sends as text with instructions.
     * Override in platform-specific adapters for native interactive UI.
     */
    sendInteractive(channelId: string, prompt: InteractivePrompt): Promise<{
        messageId: string;
    }>;
    protected emitMessage(message: PlatformMessage): Promise<void>;
    protected generateMessageId(): string;
}
