"use client";

/**
 * Remote control (Live mode only): take control of the streamed robot with a token,
 * see who is driving it, and how far the arm is behind your commands.
 *
 * Watching the stream is open to anyone; controlling needs the server's CONTROL_TOKEN.
 * The token is kept in sessionStorage (cleared when the tab closes), never in the URL.
 */
import { useState } from "react";
import { JOINT_NAMES, type Joints } from "@/lib/robot/joints";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";

const TOKEN_KEY = "robot-twin:control-token";

type Props = {
  connected: boolean;
  inControl: boolean;
  /** Who drives the streamed arm right now. */
  controller: "program" | "remote";
  commanded: Joints | null;
  actual: Joints;
  onTake: (token: string) => void;
  onRelease: () => void;
};

export default function RemoteControlPanel({ connected, inControl, controller, commanded, actual, onTake, onRelease }: Props) {
  const [token, setToken] = useState(() => (typeof window === "undefined" ? "" : (sessionStorage.getItem(TOKEN_KEY) ?? "")));

  // Tracking error: the biggest gap between where we asked a joint to be and where it is
  const lag = commanded ? Math.max(...JOINT_NAMES.map((j) => Math.abs(commanded[j] - actual[j]))) : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    sessionStorage.setItem(TOKEN_KEY, token);
    onTake(token);
  };

  const who = inControl ? "You" : controller === "remote" ? "Another user" : "The built-in program";

  return (
    <Panel
      title="Remote control"
      action={
        <span
          className={`rounded-sm px-2 py-0.5 text-xs font-medium ${inControl ? "bg-clay/10 text-clay-dark" : "bg-cream text-slate"}`}
        >
          {inControl ? "You're driving" : "Watching"}
        </span>
      }
    >
      <p className="text-sm">
        <span className="text-slate">Driving the arm: </span>
        <span className="font-medium">{who}</span>
      </p>

      {inControl ? (
        <>
          <p className="text-xs leading-relaxed text-slate">
            The sliders now send commands to the server. The arm moves at most 120°/s per joint, so the{" "}
            <span className="text-ink">actual</span> angle trails the <span className="text-ink">commanded</span> one, like a
            real servo. Control returns to the program after 20 s without a command.
          </p>
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate">
              Tracking error <span className="font-mono tabular-nums text-ink">{lag === null ? "—" : `${lag.toFixed(1)}°`}</span>
            </span>
            <Button onClick={onRelease}>Release control</Button>
          </div>
        </>
      ) : (
        <form onSubmit={submit} className="flex gap-2">
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Control token"
            aria-label="Control token"
            autoComplete="off"
            className="min-w-0 flex-1 rounded-sm bg-cream px-3 py-1.5 text-sm ring-1 ring-transparent placeholder:text-stone focus:ring-clay/40"
          />
          <Button type="submit" variant="primary" disabled={!connected || !token}>
            Take control
          </Button>
        </form>
      )}
    </Panel>
  );
}
