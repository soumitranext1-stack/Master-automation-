import { useMemo, useState } from 'react';
import { TrainFront } from 'lucide-react';
import storyRaw from '../chaabi_story.json';
import { buildChaabiTimeline } from './chaabi/timeline';
import { Chaabi3DStage } from './components/Chaabi3DStage';
import { ChaabiScriptPanel } from './components/ChaabiScriptPanel';
import { ChaabiStory } from './types/chaabi';

const STORY = storyRaw as ChaabiStory;

export default function App() {
  const timeline = useMemo(() => buildChaabiTimeline(STORY), []);
  const [activeIndex, setActiveIndex] = useState(0);
  const [seekRequest, setSeekRequest] = useState<{ time: number; seq: number } | null>(null);

  const isRenderMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('render') === '1';

  if (isRenderMode) {
    return (
      <div className="bg-black w-screen h-screen overflow-hidden flex items-start justify-start">
        <Chaabi3DStage
          timeline={timeline}
          seekRequest={null}
          onActiveIndexChange={() => {}}
        />
      </div>
    );
  }

  const handleJumpToShot = (time: number) => {
    setSeekRequest((prev) => ({ time, seq: (prev?.seq ?? 0) + 1 }));
  };

  return (
    <div className="min-h-screen bg-[#05070d] text-[#eef2f8] relative overflow-x-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top_left,_rgba(28,44,78,0.28),_transparent_50%),radial-gradient(ellipse_at_bottom_right,_rgba(120,24,34,0.16),_transparent_50%)]"
      />

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7">
        <header className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-[#182238]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#23191e] to-[#0d1323] border border-[#4a2b32] flex items-center justify-center shadow-lg">
              <TrainFront className="w-5 h-5 text-[#f472b6]" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white flex items-center gap-2.5">
                <span>{STORY.title}</span>
                <span className="text-slate-500 font-normal">|</span>
                <span className="text-slate-300 text-sm sm:text-base font-medium">
                  3D Hindi Horror Reel
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                {STORY.min_duration_sec}–{STORY.max_duration_sec}s • 3D night train • detailed characters • edge-tts voices • Hinglish captions
              </p>
            </div>
          </div>

          <div className="h-9 px-3 rounded-lg bg-[#0d1323] border border-[#1d273d] flex items-center gap-2 text-xs text-slate-300">
            <span>Schedule:</span>
            <span className="font-semibold text-amber-300">Manual Only (OFF)</span>
          </div>
        </header>

        <main className="grid grid-cols-1 lg:grid-cols-[minmax(320px,420px)_1fr] gap-6 lg:gap-8 items-start">
          <Chaabi3DStage
            timeline={timeline}
            seekRequest={seekRequest}
            onActiveIndexChange={setActiveIndex}
          />
          <ChaabiScriptPanel
            timeline={timeline}
            activeIndex={activeIndex}
            onJumpToShot={handleJumpToShot}
          />
        </main>
      </div>
    </div>
  );
}
