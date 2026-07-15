// mascot.ts
// ASCII mascot frame generator + animation engine.
// Pure functions: no terminal I/O. Produces frame strings that the plugin
// routes through opencode's tui.showToast / app.log channels.

export type Mood = "idle" | "thinking" | "working" | "happy" | "done";

export interface MascotFrame {
  art: string;
  mood: Mood;
}

// ANSI escape codes (raw so we don't depend on chalk inside the plugin host).
const RESET = "\x1b[0m";
const DIM = "\x1b[2m";
const CYAN = "\x1b[36m";
const YELLOW = "\x1b[33m";
const GREEN = "\x1b[32m";
const MAGENTA = "\x1b[35m";
const BOLD = "\x1b[1m";

// Strip ANSI if the host can't render it (e.g. logs forwarded elsewhere).
export function stripAnsi(s: string): string {
  return s.replace(/\x1b\[[0-9;]*m/g, "");
}

// --- mascot ASCII frames -------------------------------------------------
// A little blob-cat creature. Each frame is one step of an animation cycle.

const FRAMES: Record<Mood, string[]> = {
  idle: [
    [`   ${CYAN}~${RESET}       `,
      `  ${CYAN}/^ ^\\${RESET}    `,
      ` ${CYAN}/ 0 0 \\${RESET}   `,
      ` ${CYAN}\\V\\Y/V/${RESET}   `,
      `  ${CYAN}/ - \\${RESET}    `,
      ` ${CYAN}|     |${RESET}   `].join("\n"),
    [`           `,
      `  ${CYAN}/^ ^\\${RESET}    `,
      ` ${CYAN}/ - - \\${RESET}   `,
      ` ${CYAN}\\V\\Y/V/${RESET}   `,
      `  ${CYAN}/ - \\${RESET}    `,
      ` ${CYAN}|     |${RESET}   `].join("\n"),
  ],
  thinking: [
    [`   ${YELLOW}?${RESET}       `,
      `  ${CYAN}/^ ^\\${RESET} ${DIM}...${RESET}`,
      ` ${CYAN}/ 0 0 \\${RESET} ${DIM}hmm${RESET}`,
      ` ${CYAN}\\V\\Y/V/${RESET}    `,
      `  ${CYAN}/ - \\${RESET}    `,
      ` ${CYAN}|     |${RESET}   `].join("\n"),
    [`   ${YELLOW}??${RESET}      `,
      `  ${CYAN}/^ ^\\${RESET} ${DIM}..h${RESET}`,
      ` ${CYAN}/ 0 0 \\${RESET} ${DIM}mmm${RESET}`,
      ` ${CYAN}\\V\\Y/V/${RESET}    `,
      `  ${CYAN}/ - \\${RESET}    `,
      ` ${CYAN}|     |${RESET}   `].join("\n"),
  ],
  working: [
    [`   ${MAGENTA}>${RESET}        `,
      `  ${CYAN}/^ ^\\${RESET} ${BOLD}>>${RESET}`,
      ` ${CYAN}/ 0 w 0 \\${RESET} `,
      ` ${CYAN}\\V\\Y/V/${RESET}   `,
      `  ${CYAN}/ - \\${RESET}    `,
      ` ${CYAN}|     |${RESET}   `].join("\n"),
    [`    ${MAGENTA}>>${RESET}      `,
      `  ${CYAN}/^ ^\\${RESET} ${BOLD}>>${RESET}`,
      ` ${CYAN}/ 0 W 0 \\${RESET} `,
      ` ${CYAN}\\V\\Y/V/${RESET}   `,
      `  ${CYAN}/ - \\${RESET}    `,
      ` ${CYAN}|     |${RESET}   `].join("\n"),
    [`   ${MAGENTA}>>>${RESET}     `,
      `  ${CYAN}/^ ^\\${RESET} ${BOLD}>>>${RESET}`,
      ` ${CYAN}/ 0 w 0 \\${RESET} `,
      ` ${CYAN}\\V\\Y/V/${RESET}   `,
      `  ${CYAN}/ - \\${RESET}    `,
      ` ${CYAN}|     |${RESET}   `].join("\n"),
  ],
  happy: [
    [`   ${YELLOW}\\o/${RESET}      `,
      `  ${CYAN}/^ ^\\${RESET} ${GREEN}:)${RESET}`,
      ` ${CYAN}/ ^ ^ \\${RESET} ${GREEN}yay${RESET}`,
      ` ${CYAN}\\V\\Y/V/${RESET}    `,
      `  ${CYAN}/ - \\${RESET}    `,
      ` ${CYAN}|     |${RESET}   `].join("\n"),
    [`   ${YELLOW}\\O/${RESET}      `,
      `  ${CYAN}/^ ^\\${RESET} ${GREEN}:D${RESET}`,
      ` ${CYAN}/ ^ ^ \\${RESET} ${GREEN}YAY${RESET}`,
      ` ${CYAN}\\V\\Y/V/${RESET}    `,
      `  ${CYAN}/ - \\${RESET}    `,
      ` ${CYAN}|     |${RESET}   `].join("\n"),
  ],
  done: [
    [`   ${GREEN}*${RESET}        `,
      `  ${CYAN}/^ ^\\${RESET} ${GREEN}done${RESET}`,
      ` ${CYAN}/ ^ ^ \\${RESET} ${GREEN}!${RESET}  `,
      ` ${CYAN}\\V\\Y/V/${RESET}    `,
      `  ${CYAN}/ - \\${RESET}    `,
      ` ${CYAN}|_____|${RESET}   `].join("\n"),
  ],
};

export function getFrame(mood: Mood, tick: number): MascotFrame {
  const cycle = FRAMES[mood] ?? FRAMES.idle;
  const frame = cycle[tick % cycle.length];
  return { art: frame, mood };
}

// Speech bubble wrapper — keeps everything inside a tidy width.
export function bubble(text: string, width = 28): string {
  const lines: string[] = [];
  const words = text.split(/\s+/);
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > width) {
      lines.push(line.trim());
      line = w;
    } else {
      line = (line + " " + w).trim();
    }
  }
  if (line) lines.push(line.trim());
  const inner = width;
  const top = " " + "_".repeat(inner) + " ";
  const bot = " " + "+".repeat(1) + "-".repeat(inner - 1) + " ";
  const body = lines.map((l) => "| " + l.padEnd(inner - 2) + " |").join("\n");
  return [top, body, bot].join("\n");
}

export function compose(mood: Mood, tick: number, caption: string): string {
  const { art } = getFrame(mood, tick);
  const b = bubble(caption);
  // side-by-side: bubble on top, mascot below (simpler for narrow terminals)
  return [b, "", art].join("\n");
}

export interface FinishMessage {
  title: string;
  body: string;
}

export function finishMessage(elapsedMs: number, toolCalls: number): FinishMessage {
  const sec = (elapsedMs / 1000).toFixed(1);
  return {
    title: "cutie: task complete",
    body: [
      `${GREEN}done!${RESET} in ${sec}s`,
      toolCalls > 0 ? `ran ${toolCalls} tool call${toolCalls === 1 ? "" : "s"}` : "",
      "",
      `${DIM}press any key to dismiss${RESET}`,
    ].filter(Boolean).join("\n"),
  };
}
