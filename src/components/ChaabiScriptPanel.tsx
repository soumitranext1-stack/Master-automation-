import React, { useState } from 'react';
import { Clapperboard, FileText, GitBranch, HeartPulse, Radio, Volume2, Wind } from 'lucide-react';
import { formatSec } from '../chaabi/timeline';
import { CHAABI_SPEAKER_META, ChaabiTimeline, SHOT_LABELS } from '../types/chaabi';

interface ChaabiScriptPanelProps {
  timeline: ChaabiTimeline;
  activeIndex: number;
  onJumpToShot: (time: number) => void;
}

type PanelTab = 'storyboard' | 'render';

export const ChaabiScriptPanel: React.FC<ChaabiScriptPanelProps> = ({
  timeline,
  activeIndex,
  onJumpToShot,
}) => {
  const [tab, setTab] = useState<PanelTab>('storyboard');

  return (
    <aside className="flex flex-col rounded-2xl bg-[#0b101d] border border-[#1d273d] overflow-hidden min-h-[520px] max-h-[calc(100vh-120px)]">
      <div className="grid grid-cols-2 border-b border-[#1d273d] bg-[#080c16] p-1 gap-1">
        <button
          type="button"
          onClick={() => setTab('storyboard')}
          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium cursor-pointer ${
            tab === 'storyboard'
              ? 'bg-[#162038] text-white'
              : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          3D Shots &amp; Script ({timeline.segments.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('render')}
          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium cursor-pointer ${
            tab === 'render'
              ? 'bg-[#162038] text-white'
              : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5" />
          GitHub Actions MP4
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {tab === 'storyboard' && (
          <>
            <div className="flex items-center justify-between px-1 pb-2 border-b border-[#192238] text-xs text-slate-400">
              <span>Target length: {timeline.story.min_duration_sec}–{timeline.story.max_duration_sec} sec</span>
              <span className="font-mono text-slate-200">Est. {formatSec(timeline.totalDuration)}</span>
            </div>

            {timeline.segments.map((seg, i) => {
              const meta = CHAABI_SPEAKER_META[seg.speaker];
              const isActive = i === activeIndex;
              return (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => onJumpToShot(seg.start)}
                  className={`w-full text-left rounded-xl border p-2.5 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#17223b] border-[#ee4c56]/70'
                      : 'bg-[#0e1526] border-[#1b253b] hover:border-[#2c3d62]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-mono text-slate-500">
                        #{String(seg.id).padStart(2, '0')}
                      </span>
                      <span
                        className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                        style={{ backgroundColor: meta.badgeBg, color: meta.badgeText }}
                      >
                        {meta.label || 'NARRATOR'}
                      </span>
                      <span className="text-[10px] text-slate-400 flex items-center gap-1">
                        <Clapperboard className="w-2.5 h-2.5" />
                        {SHOT_LABELS[seg.shot]}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500">
                      {formatSec(seg.start)}
                    </span>
                  </div>

                  <p className="text-[13px] font-medium leading-snug text-slate-100">
                    {seg.caption}
                  </p>

                  {seg.sfx && (
                    <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-amber-200/80">
                      {seg.sfx.includes('heartbeat') ? (
                        <HeartPulse className="w-3 h-3 text-[#ff6b72]" />
                      ) : seg.sfx === 'whoosh' ? (
                        <Wind className="w-3 h-3 text-[#7dd3fc]" />
                      ) : seg.sfx === 'phone_static' ? (
                        <Radio className="w-3 h-3 text-[#fbbf24]" />
                      ) : (
                        <Volume2 className="w-3 h-3 text-[#c4b5fd]" />
                      )}
                      <span className="font-mono">{seg.sfx}</span>
                    </div>
                  )}
                </button>
              );
            })}
          </>
        )}

        {tab === 'render' && (
          <div className="space-y-3 p-1 text-xs">
            <div className="rounded-xl bg-[#0e1526] border border-[#1d2842] p-3.5 space-y-2">
              <p className="font-semibold text-white">GitHub Actions Manual Run Only</p>
              <p className="text-slate-400 leading-relaxed">
                Daily auto-schedule is OFF. GitHub Actions renders the final{' '}
                <strong className="text-slate-100">
                  1080×1920 MP4 ({timeline.story.min_duration_sec}–{timeline.story.max_duration_sec}s)
                </strong> with{' '}
                <code className="font-mono text-slate-200">edge-tts</code> Hindi voices, silence trimming, speech ducking, <code className="font-mono text-slate-200">-14 LUFS</code> loudnorm, scary SFX (whooshes, breath &amp; scream), and Hinglish captions.
              </p>
              <ol className="list-decimal list-inside space-y-1.5 text-slate-300 pt-1">
                <li>Open GitHub repository → <strong className="text-white">Actions</strong> tab</li>
                <li>Select <strong className="text-white">Aakhiri Train 3D Horror Reel</strong></li>
                <li>Click <strong className="text-white">Run workflow</strong> → confirm green button</li>
                <li>Download artifact <code className="font-mono text-[#ff8a92]">aakhiri-train-3d-reel</code> (uploaded even if checks warn)</li>
              </ol>
            </div>

            <div className="rounded-xl bg-[#0e1526] border border-[#1d2842] p-3.5 space-y-2">
              <p className="font-semibold text-white">Final MP4 Voice Profiles (edge-tts)</p>
              <div className="space-y-1.5 text-[11px]">
                {(Object.keys(CHAABI_SPEAKER_META) as Array<keyof typeof CHAABI_SPEAKER_META>).map((sp) => (
                  <div
                    key={sp}
                    className="flex items-center justify-between py-1 border-b border-[#182238] last:border-b-0 gap-2"
                  >
                    <span className="font-semibold shrink-0" style={{ color: CHAABI_SPEAKER_META[sp].badgeText }}>
                      {CHAABI_SPEAKER_META[sp].label || 'NARRATOR'}
                    </span>
                    <span className="font-mono text-slate-400 text-right">{CHAABI_SPEAKER_META[sp].edgeVoice}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
