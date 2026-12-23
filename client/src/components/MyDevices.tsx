import { useEffect, useState } from "react";
import { api } from "../api";
import type { MyAsset } from "../types";
import { AssetIcon } from "./AssetBadges";
import { timeAgo } from "./TicketBadges";

// "your devices": the equipment IT has given you, shown as a row of small cards.
// shows nothing at all when you don't have anything (or while it loads), so it never gets in the way.
export default function MyDevices() {
  const [devices, setDevices] = useState<MyAsset[]>([]);

  useEffect(() => {
    let cancelled = false;
    api
      .myAssets()
      .then((list) => !cancelled && setDevices(list))
      // not being able to show your devices shouldn't break the home page
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (devices.length === 0) return null;

  return (
    <section aria-labelledby="my-devices-heading" className="mt-8 motion-safe:animate-rise [animation-delay:60ms]">
      <h2 id="my-devices-heading" className="eyebrow text-mist">
        Your devices · {devices.length}
      </h2>
      <ul className="mt-3 flex gap-3 overflow-x-auto pb-1">
        {devices.map((device) => (
          <li
            key={device.id}
            className="flex min-w-60 shrink-0 items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-ink-800/60 px-4 py-3"
          >
            <span
              className={`grid size-10 shrink-0 place-items-center rounded-xl ${
                device.condition === "broken" ? "bg-urgent/15 text-urgent" : "bg-signal/15 text-signal-soft"
              }`}
            >
              <AssetIcon kind={device.kind} className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-cream">{device.name}</p>
              <p className="truncate text-xs text-mist">
                {device.serialNumber ? <span className="font-mono">{device.serialNumber}</span> : "No serial"}
                {device.since && ` · given to you ${timeAgo(device.since)}`}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
