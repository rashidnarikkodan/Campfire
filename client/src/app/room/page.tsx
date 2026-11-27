import { Suspense } from "react";
import { Flame } from "lucide-react";
import RoomClient from "@/components/RoomClient";

export const dynamic = "force-dynamic";

export default async function RoomPage({
  searchParams,
}: {
  searchParams: Promise<{ room?: string; private?: string }>;
}) {
  const params = await searchParams;

  return (
    <Suspense
      fallback={
        <main className="flex h-[100dvh] items-center justify-center bg-forest-night text-ash">
          <div className="flex items-center gap-2">
            <Flame size={24} className="text-flame animate-pulse" />
            <span className="text-sm font-medium">Entering the woods...</span>
          </div>
        </main>
      }
    >
      <RoomClient
        targetRoomId={params.room ?? null}
        isPrivate={params.private === "true"}
      />
    </Suspense>
  );
}
