"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";

export default function RoomCodeJoin() {
  const [customRoomCode, setCustomRoomCode] = useState("");
  const router = useRouter();

  const trimmed = customRoomCode.trim();

  return (
    <div className="mt-2 flex items-center gap-2 campfire-input p-1.5 max-w-full overflow-hidden">
      <input
        type="text"
        placeholder="Or enter room code (e.g. amber-hearth-102)"
        value={customRoomCode}
        onChange={(e) => setCustomRoomCode(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && trimmed) {
            router.push(`/room?room=${encodeURIComponent(trimmed)}`);
          }
        }}
        className="w-48 sm:w-72 bg-transparent px-3 py-1 text-xs text-ash placeholder:text-smoke/50 focus:outline-none shrink"
      />
      <Link
        href={trimmed ? `/room?room=${encodeURIComponent(trimmed)}` : "#"}
        className={`inline-flex items-center gap-1 rounded-lg bg-flame/20 px-3 py-2 text-xs font-semibold text-flame hover:bg-flame hover:text-forest-night transition touch-manipulation shrink-0 ${
          !trimmed ? "pointer-events-none opacity-40" : ""
        }`}
      >
        <span>Join</span>
        <ArrowRight size={12} />
      </Link>
    </div>
  );
}
