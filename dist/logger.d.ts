/**
 * Gateway Logger - writes all logs to a file instead of console
 *
 * All gateway log output goes to ~/.pi/gateway/gateway.log so that
 * console.log/console.error do not escape pi's TUI and break the layout.
 */
export declare const logger: {
    info: (...args: unknown[]) => void;
    warn: (...args: unknown[]) => void;
    error: (...args: unknown[]) => void;
    debug: (...args: unknown[]) => void;
};
