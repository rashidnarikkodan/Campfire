"use client";

import { useState } from "react";
import { Edit3, RefreshCw } from "lucide-react";
import { useUserStore } from "@/store/userStore";

export default function AliasSelector() {
  const displayName = useUserStore((s) => s.displayName) || "Gentle Ember";
  const setDisplayName = useUserStore((s) => s.setDisplayName);
  const randomizeName = useUserStore((s) => s.randomizeName);

  const [isEditing, setIsEditing] = useState(false);
  const [nameInput, setNameInput] = useState("");

  const handleStartEditing = () => {
    setNameInput(displayName);
    setIsEditing(true);
  };

  const handleSaveName = () => {
    const trimmed = nameInput.trim();
    if (trimmed) {
      setDisplayName(trimmed);
    }
    setIsEditing(false);
  };

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-forest-night/60 px-4 py-2.5 backdrop-blur-xl border border-ash/[0.08] shadow-lg max-w-full">
      <span className="text-xs text-smoke">Your presence:</span>
      {isEditing ? (
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value.slice(0, 24))}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSaveName();
              if (e.key === "Escape") setIsEditing(false);
            }}
            className="campfire-input text-xs text-ash py-0.5 px-2.5 w-28 sm:w-36"
            autoFocus
          />
          <button
            onClick={handleSaveName}
            className="rounded-lg bg-flame/20 px-2.5 py-1 text-xs font-semibold text-flame hover:bg-flame/30 touch-manipulation min-h-[30px]"
          >
            Save
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <strong className="text-xs font-semibold text-flame">{displayName}</strong>
          <button
            onClick={handleStartEditing}
            title="Customize alias"
            aria-label="Rename alias"
            className="text-smoke/60 hover:text-ash transition p-1 touch-manipulation"
          >
            <Edit3 size={13} />
          </button>
          <button
            onClick={() => randomizeName()}
            title="Roll another nature name"
            aria-label="Randomize alias"
            className="text-smoke/60 hover:text-flame transition p-1 touch-manipulation"
          >
            <RefreshCw size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
