/**
 * Path utilities — resolve the pi-gateway package root and share
 * config file locations so every module reads the same files.
 */
/** Single source of truth: ~/.pi/gateway/config.json */
export declare const GATEWAY_CONFIG_DIR: string;
export declare const GATEWAY_CONFIG_FILE: string;
/**
 * Walk up from the calling module's location until we find a
 * package.json or config/ directory, then return that directory.
 *
 * Call with `import.meta.url` from the file that needs the root.
 */
export declare function getPackageRoot(importMetaUrl: string): string;
