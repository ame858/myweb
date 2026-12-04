/**
 * Subtle warm Web Audio synth pulse locked to the 120 BPM kinetic typography reel.
 * Muted by default and only activated when the user explicitly toggles sound ON
 * inside the interactive reel modal player.
 */
const SCENE_CHORDS_HZ: ReadonlyArray<readonly number[]> = [
  [261.63, 329.63, 392.0, 493.88], // Cmaj7
  [293.66, 349.23, 440.0, 523.25], // Dm7
  [329.63, 392.0, 493.88, 587.33], // Em7
  [349.23, 440.0, 523.25, 659.25], // Fmaj7
  [220.0, 261.63, 329.63, 392.0],  // Am7
  [392.0, 493.88, 587.33, 698.46], // G7
];

export class KineticReelAudioSynth {
  private ctx: AudioContext | null = null;
  private enabled = false;

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (next) {
      this.ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
  }

  private ensureContext(): void {
    if (this.ctx || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
  }

  public triggerBeat(sceneIndex: number, beatInScene: number): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const chord = SCENE_CHORDS_HZ[sceneIndex % SCENE_CHORDS_HZ.length];

    // Soft wooden rim tick on every beat
    const tickOsc = this.ctx.createOscillator();
    const tickGain = this.ctx.createGain();
    tickOsc.type = 'triangle';
    const isDownbeat = beatInScene === 0;
    tickOsc.frequency.setValueAtTime(isDownbeat ? 620 : 440, now);
    tickOsc.frequency.exponentialRampToValueAtTime(isDownbeat ? 210 : 180, now + 0.055);
    tickGain.gain.setValueAtTime(isDownbeat ? 0.09 : 0.045, now);
    tickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    tickOsc.connect(tickGain);
    tickGain.connect(this.ctx.destination);
    tickOsc.start(now);
    tickOsc.stop(now + 0.07);

    // Warm patisserie electric-piano chord bloom on downbeats and beat 2
    if (beatInScene === 0 || beatInScene === 2) {
      const notes = beatInScene === 0 ? chord : [chord[1], chord[3]];
      notes.forEach((freq, i) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.012);
        gain.gain.setValueAtTime(0.0001, now + i * 0.012);
        gain.gain.linearRampToValueAtTime(beatInScene === 0 ? 0.032 : 0.02, now + i * 0.012 + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.012 + 0.42);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + i * 0.012);
        osc.stop(now + i * 0.012 + 0.45);
      });
    }
  }

  public dispose(): void {
    this.enabled = false;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
