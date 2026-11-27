"use client";

import { useEffect, useState } from "react";
import { Radio } from "lucide-react";

const SERVER_URL = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:3001";

interface Stats {
  activeRooms: number;
  activePeers: number;
}

export default function LiveStatsBadge({ initialStats }: { initialStats: Stats }) {
  const [stats, setStats] = useState<Stats>(initialStats);

  useEffect(() => {
    fetch(`${SERVER_URL}/api/stats`)
      .then((res) => res.json())
      .then((data) => {
        if (data && typeof data.activeRooms === "number") {
          setStats(data);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="inline-flex items-center gap-2 rounded-full bg-ash/[0.06] px-3.5 py-1 text-[0.7rem] sm:text-xs uppercase tracking-widest text-flame border border-flame/20 backdrop-blur-md">
      <Radio size={13} className="animate-pulse shrink-0" />
      <span className="truncate">
        {stats.activePeers > 0
          ? `${stats.activePeers} ${stats.activePeers === 1 ? "stranger" : "strangers"} by ${stats.activeRooms} campfire(s)`
          : "Live ephemeral circles"}
      </span>
    </div>
  );
}
