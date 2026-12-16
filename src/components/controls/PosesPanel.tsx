"use client";

/**
 * Poses panel: built-in presets plus the user's own saved poses.
 */
import { useState } from "react";
import { PRESETS, type SavedPose } from "@/lib/robot/poses";
import type { Joints } from "@/lib/robot/joints";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";

type Props = {
  running: string | null;
  onRun: (name: string, steps: Joints[]) => void;
  saved: SavedPose[];
  onSave: (name: string) => void;
  onDelete: (id: string) => void;
  disabled?: boolean;
};

export default function PosesPanel({ running, onRun, saved, onSave, onDelete, disabled }: Props) {
  const [name, setName] = useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim() || `Pose ${saved.length + 1}`;
    onSave(n);
    setName("");
  };

  return (
    <Panel title="Poses">
      <div className="grid grid-cols-3 gap-2">
        {PRESETS.map((p) => (
          <Button key={p.name} disabled={disabled} active={running === p.name} onClick={() => onRun(p.name, p.steps)}>
            {p.name}
          </Button>
        ))}
      </div>

      <form onSubmit={submit} className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name this pose"
          maxLength={24}
          className="min-w-0 flex-1 rounded-sm bg-cream px-3 py-1.5 text-sm outline-none ring-1 ring-transparent placeholder:text-stone focus:ring-clay/40"
        />
        <Button type="submit" variant="primary">
          Save current
        </Button>
      </form>

      {saved.length > 0 && (
        <ul className="flex flex-col gap-1">
          {saved.map((p) => (
            <li key={p.id} className="group flex items-center gap-2 rounded-sm px-2 py-1 hover:bg-cream">
              <button
                disabled={disabled}
                onClick={() => onRun(p.name, [p.pose])}
                className={`flex-1 truncate text-left text-sm disabled:opacity-40 ${running === p.name ? "text-clay-dark" : ""}`}
              >
                {p.name}
                <span className="ml-2 font-mono text-[11px] text-stone">
                  {p.pose.base}° · {p.pose.shoulder}° · {p.pose.elbow}° · {p.pose.wrist}°
                </span>
              </button>
              <button
                onClick={() => onDelete(p.id)}
                aria-label={`Delete ${p.name}`}
                className="text-stone opacity-0 transition hover:text-clay-dark group-hover:opacity-100 focus:opacity-100"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
