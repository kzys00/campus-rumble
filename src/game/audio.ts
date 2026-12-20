import { AudioSettings } from '../types/game';
import { BGM_TRACKS, BgmTrack, midiToFreq, PlayableBgmTrack } from './bgmData';

export type { BgmTrack, PlayableBgmTrack };

export interface BgmStatus {
  track: BgmTrack;
  isPreview: boolean;
  sectionIndex: number;
  sectionName: string;
  totalSections: number;
}

/**
 * Multi-layer procedural Web Audio API synthesizer for Campus Rumble.
 * Uses lookahead scheduling across 64-step (A/B/Chorus/Bridge) arrangements
 * with harmony voices, warm filtered chords, arpeggios, echo send, and
 * synthesized percussion so music stays lively and never monotonous.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private echoSend: GainNode | null = null;
  private seGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private settings: AudioSettings;

  private sceneTrack: BgmTrack = 'none';
  private previewTrack: PlayableBgmTrack | null = null;

  private schedulerTimer: number | null = null;
  private nextNoteTime = 0;
  private step = 0;
  private loopCount = 0;
  private lastSectionIdx = -1;
  private statusListeners = new Set<(status: BgmStatus) => void>();

  constructor(initial: AudioSettings) {
    this.settings = { ...initial };
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Master BGM bus with gentle warmth filter + spacious hall echo send
      this.bgmGain = this.ctx.createGain();
      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = 'lowpass';
      this.bgmFilter.frequency.value = 5200;
      this.bgmFilter.Q.value = 0.6;

      this.echoSend = this.ctx.createGain();
      this.echoSend.gain.value = 0.18;
      const delay = this.ctx.createDelay(0.6);
      delay.delayTime.value = 0.24;
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2400;
      const delayFeedback = this.ctx.createGain();
      delayFeedback.gain.value = 0.32;

      this.bgmFilter.connect(this.bgmGain);
      this.echoSend.connect(delay);
      delay.connect(delayFilter);
      delayFilter.connect(delayFeedback);
      delayFeedback.connect(delay);
      delayFilter.connect(this.bgmGain);
      this.bgmGain.connect(this.ctx.destination);

      this.seGain = this.ctx.createGain();
      this.seGain.connect(this.ctx.destination);

      // Shared white-noise buffer for crisp procedural drums
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * 1.2);
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      this.applyVolumes();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const active = this.getActiveTrack();
    if (active !== 'none' && this.schedulerTimer === null) {
      this.startScheduler();
    }
  }

  public updateSettings(next: AudioSettings): void {
    this.settings = { ...next };
    this.applyVolumes();
  }

  private getActiveTrack(): BgmTrack {
    return this.previewTrack ?? this.sceneTrack;
  }

  public getBgmStatus(): BgmStatus {
    const track = this.getActiveTrack();
    if (track === 'none') {
      return {
        track: 'none',
        isPreview: false,
        sectionIndex: 0,
        sectionName: '',
        totalSections: 0,
      };
    }
    const def = BGM_TRACKS[track];
    const sectionIndex = Math.floor((this.step % 64) / 16);
    return {
      track,
      isPreview: this.previewTrack !== null,
      sectionIndex,
      sectionName: def.sections[sectionIndex]?.name ?? '',
      totalSections: def.sections.length,
    };
  }

  public subscribeBgmStatus(cb: (status: BgmStatus) => void): () => void {
    this.statusListeners.add(cb);
    cb(this.getBgmStatus());
    return () => {
      this.statusListeners.delete(cb);
    };
  }

  private emitStatus(): void {
    const snap = this.getBgmStatus();
    for (const cb of this.statusListeners) {
      cb(snap);
    }
  }

  private applyVolumes(): void {
    if (!this.bgmGain || !this.seGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    const bgmVol =
      this.settings.masterMuted || this.settings.bgmMuted ? 0 : this.settings.bgmVolume * 0.28;
    const seVol =
      this.settings.masterMuted || this.settings.seMuted ? 0 : this.settings.seVolume * 0.45;
    this.bgmGain.gain.setTargetAtTime(bgmVol, now, 0.035);
    this.seGain.gain.setTargetAtTime(seVol, now, 0.02);
  }

  public setBgm(track: BgmTrack): void {
    if (this.sceneTrack === track && this.previewTrack === null) return;
    this.sceneTrack = track;
    if (this.previewTrack !== null) return; // keep auditioning until preview stopped
    this.restartActiveTrack();
  }

  public startPreview(track: PlayableBgmTrack): void {
    this.unlock();
    this.previewTrack = track;
    this.restartActiveTrack();
  }

  public stopPreview(): void {
    if (this.previewTrack === null) return;
    this.previewTrack = null;
    this.restartActiveTrack();
  }

  private restartActiveTrack(): void {
    this.step = 0;
    this.loopCount = 0;
    this.lastSectionIdx = -1;
    this.stopScheduler();
    const active = this.getActiveTrack();
    if (active !== 'none' && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.startScheduler();
    }
    this.emitStatus();
  }

  private stopScheduler(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private startScheduler(): void {
    this.stopScheduler();
    if (!this.ctx) return;
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    const lookaheadSec = 0.14;

    this.schedulerTimer = window.setInterval(() => {
      if (!this.ctx || !this.bgmFilter || this.ctx.state !== 'running') return;
      const track = this.getActiveTrack();
      if (track === 'none') {
        this.stopScheduler();
        return;
      }
      const def = BGM_TRACKS[track];
      const sixteenthSec = 60 / def.bpm / 4;

      // Guard against huge catch-up bursts after tab throttling
      if (this.nextNoteTime < this.ctx.currentTime - 0.25) {
        this.nextNoteTime = this.ctx.currentTime + 0.04;
      }

      while (this.nextNoteTime < this.ctx.currentTime + lookaheadSec) {
        const swingOffset = this.step % 2 === 1 ? sixteenthSec * def.swing : 0;
        const scheduleTime = this.nextNoteTime + swingOffset;
        this.scheduleStep(track, this.step, this.loopCount, scheduleTime, sixteenthSec);

        this.step++;
        if (this.step >= 64) {
          this.step = 0;
          this.loopCount++;
        }
        this.nextNoteTime += sixteenthSec;
      }
    }, 25);
  }

  private scheduleStep(
    track: PlayableBgmTrack,
    globalStep: number,
    loopCount: number,
    time: number,
    stepDur: number
  ): void {
    if (!this.ctx || !this.bgmFilter || !this.echoSend) return;
    if (this.settings.masterMuted || this.settings.bgmMuted) return;

    const def = BGM_TRACKS[track];
    const sectionIdx = Math.floor(globalStep / 16);
    const s = globalStep % 16;
    const sec = def.sections[sectionIdx];
    const chordIdx = Math.floor(s / 4);
    const beatPos = s % 4;
    const isAltLoop = loopCount % 2 === 1;

    if (sectionIdx !== this.lastSectionIdx) {
      this.lastSectionIdx = sectionIdx;
      const cutoff = 3200 + sec.energy * 3600 + (isAltLoop ? 450 : 0);
      this.bgmFilter.frequency.setTargetAtTime(cutoff, time, 0.08);
      this.emitStatus();
    }

    // 1. Crash shimmer on section downbeats
    if (s === 0 && (sec.crashOnStart || (isAltLoop && sectionIdx === 2))) {
      this.playCrash(time, 0.14 * sec.energy);
    }

    // 2. Drums (kick, snare, closed/open hat)
    const kickChar = sec.kick[s] ?? '.';
    if (kickChar === 'X' || kickChar === 'x') {
      this.playKick(time, kickChar === 'X' ? 0.56 : 0.36);
    }

    const snareChar = sec.snare[s] ?? '.';
    if (snareChar === 'X' || snareChar === 'x') {
      this.playSnare(time, snareChar === 'X' ? 0.28 : 0.18, track === 'lobby');
    } else if (snareChar === 'r') {
      // Energetic double-stroke snare fill
      this.playSnare(time, 0.16, track === 'lobby');
      this.playSnare(time + stepDur * 0.5, 0.22, track === 'lobby');
    }

    const hatChar = sec.hat[s] ?? '.';
    if (hatChar === 'x') {
      this.playHat(time, 0.055 + (s % 2 === 0 ? 0.025 : 0), false);
    } else if (hatChar === 'o') {
      this.playHat(time, 0.095, true);
    }

    // Extra tambourine / ghost shaker on alternate loops in energetic sections
    if (isAltLoop && sec.energy >= 0.85 && s % 2 === 1) {
      this.playHat(time, 0.032, false);
    }

    // 3. Warm electric-piano / brass chord stabs on beat starts & gentle offbeats
    const chord = sec.chords[chordIdx];
    if (chord && chord.length > 0) {
      if (beatPos === 0) {
        this.playChord(chord, def.chordWave, time, stepDur * 3.1, 0.08 * sec.energy);
      } else if (beatPos === 2 && (sectionIdx === 2 || track === 'race')) {
        // Syncopated rhythmic stab in chorus / race
        this.playChord(chord, def.chordWave, time, stepDur * 1.15, 0.06 * sec.energy);
      }
    }

    // 4. Bouncy bassline with subtle octave lift on alternate passes
    const bassMidi = sec.bass[s];
    if (bassMidi > 0) {
      const shiftedBass = isAltLoop && sectionIdx === 2 && beatPos === 3 ? bassMidi + 12 : bassMidi;
      this.playFilteredTone(
        this.bgmFilter,
        midiToFreq(shiftedBass),
        def.bassWave,
        time,
        stepDur * (track === 'lobby' ? 1.8 : 0.92),
        0.27,
        track === 'race' || track === 'survival' ? 680 : 520
      );
    }

    // 5. Sparkling marimba/bell counter-melody arpeggio
    const arpMidi = sec.arp[s];
    if (arpMidi > 0) {
      const arpLift = isAltLoop && sectionIdx !== 0 ? 12 : 0;
      const arpGain = sectionIdx === 0 ? 0.065 : 0.095;
      const arpNode = this.playFilteredTone(
        this.bgmFilter,
        midiToFreq(arpMidi + arpLift),
        def.arpWave,
        time,
        stepDur * 0.72,
        arpGain,
        3600
      );
      if (arpNode) arpNode.connect(this.echoSend);
    }

    // 6. Expressive dual-oscillator lead melody + chorus harmony
    const leadMidi = sec.lead[s];
    if (leadMidi > 0) {
      // Sustain slightly longer when followed by a rest
      let holdSteps = 1;
      while (s + holdSteps < 16 && sec.lead[s + holdSteps] === 0 && holdSteps < 3) {
        holdSteps++;
      }
      const leadDur = stepDur * (0.78 + (holdSteps - 1) * 0.65);
      const baseFreq = midiToFreq(leadMidi);
      const leadGain = 0.2 * (0.85 + sec.energy * 0.2);

      const leadOut = this.playWarmLead(baseFreq, def.leadWave, time, leadDur, leadGain);
      if (leadOut) leadOut.connect(this.echoSend);

      // Harmony third/octave lift in chorus or alternate loops
      const harmonySemi = sec.leadHarmonyOffset ?? (isAltLoop && sectionIdx === 1 ? 12 : 0);
      if (harmonySemi > 0) {
        const harmFreq = midiToFreq(leadMidi + harmonySemi);
        this.playFilteredTone(
          this.bgmFilter,
          harmFreq,
          'sine',
          time,
          leadDur * 0.92,
          0.085,
          4400
        );
      }
    }
  }

  private playWarmLead(
    freq: number,
    wave: OscillatorType,
    startTime: number,
    duration: number,
    peakGain: number
  ): GainNode | null {
    if (!this.ctx || !this.bgmFilter) return null;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = wave;
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 1.004, startTime); // slight chorus warmth

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(5400, freq * 4.5), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(900, freq * 2.1), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.014);
    gain.gain.exponentialRampToValueAtTime(peakGain * 0.55, startTime + Math.min(0.09, duration * 0.5));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmFilter);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.03);
    osc2.stop(startTime + duration + 0.03);
    return gain;
  }

  private playChord(
    midiNotes: number[],
    wave: OscillatorType,
    startTime: number,
    duration: number,
    perVoiceGain: number
  ): void {
    if (!this.ctx || !this.bgmFilter) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2100, startTime);
    filter.frequency.exponentialRampToValueAtTime(950, startTime + duration);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(perVoiceGain, startTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    filter.connect(g);
    g.connect(this.bgmFilter);

    for (const midi of midiNotes) {
      const osc = this.ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(midiToFreq(midi), startTime);
      osc.connect(filter);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.03);
    }
  }

  private playFilteredTone(
    dest: AudioNode,
    freq: number,
    type: OscillatorType,
    startTime: number,
    duration: number,
    peakGain: number,
    cutoffHz: number
  ): GainNode | null {
    if (!this.ctx) return null;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(peakGain, startTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(g);
    g.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
    return g;
  }

  private playKick(time: number, peakGain: number): void {
    if (!this.ctx || !this.bgmFilter) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);

    g.gain.setValueAtTime(peakGain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

    osc.connect(g);
    g.connect(this.bgmFilter);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  private playSnare(time: number, peakGain: number, softRim: boolean): void {
    if (!this.ctx || !this.bgmFilter || !this.noiseBuffer) return;

    // Noise burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(softRim ? 2600 : 1900, time);
    filter.Q.setValueAtTime(softRim ? 1.8 : 0.9, time);

    const g = this.ctx.createGain();
    const dur = softRim ? 0.065 : 0.13;
    g.gain.setValueAtTime(peakGain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.bgmFilter);
    src.start(time);
    src.stop(time + dur + 0.02);

    // Body tone
    this.playTone(this.bgmFilter, softRim ? 280 : 185, 'triangle', time, 0.055, peakGain * 0.45, 110);
  }

  private playHat(time: number, peakGain: number, open: boolean): void {
    if (!this.ctx || !this.bgmFilter || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6800, time);

    const dur = open ? 0.16 : 0.04;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(peakGain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.bgmFilter);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  private playCrash(time: number, peakGain: number): void {
    if (!this.ctx || !this.bgmFilter || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(4200, time);

    const dur = 0.72;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(peakGain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.bgmFilter);
    src.start(time);
    src.stop(time + dur + 0.03);
  }

  private playTone(
    dest: AudioNode,
    freq: number,
    type: OscillatorType,
    startTime: number,
    duration: number,
    peakGain: number,
    endFreq?: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);
    }
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(peakGain, startTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(g);
    g.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private readySe(): AudioContext | null {
    if (!this.ctx || !this.seGain) return null;
    if (this.ctx.state !== 'running') return null;
    if (this.settings.masterMuted || this.settings.seMuted) return null;
    return this.ctx;
  }

  public playClick(): void {
    const ctx = this.readySe();
    if (!ctx || !this.seGain) return;
    const now = ctx.currentTime;
    this.playTone(this.seGain, 660, 'triangle', now, 0.07, 0.25, 880);
  }

  public playJump(): void {
    const ctx = this.readySe();
    if (!ctx || !this.seGain) return;
    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.14;
    this.playTone(this.seGain, 280 * jitter, 'sine', now, 0.15, 0.4, 590 * jitter);
  }

  public playDive(): void {
    const ctx = this.readySe();
    if (!ctx || !this.seGain) return;
    const now = ctx.currentTime;
    this.playTone(this.seGain, 480, 'triangle', now, 0.18, 0.35, 180);
  }

  public playGrab(): void {
    const ctx = this.readySe();
    if (!ctx || !this.seGain) return;
    const now = ctx.currentTime;
    this.playTone(this.seGain, 240, 'square', now, 0.06, 0.16, 360);
  }

  public playBump(): void {
    const ctx = this.readySe();
    if (!ctx || !this.seGain) return;
    const now = ctx.currentTime;
    this.playTone(this.seGain, 170, 'sawtooth', now, 0.14, 0.35, 65);
  }

  public playDoorBreak(): void {
    const ctx = this.readySe();
    if (!ctx || !this.seGain) return;
    const now = ctx.currentTime;
    this.playTone(this.seGain, 520, 'triangle', now, 0.09, 0.32, 220);
    this.playTone(this.seGain, 320, 'square', now + 0.04, 0.12, 0.18, 120);
  }

  public playFall(): void {
    const ctx = this.readySe();
    if (!ctx || !this.seGain) return;
    const now = ctx.currentTime;
    this.playTone(this.seGain, 440, 'sine', now, 0.35, 0.3, 120);
  }

  public playGoal(): void {
    const ctx = this.readySe();
    if (!ctx || !this.seGain) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.playTone(this.seGain!, f, 'triangle', now + i * 0.09, 0.24, 0.35);
    });
  }

  public playTailSteal(): void {
    const ctx = this.readySe();
    if (!ctx || !this.seGain) return;
    const now = ctx.currentTime;
    this.playTone(this.seGain, 587.33, 'triangle', now, 0.08, 0.35, 987.77);
    this.playTone(this.seGain, 1046.5, 'sine', now + 0.06, 0.12, 0.28);
  }

  public playCountdownTick(final = false): void {
    const ctx = this.readySe();
    if (!ctx || !this.seGain) return;
    const now = ctx.currentTime;
    if (final) {
      this.playTone(this.seGain, 1046.5, 'triangle', now, 0.38, 0.42);
      this.playTone(this.seGain, 1318.5, 'sine', now + 0.02, 0.36, 0.28);
    } else {
      this.playTone(this.seGain, 587.33, 'triangle', now, 0.1, 0.3);
    }
  }

  /** Japanese school chime (Kin-kon-kan-kon) */
  public playSchoolChime(): void {
    const ctx = this.readySe();
    if (!ctx || !this.seGain) return;
    const now = ctx.currentTime;
    const notes = [659.25, 523.25, 587.33, 392.0];
    notes.forEach((f, i) => {
      this.playTone(this.seGain!, f, 'sine', now + i * 0.28, 0.45, 0.3);
    });
  }

  public playEmote(): void {
    const ctx = this.readySe();
    if (!ctx || !this.seGain) return;
    const now = ctx.currentTime;
    this.playTone(this.seGain, 523.25, 'sine', now, 0.08, 0.28, 783.99);
    this.playTone(this.seGain, 783.99, 'sine', now + 0.08, 0.1, 0.25, 1046.5);
  }

  public dispose(): void {
    this.stopScheduler();
    this.statusListeners.clear();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
