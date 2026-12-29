import type { EggSoundKind } from "@/types";
import { BGM_TRACKS, type BgmPlayOptions, type BgmTrackId } from "@/lib/bgm";

const BGM_MIX_LEVEL = 0.7;
const DEFAULT_AMBIENCE_LEVEL = 0.065;

interface ActiveBgmChannel {
  trackId: BgmTrackId;
  audio: HTMLAudioElement;
  trackGain: number;
  /** Normalized 0..1 envelope factor controlled by fade animations */
  fadeFactor: number;
  rafId: number | null;
  mediaSource: MediaElementAudioSourceNode | null;
  gainNode: GainNode | null;
}

class CozyAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceSource: AudioBufferSourceNode | null = null;
  private muted = false;
  private ambienceEnabled = false;
  private ambienceLevel = DEFAULT_AMBIENCE_LEVEL;
  private volume = 0.75;
  private bgmVolume = 0.75;
  private mediaVolumeReadOnly: boolean | null = null;

  private activeBgm: ActiveBgmChannel | null = null;
  private goldenWormChoirAudio: HTMLAudioElement | null = null;
  private fadingOutChannels = new Set<ActiveBgmChannel>();
  private targetTrackId: BgmTrackId | null = null;
  private bgmTransitionToken = 0;
  private bgmDelayTimer: number | null = null;
  private dripTimers: number[] = [];
  private unlockListenersBound = false;
  private pendingUnlockFadeInMs = 800;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") {
      return null;
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) {
        return null;
      }
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private get outputNode(): AudioNode | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    return this.masterGain ?? ctx.destination;
  }

  public setVolume(nextVolume: number): void {
    this.volume = Math.min(1, Math.max(0, nextVolume));
    if (this.masterGain && this.ctx) {
      const target = this.muted ? 0 : this.volume;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }
    this.syncAllBgmVolumes();
  }

  public setBgmVolume(nextBgmVolume: number): void {
    this.bgmVolume = Math.min(1, Math.max(0, nextBgmVolume));
    this.syncAllBgmVolumes();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const target = muted ? 0 : this.volume;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }
    if (this.ambienceGain && this.ctx) {
      const target = !muted && this.ambienceEnabled ? this.ambienceLevel : 0.0001;
      this.ambienceGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }
    this.syncAllBgmVolumes();
    if (!muted && this.activeBgm && this.activeBgm.audio.paused) {
      void this.tryStartChannelAudio(this.activeBgm, 500);
    }
  }

  public setAmbienceLevel(level: number): void {
    this.ambienceLevel = Math.min(0.16, Math.max(0.01, level));
    if (this.ambienceGain && this.ctx) {
      const target =
        this.ambienceEnabled && !this.muted ? this.ambienceLevel : 0.0001;
      this.ambienceGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.45);
    }
  }

  public resetAmbienceLevel(): void {
    this.setAmbienceLevel(DEFAULT_AMBIENCE_LEVEL);
  }

  private isMediaVolumeReadOnly(): boolean {
    if (this.mediaVolumeReadOnly !== null) return this.mediaVolumeReadOnly;
    if (typeof window === "undefined") return false;
    try {
      const probe = new Audio();
      probe.volume = 0.5;
      this.mediaVolumeReadOnly = Math.abs(probe.volume - 0.5) > 0.05;
    } catch {
      this.mediaVolumeReadOnly = false;
    }
    return this.mediaVolumeReadOnly;
  }

  private attachWebAudioGainIfNeeded(channel: ActiveBgmChannel): void {
    if (channel.gainNode || !this.isMediaVolumeReadOnly()) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const source = ctx.createMediaElementSource(channel.audio);
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain);
      gain.connect(ctx.destination);
      channel.mediaSource = source;
      channel.gainNode = gain;
    } catch {
      // Fall back to HTMLAudioElement.volume if MediaElementSource cannot attach
    }
  }

  private computeChannelVolume(channel: ActiveBgmChannel): number {
    if (this.muted) return 0;
    const raw =
      this.volume *
      this.bgmVolume *
      BGM_MIX_LEVEL *
      channel.trackGain *
      channel.fadeFactor;
    return Math.min(1, Math.max(0, raw));
  }

  private applyChannelVolume(channel: ActiveBgmChannel): void {
    const level = this.computeChannelVolume(channel);
    if (channel.gainNode && this.ctx) {
      channel.gainNode.gain.setTargetAtTime(level, this.ctx.currentTime, 0.02);
      channel.audio.muted = this.muted || level <= 0.0001;
    } else {
      channel.audio.muted = this.muted;
      channel.audio.volume = level;
    }
  }

  private syncAllBgmVolumes(): void {
    if (this.activeBgm) {
      this.applyChannelVolume(this.activeBgm);
    }
    for (const ch of this.fadingOutChannels) {
      this.applyChannelVolume(ch);
    }
  }

  private clearScheduledBgmTimers(): void {
    if (this.bgmDelayTimer !== null) {
      window.clearTimeout(this.bgmDelayTimer);
      this.bgmDelayTimer = null;
    }
    for (const timerId of this.dripTimers) {
      window.clearTimeout(timerId);
    }
    this.dripTimers = [];
  }

  private stopChannelImmediately(channel: ActiveBgmChannel): void {
    if (channel.rafId !== null) {
      window.cancelAnimationFrame(channel.rafId);
      channel.rafId = null;
    }
    channel.audio.pause();
    channel.mediaSource?.disconnect();
    channel.gainNode?.disconnect();
    channel.mediaSource = null;
    channel.gainNode = null;
    channel.audio.removeAttribute("src");
    channel.audio.load();
    this.fadingOutChannels.delete(channel);
  }

  private animateChannelFade(
    channel: ActiveBgmChannel,
    from: number,
    to: number,
    durationMs: number,
    onDone?: () => void,
  ): void {
    if (channel.rafId !== null) {
      window.cancelAnimationFrame(channel.rafId);
      channel.rafId = null;
    }
    if (durationMs <= 16) {
      channel.fadeFactor = to;
      this.applyChannelVolume(channel);
      onDone?.();
      return;
    }

    const startTime = performance.now();
    channel.fadeFactor = from;
    this.applyChannelVolume(channel);

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      // Smooth ease-in-out curve
      const eased =
        progress < 0.5
          ? 2 * progress * progress
          : 1 - Math.pow(-2 * progress + 2, 2) / 2;
      channel.fadeFactor = from + (to - from) * eased;
      this.applyChannelVolume(channel);

      if (progress < 1) {
        channel.rafId = window.requestAnimationFrame(step);
      } else {
        channel.rafId = null;
        onDone?.();
      }
    };

    channel.rafId = window.requestAnimationFrame(step);
  }

  private fadeOutChannel(channel: ActiveBgmChannel, fadeOutMs: number): void {
    this.fadingOutChannels.add(channel);
    const startFactor = channel.fadeFactor;
    if (startFactor <= 0.001 || channel.audio.paused) {
      this.stopChannelImmediately(channel);
      return;
    }
    this.animateChannelFade(channel, startFactor, 0, fadeOutMs, () => {
      this.stopChannelImmediately(channel);
    });
  }

  private bindAutoplayUnlock(): void {
    if (this.unlockListenersBound || typeof window === "undefined") return;
    this.unlockListenersBound = true;

    const handleUnlock = () => {
      this.unbindAutoplayUnlock();
      if (this.ctx && this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      if (this.activeBgm && this.activeBgm.audio.paused && !this.muted) {
        void this.tryStartChannelAudio(
          this.activeBgm,
          this.pendingUnlockFadeInMs,
        );
      }
    };

    this.unlockHandler = handleUnlock;
    window.addEventListener("pointerdown", handleUnlock, { capture: true });
    window.addEventListener("keydown", handleUnlock, { capture: true });
    window.addEventListener("touchstart", handleUnlock, { capture: true });
  }

  private unlockHandler: (() => void) | null = null;

  private unbindAutoplayUnlock(): void {
    if (!this.unlockListenersBound || !this.unlockHandler) return;
    this.unlockListenersBound = false;
    window.removeEventListener("pointerdown", this.unlockHandler, {
      capture: true,
    });
    window.removeEventListener("keydown", this.unlockHandler, {
      capture: true,
    });
    window.removeEventListener("touchstart", this.unlockHandler, {
      capture: true,
    });
    this.unlockHandler = null;
  }

  private async tryStartChannelAudio(
    channel: ActiveBgmChannel,
    fadeInMs: number,
  ): Promise<void> {
    this.attachWebAudioGainIfNeeded(channel);
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    channel.fadeFactor = 0;
    this.applyChannelVolume(channel);
    try {
      await channel.audio.play();
      if (this.activeBgm !== channel) {
        this.stopChannelImmediately(channel);
        return;
      }
      this.animateChannelFade(channel, 0, 1, fadeInMs);
    } catch {
      // Browser blocked autoplay before user gesture; retry on first gesture
      if (this.activeBgm === channel) {
        this.pendingUnlockFadeInMs = fadeInMs;
        this.bindAutoplayUnlock();
      }
    }
  }

  /**
   * Switch or stop background music smoothly.
   * Passing the same trackId (without restart: true) preserves continuous playback.
   */
  public playBgm(
    trackId: BgmTrackId | null,
    options?: BgmPlayOptions,
  ): void {
    if (typeof window === "undefined") return;

    const fadeOutMs = options?.fadeOutMs ?? 900;
    const fadeInMs = options?.fadeInMs ?? 1100;
    const delayMs = options?.delayMs ?? 0;
    const restart = options?.restart ?? false;

    if (!restart && this.targetTrackId === trackId) {
      // If same track is already active (or scheduled) and just blocked by autoplay, keep it seamlessly
      if (
        trackId !== null &&
        this.activeBgm?.trackId === trackId &&
        this.activeBgm.audio.paused &&
        !this.muted
      ) {
        void this.tryStartChannelAudio(this.activeBgm, fadeInMs);
      }
      return;
    }

    this.targetTrackId = trackId;
    const token = ++this.bgmTransitionToken;
    this.clearScheduledBgmTimers();

    if (this.activeBgm) {
      const previous = this.activeBgm;
      this.activeBgm = null;
      this.fadeOutChannel(previous, fadeOutMs);
    }

    if (trackId === null) {
      return;
    }

    const startTargetTrack = () => {
      if (this.bgmTransitionToken !== token) return;
      const meta = BGM_TRACKS[trackId];
      if (!meta) return;

      const audio = new Audio(meta.src);
      audio.loop = true;
      audio.preload = "auto";
      audio.volume = 0;

      const channel: ActiveBgmChannel = {
        trackId,
        audio,
        trackGain: meta.gain ?? 1,
        fadeFactor: 0,
        rafId: null,
        mediaSource: null,
        gainNode: null,
      };
      this.activeBgm = channel;
      void this.tryStartChannelAudio(channel, fadeInMs);
    };

    if (delayMs > 0) {
      if (options?.bloodDripBeforeStart) {
        const dripOffsets = [450, 1450, 2400].filter((ms) => ms < delayMs);
        for (const offsetMs of dripOffsets) {
          const timerId = window.setTimeout(() => {
            if (this.bgmTransitionToken !== token) return;
            this.playBloodDrip();
          }, offsetMs);
          this.dripTimers.push(timerId);
        }
      }
      this.bgmDelayTimer = window.setTimeout(() => {
        this.bgmDelayTimer = null;
        startTargetTrack();
      }, delayMs);
    } else {
      startTargetTrack();
    }
  }

  public stopBgm(fadeOutMs = 800): void {
    this.playBgm(null, { fadeOutMs });
  }

  public playBloodDrip(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Soft hollow water/blood drop plink (pitched downward then tiny resonant bubble)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(620 + Math.random() * 90, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.065);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.11);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);

    osc.connect(gain);
    gain.connect(this.outputNode ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public setAmbience(enabled: boolean): void {
    this.ambienceEnabled = enabled;
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }

    if (enabled && !this.ambienceSource) {
      // Synthesize gentle winter wind + soft low-pass filtered noise
      const bufferSize = ctx.sampleRate * 4;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i += 1) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 2.2;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 340;
      filter.Q.value = 0.7;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.outputNode ?? ctx.destination);
      source.start();

      this.ambienceSource = source;
      this.ambienceGain = gain;
    }

    if (this.ambienceGain) {
      const target = enabled && !this.muted ? this.ambienceLevel : 0.0001;
      this.ambienceGain.gain.setTargetAtTime(target, ctx.currentTime, 0.35);
    }
  }

  public playFindChime(foundCount: number): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Warm pentatonic music-box notes
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const baseIdx = foundCount % (scale.length - 1);
    const notes = [scale[baseIdx] ?? 523.25, scale[baseIdx + 1] ?? 659.25, 1046.5];

    notes.forEach((freq, i) => {
      const start = ctx.currentTime + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.45);

      osc.connect(gain);
      gain.connect(this.outputNode ?? ctx.destination);
      osc.start(start);
      osc.stop(start + 0.48);
    });
  }

  public playCompleteFanfare(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const melody = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    melody.forEach((freq, i) => {
      const start = ctx.currentTime + i * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.75);

      osc.connect(gain);
      gain.connect(this.outputNode ?? ctx.destination);
      osc.start(start);
      osc.stop(start + 0.8);
    });
  }

  public playWoodTap(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.06);

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(this.outputNode ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playHintPing(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(698.46, now);
    osc.frequency.exponentialRampToValueAtTime(932.33, now + 0.18);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    osc.connect(gain);
    gain.connect(this.outputNode ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.42);
  }

  public playEggSound(kind: EggSoundKind): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    if (kind === "mouse") {
      // Gentle cute tiny squeak
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(1420, now + 0.07);
      osc.frequency.exponentialRampToValueAtTime(1120, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.07, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.outputNode ?? ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
      return;
    }

    if (kind === "lantern") {
      // Warm glass/brass lantern click + soft chime
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.09);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(this.outputNode ?? ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
      return;
    }

    if (kind === "candle") {
      // Soft breathy puff / spark
      const bufferSize = Math.floor(ctx.sampleRate * 0.18);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i += 1) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1100;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.outputNode ?? ctx.destination);
      noise.start(now);
      return;
    }

    if (kind === "snow") {
      // Shimmery frost chime
      [1174.66, 1396.91, 1760].forEach((freq, i) => {
        const start = now + i * 0.06;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.055, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.45);
        osc.connect(gain);
        gain.connect(this.outputNode ?? ctx.destination);
        osc.start(start);
        osc.stop(start + 0.48);
      });
      return;
    }

    if (kind === "lullaby") {
      // Soft music-box lullaby arpeggio for deep-night mode
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const start = now + i * 0.14;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.065, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.75);
        osc.connect(gain);
        gain.connect(this.outputNode ?? ctx.destination);
        osc.start(start);
        osc.stop(start + 0.78);
      });
      return;
    }

    // elf / cozy warm double note
    [392.0, 523.25].forEach((freq, i) => {
      const start = now + i * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.09, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain);
      gain.connect(this.outputNode ?? ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  }

  public playDoorKnock(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Three heavy hollow wooden knocks
    [0, 0.28, 0.56].forEach((offset) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(145, t);
      osc.frequency.exponentialRampToValueAtTime(58, t + 0.11);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.outputNode ?? ctx.destination);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  public playDoorMonsterOpen(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Eerie low creak + ominous bass thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.linearRampToValueAtTime(115, now + 0.38);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 480;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.outputNode ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  public playDoorPush(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(82, now + 0.065);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.outputNode ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playDoorSlam(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Heavy wooden door slam
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = "triangle";
    thudOsc.frequency.setValueAtTime(130, now);
    thudOsc.frequency.exponentialRampToValueAtTime(38, now + 0.22);
    thudGain.gain.setValueAtTime(0.28, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    thudOsc.connect(thudGain);
    thudGain.connect(this.outputNode ?? ctx.destination);
    thudOsc.start(now);
    thudOsc.stop(now + 0.28);

    // Metallic latch click
    const latchOsc = ctx.createOscillator();
    const latchGain = ctx.createGain();
    latchOsc.type = "sine";
    latchOsc.frequency.setValueAtTime(980, now + 0.14);
    latchOsc.frequency.exponentialRampToValueAtTime(1420, now + 0.2);
    latchGain.gain.setValueAtTime(0.001, now + 0.14);
    latchGain.gain.exponentialRampToValueAtTime(0.09, now + 0.155);
    latchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    latchOsc.connect(latchGain);
    latchGain.connect(this.outputNode ?? ctx.destination);
    latchOsc.start(now + 0.14);
    latchOsc.stop(now + 0.3);
  }

  public playJump(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.11);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.outputNode ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playStumble(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.18);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.outputNode ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playSnowStep(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = 0.085;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(950 + Math.random() * 420, now);
    filter.Q.setValueAtTime(1.1, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.outputNode ?? ctx.destination);
    noise.start(now);
    noise.stop(now + dur + 0.01);
  }

  private playAudioFile(
    src: string,
    volume = 0.85,
    onEnded?: () => void,
    loops = 1,
  ): void {
    if (this.muted || typeof window === "undefined") return;
    try {
      const audio = new Audio(src);
      audio.volume = Math.max(0, Math.min(1, volume * this.volume));
      let remainingLoops = Math.max(1, loops);
      audio.addEventListener("ended", () => {
        remainingLoops -= 1;
        if (remainingLoops > 0) {
          audio.currentTime = 0;
          void audio.play().catch(() => {});
          return;
        }
        onEnded?.();
      });
      if (onEnded) {
        let fired = false;
        const triggerOnce = () => {
          if (fired) return;
          fired = true;
          onEnded();
        };
        audio.addEventListener("timeupdate", () => {
          if (
            remainingLoops <= 1 &&
            Number.isFinite(audio.duration) &&
            audio.duration > 0.6 &&
            audio.currentTime >= audio.duration - 0.35
          ) {
            triggerOnce();
          }
        });
      }
      void audio.play().catch(() => {});
    } catch {
      // Ignore audio playback errors
    }
  }

  public playKnightsKneel(): void {
    this.playAudioFile("./audio/bgm/Knights-Kneel.mp3", 0.9);
  }

  public playKnightsOath(onEnded?: () => void): void {
    this.playAudioFile("./audio/bgm/Knights-Oath.mp3", 0.95, onEnded);
  }

  public playWhiteKingFlash(): void {
    this.playAudioFile("./audio/bgm/White-King-Flash.mp3", 1.0);
  }

  public playGoldenWormChoirLoop(): void {
    if (this.muted || typeof window === "undefined") return;
    this.stopGoldenWormChoir();
    try {
      const audio = new Audio(encodeURI("./audio/bgm/黃金蟲謳歌-聖殿版.mp3"));
      audio.loop = true;
      audio.volume = Math.max(0, Math.min(1, 0.92 * this.volume));
      this.goldenWormChoirAudio = audio;
      void audio.play().catch(() => {});
    } catch {
      // Ignore audio playback errors
    }
  }

  public stopGoldenWormChoir(): void {
    if (!this.goldenWormChoirAudio) return;
    try {
      this.goldenWormChoirAudio.pause();
      this.goldenWormChoirAudio.removeAttribute("src");
      this.goldenWormChoirAudio.load();
    } catch {
      // Ignore cleanup errors
    }
    this.goldenWormChoirAudio = null;
  }

  public playGoldenWormHymn(): void {
    this.playAudioFile(encodeURI("./audio/bgm/黃金蟲謳歌.mp3"), 0.96, undefined, 1);
  }
}

export const audioEngine = new CozyAudioEngine();
