export type BgmTrack = 'none' | 'title' | 'lobby' | 'race' | 'survival';

export type PlayableBgmTrack = Exclude<BgmTrack, 'none'>;

export interface BgmSectionScore {
  name: string;
  /** 16 sixteenth-like steps (0 = rest). MIDI note numbers. */
  lead: number[];
  /** Counter melody / marimba / bell arpeggio (0 = rest). MIDI note numbers. */
  arp: number[];
  /** 16 steps of bass MIDI note numbers (0 = rest). */
  bass: number[];
  /** Chord hits per 4-step beat (4 chords per 16-step section). Empty array = rest. */
  chords: number[][];
  /** Drum pattern strings (16 chars each): 'x'=normal, 'X'=accent, 'o'=open hat, 'r'=roll/flam, '.'=rest */
  kick: string;
  snare: string;
  hat: string;
  /** Optional crash on step 0 */
  crashOnStart?: boolean;
  /** Octave harmony double on lead during exciting sections */
  leadHarmonyOffset?: number;
  /** Synth filter brightness multiplier */
  energy: number;
}

export interface BgmTrackDefinition {
  id: PlayableBgmTrack;
  label: string;
  mood: string;
  bpm: number;
  /** 0 = straight, up to 0.35 = jaunty swing on odd eighth/sixteenth steps */
  swing: number;
  leadWave: OscillatorType;
  arpWave: OscillatorType;
  bassWave: OscillatorType;
  chordWave: OscillatorType;
  sections: BgmSectionScore[];
}

export function midiToFreq(midi: number): number {
  if (midi <= 0) return 0;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Rich multi-section (A -> B -> Chorus -> Bridge/Fill) procedural music scores.
 * 64 steps per full loop so tracks develop naturally instead of repeating a single bar.
 */
export const BGM_TRACKS: Record<PlayableBgmTrack, BgmTrackDefinition> = {
  title: {
    id: 'title',
    label: 'タイトル',
    mood: '学園祭オープニング・ポップ',
    bpm: 124,
    swing: 0.04,
    leadWave: 'triangle',
    arpWave: 'sine',
    bassWave: 'triangle',
    chordWave: 'triangle',
    sections: [
      {
        name: 'Aメロ',
        energy: 0.78,
        crashOnStart: true,
        lead: [72, 0, 76, 79, 81, 0, 79, 76, 74, 0, 76, 79, 72, 0, 0, 67],
        arp: [0, 76, 0, 79, 0, 76, 0, 81, 0, 74, 0, 79, 0, 76, 79, 0],
        bass: [48, 0, 55, 0, 45, 0, 52, 0, 41, 0, 43, 0, 48, 0, 43, 0],
        chords: [
          [60, 64, 67, 71],
          [57, 60, 64, 67],
          [53, 57, 60, 64],
          [55, 59, 62, 67],
        ],
        kick: 'X...x...X...x...',
        snare: '....x.......x...',
        hat: 'x.x.x.x.x.x.x.o.',
      },
      {
        name: 'Bメロ',
        energy: 0.88,
        lead: [77, 0, 76, 74, 72, 0, 76, 0, 79, 0, 81, 83, 84, 0, 79, 0],
        arp: [72, 77, 81, 77, 71, 76, 79, 76, 69, 74, 77, 74, 71, 74, 79, 83],
        bass: [41, 0, 41, 48, 40, 0, 40, 47, 45, 0, 45, 52, 43, 0, 43, 47],
        chords: [
          [53, 57, 60, 64],
          [52, 55, 59, 62],
          [57, 60, 64, 67],
          [55, 59, 62, 67],
        ],
        kick: 'X...x.x.X...x...',
        snare: '....x.......x.r.',
        hat: 'x.xxx.x.x.xxx.o.',
      },
      {
        name: 'サビ',
        energy: 1.0,
        crashOnStart: true,
        leadHarmonyOffset: 4, // bright major third harmony in chorus
        lead: [84, 0, 83, 79, 81, 0, 79, 76, 77, 79, 81, 84, 83, 0, 79, 0],
        arp: [76, 79, 84, 79, 74, 79, 83, 79, 72, 76, 81, 76, 74, 79, 83, 86],
        bass: [48, 0, 48, 55, 43, 0, 43, 50, 45, 0, 45, 52, 41, 43, 48, 55],
        chords: [
          [60, 64, 67, 72],
          [55, 59, 62, 67],
          [57, 60, 64, 69],
          [53, 57, 60, 67],
        ],
        kick: 'X..x..x.X..x..x.',
        snare: '....X.......X...',
        hat: 'xxxxxxxxxxxxxxxo',
      },
      {
        name: 'ブリッジ',
        energy: 0.9,
        lead: [81, 0, 79, 0, 77, 76, 74, 0, 76, 0, 79, 0, 83, 81, 79, 0],
        arp: [69, 72, 77, 81, 67, 72, 76, 79, 65, 69, 72, 77, 67, 71, 74, 79],
        bass: [45, 45, 0, 48, 43, 43, 0, 47, 41, 41, 0, 45, 43, 0, 43, 47],
        chords: [
          [57, 60, 64, 69],
          [55, 60, 64, 67],
          [53, 57, 60, 65],
          [55, 59, 62, 67],
        ],
        kick: 'X...X...X...x.x.',
        snare: '....x...r.x.rxXX',
        hat: 'x.x.x.x.x.o.x...',
      },
    ],
  },

  lobby: {
    id: 'lobby',
    label: '教室ロビー',
    mood: '放課後のほのぼのカフェ風',
    bpm: 98,
    swing: 0.16,
    leadWave: 'sine',
    arpWave: 'triangle',
    bassWave: 'sine',
    chordWave: 'sine',
    sections: [
      {
        name: 'Aメロ',
        energy: 0.65,
        lead: [69, 0, 72, 0, 74, 0, 72, 69, 67, 0, 69, 72, 65, 0, 0, 0],
        arp: [0, 65, 0, 69, 0, 64, 0, 67, 0, 62, 0, 65, 0, 64, 67, 0],
        bass: [41, 0, 0, 45, 40, 0, 0, 43, 38, 0, 0, 41, 43, 0, 48, 0],
        chords: [
          [53, 57, 60, 64],
          [52, 55, 59, 62],
          [50, 53, 57, 60],
          [55, 58, 62, 65],
        ],
        kick: 'X.....x.X.......',
        snare: '....x.......x...',
        hat: 'x.x.x.x.x.x.x.o.',
      },
      {
        name: 'Bメロ',
        energy: 0.72,
        lead: [72, 0, 74, 77, 76, 0, 72, 0, 74, 0, 72, 69, 67, 0, 69, 0],
        arp: [65, 69, 72, 69, 64, 67, 72, 67, 62, 65, 69, 65, 67, 70, 74, 70],
        bass: [41, 0, 45, 0, 48, 0, 45, 0, 46, 0, 41, 0, 43, 0, 45, 47],
        chords: [
          [53, 57, 60, 64],
          [48, 52, 55, 59],
          [46, 50, 53, 57],
          [48, 52, 55, 58],
        ],
        kick: 'X..x..x...x...x.',
        snare: '....x.......x..r',
        hat: 'x.x.x.o.x.x.x.x.',
      },
      {
        name: 'サビ',
        energy: 0.82,
        leadHarmonyOffset: 12, // airy octave bell shimmer
        lead: [77, 0, 76, 72, 74, 0, 77, 0, 79, 0, 77, 74, 72, 0, 0, 70],
        arp: [69, 72, 77, 72, 67, 72, 76, 72, 65, 69, 74, 69, 67, 70, 74, 79],
        bass: [41, 0, 41, 48, 43, 0, 43, 50, 45, 0, 45, 52, 43, 0, 48, 0],
        chords: [
          [53, 57, 60, 64],
          [55, 59, 62, 65],
          [57, 60, 64, 67],
          [55, 58, 62, 67],
        ],
        kick: 'X...x...X..x..x.',
        snare: '....x.......x...',
        hat: 'x.xxx.x.x.xxx.o.',
      },
      {
        name: 'ブリッジ',
        energy: 0.68,
        lead: [69, 0, 72, 0, 76, 0, 74, 0, 72, 0, 69, 0, 67, 0, 65, 0],
        arp: [62, 65, 69, 72, 64, 67, 71, 74, 65, 69, 72, 76, 67, 70, 74, 72],
        bass: [38, 0, 45, 0, 40, 0, 47, 0, 41, 0, 48, 0, 43, 0, 48, 43],
        chords: [
          [50, 53, 57, 60],
          [52, 55, 59, 62],
          [53, 57, 60, 64],
          [55, 58, 62, 64],
        ],
        kick: 'X.....x...x.....',
        snare: '....x...r...x.r.',
        hat: 'x...x.x.x...x.o.',
      },
    ],
  },

  race: {
    id: 'race',
    label: 'レース',
    mood: '疾走感ある体育祭ダッシュ',
    bpm: 148,
    swing: 0.0,
    leadWave: 'triangle',
    arpWave: 'square',
    bassWave: 'sawtooth',
    chordWave: 'triangle',
    sections: [
      {
        name: 'スタート',
        energy: 0.9,
        crashOnStart: true,
        lead: [79, 0, 83, 86, 84, 83, 79, 0, 81, 0, 83, 86, 83, 79, 76, 0],
        arp: [67, 71, 74, 79, 67, 72, 76, 79, 69, 72, 76, 81, 67, 71, 74, 79],
        bass: [43, 43, 50, 43, 48, 48, 55, 48, 45, 45, 52, 45, 43, 45, 47, 50],
        chords: [
          [55, 59, 62, 67],
          [60, 64, 67, 72],
          [57, 60, 64, 69],
          [55, 59, 62, 67],
        ],
        kick: 'X...X...X...X...',
        snare: '....X.......X...',
        hat: 'x.xxx.xxx.xxx.xo',
      },
      {
        name: 'ダッシュ',
        energy: 0.95,
        lead: [84, 83, 81, 79, 83, 0, 86, 0, 88, 86, 84, 83, 81, 0, 78, 0],
        arp: [72, 76, 79, 84, 71, 74, 79, 83, 69, 72, 76, 81, 74, 78, 81, 86],
        bass: [48, 55, 48, 55, 47, 55, 47, 55, 45, 52, 45, 52, 42, 45, 50, 45],
        chords: [
          [60, 64, 67, 72],
          [59, 62, 67, 71],
          [57, 60, 64, 69],
          [54, 57, 62, 66],
        ],
        kick: 'X..xX...X..xX...',
        snare: '....X..x....X.r.',
        hat: 'xxxxxxxxxxxxxxxx',
      },
      {
        name: 'サビ',
        energy: 1.0,
        crashOnStart: true,
        leadHarmonyOffset: 4,
        lead: [86, 0, 86, 84, 83, 84, 86, 0, 88, 0, 86, 83, 84, 83, 81, 79],
        arp: [74, 79, 83, 86, 72, 76, 79, 84, 76, 79, 83, 88, 74, 78, 81, 86],
        bass: [43, 50, 43, 50, 48, 55, 48, 55, 40, 47, 40, 47, 42, 45, 50, 50],
        chords: [
          [55, 59, 62, 67],
          [60, 64, 67, 72],
          [52, 55, 59, 64],
          [50, 54, 57, 62],
        ],
        kick: 'X.x.X.x.X.x.X.x.',
        snare: '....X.......X..x',
        hat: 'xxxoxxxoxxxoxxxo',
      },
      {
        name: 'ラストスパート',
        energy: 1.0,
        lead: [83, 84, 86, 88, 86, 0, 83, 0, 84, 83, 81, 79, 86, 0, 91, 0],
        arp: [71, 74, 79, 83, 72, 76, 79, 84, 69, 72, 76, 81, 74, 78, 81, 86],
        bass: [47, 47, 47, 50, 48, 48, 48, 55, 45, 45, 45, 52, 50, 50, 50, 50],
        chords: [
          [59, 62, 67, 71],
          [60, 64, 67, 72],
          [57, 60, 64, 69],
          [50, 54, 57, 62],
        ],
        kick: 'X...X...X.x.X.x.',
        snare: '....X...r.x.XXXX',
        hat: 'x.x.x.x.x.x.o.o.',
      },
    ],
  },

  survival: {
    id: 'survival',
    label: 'サバイバル',
    mood: 'スリル満点ショーダウン',
    bpm: 134,
    swing: 0.02,
    leadWave: 'sawtooth',
    arpWave: 'triangle',
    bassWave: 'sawtooth',
    chordWave: 'triangle',
    sections: [
      {
        name: '導入',
        energy: 0.8,
        crashOnStart: true,
        lead: [69, 0, 72, 74, 76, 0, 74, 72, 70, 0, 74, 77, 76, 0, 72, 69],
        arp: [62, 65, 69, 74, 62, 65, 69, 74, 65, 70, 74, 77, 64, 69, 72, 76],
        bass: [38, 0, 38, 45, 38, 0, 41, 45, 46, 0, 46, 41, 45, 0, 40, 45],
        chords: [
          [50, 53, 57, 62],
          [50, 53, 57, 62],
          [46, 50, 53, 58],
          [45, 49, 52, 57],
        ],
        kick: 'X..x..X...x.X...',
        snare: '....X.......X...',
        hat: 'x.xxx.x.x.xxx.o.',
      },
      {
        name: '緊迫',
        energy: 0.9,
        lead: [77, 0, 76, 74, 77, 0, 81, 0, 79, 77, 76, 74, 76, 0, 73, 0],
        arp: [65, 69, 74, 77, 67, 70, 74, 79, 64, 67, 72, 76, 64, 69, 73, 76],
        bass: [41, 41, 48, 41, 43, 43, 50, 43, 48, 48, 43, 48, 45, 45, 49, 45],
        chords: [
          [53, 57, 60, 65],
          [55, 58, 62, 67],
          [48, 52, 55, 60],
          [45, 49, 52, 57],
        ],
        kick: 'X.x...X.X..x..X.',
        snare: '....X..x....X.r.',
        hat: 'xxoxxxoxxxoxxxox',
      },
      {
        name: 'クライマックス',
        energy: 1.0,
        crashOnStart: true,
        leadHarmonyOffset: 3, // thrilling minor third harmony
        lead: [81, 0, 79, 77, 79, 81, 82, 0, 84, 82, 81, 79, 81, 0, 77, 0],
        arp: [69, 72, 77, 81, 70, 74, 79, 82, 67, 70, 76, 79, 69, 74, 77, 81],
        bass: [46, 53, 46, 53, 43, 50, 43, 50, 48, 55, 48, 55, 45, 49, 52, 57],
        chords: [
          [58, 62, 65, 70],
          [55, 58, 62, 67],
          [48, 52, 55, 60],
          [45, 49, 52, 57],
        ],
        kick: 'X.x.X.x.X.x.X.x.',
        snare: '....X..x....X..x',
        hat: 'xxxxxxxxxxxxxxxx',
      },
      {
        name: 'ブレイク',
        energy: 0.86,
        lead: [74, 0, 76, 77, 79, 0, 77, 76, 74, 72, 70, 69, 73, 0, 76, 0],
        arp: [62, 65, 69, 74, 67, 70, 74, 79, 65, 69, 72, 77, 64, 69, 73, 76],
        bass: [38, 0, 45, 0, 43, 0, 50, 0, 46, 0, 41, 0, 45, 45, 45, 49],
        chords: [
          [50, 53, 57, 62],
          [55, 58, 62, 67],
          [46, 50, 53, 58],
          [45, 49, 52, 57],
        ],
        kick: 'X...X...X...x.x.',
        snare: '....X...r.x.rxXX',
        hat: 'x.x.x.x.x.o.x.o.',
      },
    ],
  },
};

export const PLAYABLE_BGM_LIST: PlayableBgmTrack[] = ['title', 'lobby', 'race', 'survival'];
