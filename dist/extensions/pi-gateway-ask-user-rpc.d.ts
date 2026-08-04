/**
 * pi-gateway-ask-user-rpc — RPC-mode bridge for ask_user_question
 *
 * The @juicesharp/rpiv-ask-user-question extension uses ctx.ui.custom() for its
 * rich TUI, which returns undefined in RPC mode (gateway), causing every
 * question to appear as "User declined to answer questions".
 *
 * This extension intercepts ask_user_question tool calls BEFORE they execute
 * via pi's tool_call event. In RPC mode it blocks the original tool and
 * re-implements the questionnaire using ctx.ui.select() / ctx.ui.confirm(),
 * which emit extension_ui_request events the gateway already handles
 * (Telegram inline keyboards, etc.). In TUI mode it does nothing — the
 * original extension handles it natively.
 *
 * Shipped as part of pi-gateway and loaded via pi --extension.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
export default function (pi: ExtensionAPI): void;
