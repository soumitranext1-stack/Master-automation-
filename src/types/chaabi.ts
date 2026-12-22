export type ChaabiSpeaker = 'narrator' | 'protagonist' | 'watchman' | 'maa' | 'whisper';

export type ChaabiShot =
  | 'train_hook'
  | 'coach_wide'
  | 'lights_off'
  | 'lights_back'
  | 'note_closeup'
  | 'note_read'
  | 'train_brake'
  | 'speaker_intercom'
  | 'door_slide_shot'
  | 'girl_enter'
  | 'girl_walk'
  | 'girl_eyes_check'
  | 'girl_feet'
  | 'window_reflection'
  | 'door_banging'
  | 'door_banging_close'
  | 'turn_around'
  | 'girl_closeup'
  | 'climax_closeup';

export type ChaabiSfx =
  | 'whoosh'
  | 'clock_tick'
  | 'light_flicker'
  | 'paper_rustle'
  | 'heartbeat_soft'
  | 'heartbeat_fast'
  | 'eerie_sting'
  | 'brake_screech'
  | 'phone_static'
  | 'door_slide'
  | 'footsteps'
  | 'drone_swell'
  | 'bulb_buzz'
  | 'door_bang'
  | 'climax_boom'
  | null;

export interface ChaabiLine {
  id: number;
  speaker: ChaabiSpeaker;
  shot: ChaabiShot;
  tts: string;
  caption: string;
  sfx: ChaabiSfx;
  gap_after: number;
}

export interface ChaabiStory {
  id: string;
  title: string;
  subtitle: string;
  min_duration_sec: number;
  max_duration_sec: number;
  lead_in_sec: number;
  tail_out_sec: number;
  lines: ChaabiLine[];
}

export interface ChaabiSegment extends ChaabiLine {
  index: number;
  start: number;
  end: number;
  shotStart: number;
  shotEnd: number;
  duration: number;
}

export interface ChaabiTimeline {
  story: ChaabiStory;
  segments: ChaabiSegment[];
  totalDuration: number;
}

export const CHAABI_SPEAKER_META: Record<
  ChaabiSpeaker,
  {
    label: string;
    captionColor: string;
    tagColor: string;
    badgeBg: string;
    badgeText: string;
    edgeVoice: string;
    webRate: number;
    webPitch: number;
  }
> = {
  narrator: {
    label: '',
    captionColor: '#f2f4f8',
    tagColor: '#cbd5e1',
    badgeBg: 'rgba(148, 163, 184, 0.14)',
    badgeText: '#cbd5e1',
    edgeVoice: 'hi-IN-MadhurNeural (-8%, -5Hz)',
    webRate: 0.92,
    webPitch: 0.9,
  },
  protagonist: {
    label: 'MAIN',
    captionColor: '#ffd4b8',
    tagColor: '#fb923c',
    badgeBg: 'rgba(251, 146, 60, 0.16)',
    badgeText: '#fdba74',
    edgeVoice: 'hi-IN-MadhurNeural (+1%, +1Hz)',
    webRate: 1.0,
    webPitch: 1.02,
  },
  watchman: {
    label: 'ANNOUNCER',
    captionColor: '#ffe082',
    tagColor: '#fbbf24',
    badgeBg: 'rgba(245, 158, 11, 0.16)',
    badgeText: '#fcd34d',
    edgeVoice: 'en-US-AndrewMultilingualNeural (fallback: Madhur)',
    webRate: 0.92,
    webPitch: 0.82,
  },
  maa: {
    label: 'LADKI',
    captionColor: '#f8c8dc',
    tagColor: '#f472b6',
    badgeBg: 'rgba(244, 114, 182, 0.16)',
    badgeText: '#f9a8d4',
    edgeVoice: 'hi-IN-SwaraNeural (-14%, -8Hz, ghost echo)',
    webRate: 0.86,
    webPitch: 0.88,
  },
  whisper: {
    label: '???',
    captionColor: '#ff6b72',
    tagColor: '#ff4d58',
    badgeBg: 'rgba(239, 68, 68, 0.18)',
    badgeText: '#ff8a92',
    edgeVoice: 'hi-IN-MadhurNeural (-22%, -14Hz, dark echo)',
    webRate: 0.78,
    webPitch: 0.62,
  },
};

export const SHOT_LABELS: Record<ChaabiShot, string> = {
  train_hook: 'Empty Last Train — 01:33 AM',
  coach_wide: 'Night Tracks — Empty Coach',
  lights_off: 'Sudden Blackout',
  lights_back: 'Lights Return — Mystery Note',
  note_closeup: 'Warning Paper Note',
  note_read: 'Red Ink Message',
  train_brake: 'Emergency Stop in Forest',
  speaker_intercom: 'Intercom Announcement',
  door_slide_shot: 'Coach Door Slides Open',
  girl_enter: 'The Girl Enters',
  girl_walk: 'Walking Down the Aisle',
  girl_eyes_check: 'Looking Down…',
  girl_feet: 'Feet Floating Above Floor',
  window_reflection: 'Empty Window Reflection',
  door_banging: 'Door Slams — Red Lights',
  door_banging_close: 'Rattling Door Close-Up',
  turn_around: '180° Smooth Turn Around',
  girl_closeup: 'Uncanny Smile Reveal',
  climax_closeup: 'Final Whisper Twist',
};
