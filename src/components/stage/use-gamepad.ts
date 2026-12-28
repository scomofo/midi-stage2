import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { availablePad, buttonMask, defaultPad, loadPadSettings, savePadSettings, type PadSettings, type PadStatus } from "@/lib/midi-stage/gamepad";

type Handlers = {
  buttons: (down: number, up: number) => void;
  poll?: () => void;
  disconnect: () => void;
};

// Studio supplies its own frame loop so presses land before judgment and
// rendering. House Lights uses the standalone loop. Only one loop can run.
export function useGamepad(handlers: Handlers, stagePoll?: RefObject<(() => void) | null>) {
  const callbacks = useRef(handlers);
  const [status, setStatus] = useState<PadStatus>("waiting");
  const [settings, setSettings] = useState(defaultPad);
  const [unsaved, setUnsaved] = useState(false);
  const pressed = useRef(0);

  useLayoutEffect(() => { callbacks.current = handlers; });
  useLayoutEffect(() => {
    setSettings(loadPadSettings());
    let index = -1, id = "", frame = 0, focused = document.hasFocus();
    let last: PadStatus | undefined;
    function publish(next: PadStatus) {
      if (next !== last) setStatus(last = next);
    }
    function clear() {
      cancelAnimationFrame(frame);
      if (stagePoll) stagePoll.current = null;
      frame = 0;
      index = -1;
      id = "";
      const held = pressed.current;
      pressed.current = 0;
      if (held) callbacks.current.buttons(0, held);
    }
    function poll() {
      frame = 0;
      if (!focused || document.hidden) return;
      let pads: (Gamepad | null)[];
      try {
        pads = navigator.getGamepads();
      } catch {
        if (index !== -1) callbacks.current.disconnect();
        clear();
        publish("unavailable");
        return;
      }
      const pad = availablePad(pads, index);
      if (index >= 0 && (pad?.index !== index || pad.id !== id)) {
        callbacks.current.disconnect();
        clear();
      }
      if (!pad) {
        publish(pads.some(p => p?.connected) ? "unsupported" : "waiting");
        return; // Gamepad events wake the poller. No idle loop for keyboard players.
      }
      publish("ready");
      callbacks.current.poll?.();
      const previous = pressed.current;
      const mask = buttonMask(pad.buttons, previous);
      pressed.current = mask;
      if (index >= 0 && mask !== previous) callbacks.current.buttons(mask & ~previous, previous & ~mask);
      index = pad.index;
      id = pad.id;
      if (stagePoll) stagePoll.current = poll;
      else frame = requestAnimationFrame(poll);
    }
    function wake() {
      if (!frame && !stagePoll?.current) poll();
    }
    function disconnect(event: GamepadEvent) {
      if (event.gamepad.index === index) {
        callbacks.current.disconnect();
        clear();
        publish("waiting");
      }
      wake();
    }
    function blur() { focused = false; clear(); }
    function focus() { focused = true; wake(); }
    function visibility() { if (document.hidden) blur(); else if (document.hasFocus()) focus(); }
    window.addEventListener("gamepadconnected", wake);
    window.addEventListener("gamepaddisconnected", disconnect);
    window.addEventListener("focus", focus);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", visibility);
    wake();
    return () => {
      cancelAnimationFrame(frame);
      if (stagePoll) stagePoll.current = null;
      window.removeEventListener("gamepadconnected", wake);
      window.removeEventListener("gamepaddisconnected", disconnect);
      window.removeEventListener("focus", focus);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [stagePoll]);

  function change(next: PadSettings) {
    setSettings(next);
    setUnsaved(!savePadSettings(next));
  }
  return { status, settings, pressed, change, unsaved };
}
