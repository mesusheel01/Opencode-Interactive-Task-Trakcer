// cutie.ts
// An opencode plugin that attaches a cute ASCII mascot to the current AI
// message. While the AI is streaming parts (message.part.updated), the
// mascot animates through a thinking -> working cycle. When the session
// goes idle (session.idle), the animation is torn down and replaced with a
// single, clearly-worded, interactive "task complete" toast + log entry.
//
// Routing: opencode funnels every Event through the `event` hook. There is
// no dedicated message-part hook on the Hooks surface, so we dispatch on
// event.type inside the single event handler.

import type { Plugin } from "@opencode-ai/plugin"
import {
  compose,
  finishMessage,
  getFrame,
  stripAnsi,
  type Mood,
} from "./mascot.ts"

interface State {
  active: boolean
  startedAt: number
  tick: number
  toolCalls: number
  interval: ReturnType<typeof setInterval> | null
  lastToast: string
}

function fresh(): State {
  return { active: false, startedAt: 0, tick: 0, toolCalls: 0, interval: null, lastToast: "" }
}

const TICK_MS = 700

function pickMood(tick: number, elapsedMs: number): Mood {
  if (elapsedMs < 1000) return "thinking"
  if (tick % 18 === 17 && elapsedMs > 12000) return "thinking"
  return "working"
}

export const Cutie: Plugin = async ({ client }) => {
  const state = fresh()

  const toast = async (message: string, variant: "info" | "success" = "info") => {
    const clean = stripAnsi(message)
    if (state.lastToast === clean) return
    state.lastToast = clean
    try {
      await client.tui.showToast({ body: { message: clean, variant } })
    } catch {
      // Toasts may be unavailable outside the TUI. Swallow.
    }
  }

  const stop = () => {
    if (state.interval) {
      clearInterval(state.interval)
      state.interval = null
    }
  }

  const start = () => {
    if (state.interval) return
    state.active = true
    state.tick = 0
    state.startedAt = Date.now()
    state.lastToast = ""
    state.interval = setInterval(async () => {
      const elapsedMs = Date.now() - state.startedAt
      const mood = pickMood(state.tick, elapsedMs)
      const caption =
        mood === "thinking" ? "hmm... thinking..." : `working on it... ${Math.floor(elapsedMs / 1000)}s`
      const composed = compose(mood, state.tick, caption)
      const firstArtLine = getFrame(mood, state.tick).art.split("\n")[1] ?? ""
      state.tick++
      try {
        await client.app.log({
          body: { service: "cutie", level: "info", message: stripAnsi(composed) },
        })
      } catch {
        // logging is best-effort
      }
      await toast(`${firstArtLine} ${caption}`, "info")
    }, TICK_MS)
  }

  const finish = async () => {
    stop()
    if (!state.active) return
    state.active = false
    const elapsed = Date.now() - (state.startedAt || Date.now())
    const f = finishMessage(elapsed, state.toolCalls)
    try {
      await client.app.log({
        body: {
          service: "cutie",
          level: "info",
          message: stripAnsi(getFrame("done", 0).art) + "\n" + stripAnsi(f.body),
        },
      })
    } catch {
      // best-effort
    }
    await toast(f.body.split("\n")[0], "success")
  }

  return {
    // Count tool invocations so the finish summary can cite them.
    "tool.execute.before": async () => {
      state.toolCalls++
    },

    // New user message -> AI spins up. Kick the animation off immediately.
    "chat.message": async () => {
      stop()
      state.toolCalls = 0
      start()
    },

    // Everything funnels through here. Dispatch on event.type.
    event: async ({ event }) => {
      switch (event.type) {
        case "message.part.updated": {
          // assistant is streaming. Ensure animation is alive.
          if (!state.interval) start()
          break
        }
        case "session.idle": {
          // task complete -> tear down + interactive finish.
          await finish()
          break
        }
        case "message.removed": {
          // user cleared a message; reset so next AI turn starts fresh.
          stop()
          state.active = false
          state.toolCalls = 0
          break
        }
        default:
          break
      }
    },

    dispose: async () => {
      stop()
    },
  }
}

export default Cutie
