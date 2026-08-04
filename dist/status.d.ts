export type DetachedGatewayState = "stopped" | "healthy" | "initializing" | "unavailable";
export interface GatewayStatusState {
    inlineRunning: boolean;
    detachedState: DetachedGatewayState;
    adapterCount: number;
}
export interface GatewayHealth {
    running: boolean;
    mode: "daemon";
    pid: number;
    adapters: string[];
    clients: number;
    sessions: number;
    agent: boolean;
}
export interface GatewayHealthConfig {
    host: string;
    port: number;
    tokens: string[];
}
export interface ResolveGatewayStatusOptions {
    inlineRunning: boolean;
    adapterCount: number;
    daemonProcessRunning: boolean;
    getDaemonHealth: () => Promise<GatewayHealth | null>;
}
export interface GatewayStatusReportOptions {
    inlineRunning: boolean;
    inlineAdapters: number;
    inlineClients: number;
    inlineSessions: number;
    inlineAgentConnected: boolean;
    daemonProcessRunning: boolean;
    daemonHealth: GatewayHealth | null;
}
export interface GatewayStatusReport {
    status: string;
    running: boolean;
    mode: "Inline" | "Detached" | "Detached initializing" | "Detached unavailable" | "Stopped";
    adapters: number | null;
    clients: number | null;
    sessions: number | null;
    agentConnected: boolean | null;
}
/** Format the persistent footer status for inline and detached gateway modes. */
export declare function formatGatewayStatus({ inlineRunning, detachedState, adapterCount, }: GatewayStatusState): string;
export declare function resolveGatewayStatus({ inlineRunning, adapterCount, daemonProcessRunning, getDaemonHealth, }: ResolveGatewayStatusOptions): Promise<string>;
export declare function createGatewayStatusReport({ inlineRunning, inlineAdapters, inlineClients, inlineSessions, inlineAgentConnected, daemonProcessRunning, daemonHealth, }: GatewayStatusReportOptions): GatewayStatusReport;
export declare function parseGatewayPid(rawPid: string): number | null;
export declare function writeGatewayPidFile(pidFile: string, pid: number): void;
export declare function removeGatewayPidFile(pidFile: string, expectedPid: number): boolean;
export declare function normalizeGatewayHost(host: unknown): string | null;
export declare function normalizeGatewayHealthConfig(value: unknown): GatewayHealthConfig | null;
export declare function buildGatewayHealthUrl(host: string, port: number): string;
export declare function waitForGatewayHealth(config: GatewayHealthConfig, expectedPid: number, timeoutMs?: number, pollIntervalMs?: number): Promise<GatewayHealth | null>;
export declare function fetchGatewayHealth(config: GatewayHealthConfig, expectedPid: number, fetchStatus?: typeof fetch): Promise<GatewayHealth | null>;
