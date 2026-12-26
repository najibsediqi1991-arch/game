import type { EngineLayout } from './types';

function makeSoftClipCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 512;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  const k = Math.max(1, amount);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return curve;
}

export class RacingAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Multi-oscillator firing-order engine stack + waveshaper + dual-stage exhaust resonance
  private engineGain: GainNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private oscFund: OscillatorNode | null = null;
  private oscHarm: OscillatorNode | null = null;
  private oscUpper: OscillatorNode | null = null;
  private lopeOsc: OscillatorNode | null = null;
  private lopeGain: GainNode | null = null;
  private shaper: WaveShaperNode | null = null;
  private engineLp: BiquadFilterNode | null = null;
  private exhaustBp: BiquadFilterNode | null = null;
  private cabinFilter: BiquadFilterNode | null = null;

  // Forced induction (strictly disabled on NA engines like Mercedes CLS 500 v8_na!)
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;

  // Dual-band tire screech (dry squeal + wet hiss)
  private screechDryGain: GainNode | null = null;
  private screechDryFilter: BiquadFilterNode | null = null;
  private screechWetGain: GainNode | null = null;
  private screechWetFilter: BiquadFilterNode | null = null;

  // Environmental & boost buses
  private nitroGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private masterVol = 0.75;
  private engineVol = 0.78;
  private musicVol = 0.35;
  private musicEnabled = true;
  private active = false;
  private inCabin = false;
  private layout: EngineLayout = 'v8_na';
  private crackleCooldown = 0;

  private beds: {source:AudioBufferSourceNode,level:GainNode,index:number}[]=[];
  private ignition: AudioBuffer|null=null;
  private starter: AudioBufferSourceNode|null=null;
  private echo: GainNode|null=null;
  private wantedStart=-10;
  private loadAudio(ctx: AudioContext,bus:AudioNode){
    const delay=ctx.createDelay(), echo=ctx.createGain(),filter=ctx.createBiquadFilter();
    delay.delayTime.value=.137;filter.frequency.value=1850;echo.gain.value=0;
    bus.connect(delay).connect(filter).connect(echo).connect(this.masterGain!);
    this.echo=echo;
    ['idle','pull','load','start'].forEach(async (key,index)=>{
      try{
        const r=await fetch('/media/'+key+'.wav');
        if(!r.ok)throw Error('Audio unavailable');
        const clip=await ctx.decodeAudioData(await r.arrayBuffer());
        if(this.ctx!==ctx)return;
        if(index===3){
          this.ignition=clip;
          if(this.active && ctx.currentTime-this.wantedStart<.45)this.startClip();
          return;
        }
        const source=ctx.createBufferSource(),level=ctx.createGain();
        source.buffer=clip;source.loop=true;level.gain.value=0;
        source.connect(level).connect(bus);source.start();
        this.beds.push({source,level,index});
      }catch{console.warn('Using synthesized fallback for',key)}
    });
  }
  private startClip(){
    if(!this.ctx||!this.ignition||!this.cabinFilter)return;
    this.starter?.stop();
    const s=this.ctx.createBufferSource(),g=this.ctx.createGain();
    g.gain.value=this.engineVol*.69;s.buffer=this.ignition;
    s.connect(g).connect(this.cabinFilter);s.start();this.starter=s;
  }
  public tunnel(inside:boolean){
    if(this.ctx)this.echo?.gain.setTargetAtTime(inside?.32:0,this.ctx.currentTime,.16);
  }
  public init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.masterVol;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine bus: oscillators -> pre-mix -> waveshaper -> lowpass -> resonant exhaust bandpass -> cabin filter -> master
      const engineGain = ctx.createGain();
      engineGain.gain.value = 0;

      const preMix = ctx.createGain();
      preMix.gain.value = 0.55;

      const shaper = ctx.createWaveShaper();
      shaper.curve = makeSoftClipCurve(3.4);
      shaper.oversample = '2x';

      const engineLp = ctx.createBiquadFilter();
      engineLp.type = 'lowpass';
      engineLp.frequency.value = 540;
      engineLp.Q.value = 2.1;

      const exhaustBp = ctx.createBiquadFilter();
      exhaustBp.type = 'peaking';
      exhaustBp.frequency.value = 220;
      exhaustBp.Q.value = 2.6;
      exhaustBp.gain.value = 7.5;

      const cabinFilter = ctx.createBiquadFilter();
      cabinFilter.type = 'lowpass';
      cabinFilter.frequency.value = 18000;
      cabinFilter.Q.value = 0.7;

      const oscSub = ctx.createOscillator();
      const oscFund = ctx.createOscillator();
      const oscHarm = ctx.createOscillator();
      const oscUpper = ctx.createOscillator();
      const gSub = ctx.createGain();
      const gFund = ctx.createGain();
      const gHarm = ctx.createGain();
      const gUpper = ctx.createGain();
      gSub.gain.value = 0.42;
      gFund.gain.value = 0.48;
      gHarm.gain.value = 0.28;
      gUpper.gain.value = 0.14;

      // Subtle low-RPM idle firing wobble (camshaft lope)
      const lopeOsc = ctx.createOscillator();
      const lopeGain = ctx.createGain();
      lopeOsc.type = 'sine';
      lopeOsc.frequency.value = 13.5;
      lopeGain.gain.value = 0.08;
      lopeOsc.connect(lopeGain);
      lopeGain.connect(preMix.gain);

      oscSub.connect(gSub).connect(preMix);
      oscFund.connect(gFund).connect(preMix);
      oscHarm.connect(gHarm).connect(preMix);
      oscUpper.connect(gUpper).connect(preMix);

      preMix.connect(shaper);
      shaper.connect(engineLp);
      engineLp.connect(exhaustBp);
      exhaustBp.connect(engineGain);
      engineGain.connect(cabinFilter);
      cabinFilter.connect(master);

      oscSub.start();
      oscFund.start();
      oscHarm.start();
      oscUpper.start();
      lopeOsc.start();

      this.engineGain = engineGain;
      this.oscSub = oscSub;
      this.oscFund = oscFund;
      this.oscHarm = oscHarm;
      this.oscUpper = oscUpper;
      this.lopeOsc = lopeOsc;
      this.lopeGain = lopeGain;
      this.shaper = shaper;
      this.engineLp = engineLp;
      this.exhaustBp = exhaustBp;
      this.cabinFilter = cabinFilter;
      this.loadAudio(ctx,cabinFilter);

      // Forced induction whine (only active on turbo/supercharged engines)
      const turboOsc = ctx.createOscillator();
      const turboGain = ctx.createGain();
      turboOsc.type = 'sine';
      turboOsc.frequency.value = 1000;
      turboGain.gain.value = 0;
      turboOsc.connect(turboGain);
      turboGain.connect(cabinFilter);
      turboOsc.start();
      this.turboOsc = turboOsc;
      this.turboGain = turboGain;

      // Shared white noise buffer
      const noiseLen = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = noiseBuffer;

      // Dual-band tire screech (dry squeal)
      const drySrc = ctx.createBufferSource();
      drySrc.buffer = noiseBuffer;
      drySrc.loop = true;
      const dryFilter = ctx.createBiquadFilter();
      dryFilter.type = 'bandpass';
      dryFilter.frequency.value = 1580;
      dryFilter.Q.value = 8.2;
      const dryGain = ctx.createGain();
      dryGain.gain.value = 0;
      drySrc.connect(dryFilter).connect(dryGain).connect(cabinFilter);
      drySrc.start();
      this.screechDryFilter = dryFilter;
      this.screechDryGain = dryGain;

      // Wet tire sizzle / spray hiss
      const wetSrc = ctx.createBufferSource();
      wetSrc.buffer = noiseBuffer;
      wetSrc.loop = true;
      const wetFilter = ctx.createBiquadFilter();
      wetFilter.type = 'bandpass';
      wetFilter.frequency.value = 2850;
      wetFilter.Q.value = 1.6;
      const wetGain = ctx.createGain();
      wetGain.gain.value = 0;
      wetSrc.connect(wetFilter).connect(wetGain).connect(cabinFilter);
      wetSrc.start();
      this.screechWetFilter = wetFilter;
      this.screechWetGain = wetGain;

      // Nitro roar
      const nitroSrc = ctx.createBufferSource();
      nitroSrc.buffer = noiseBuffer;
      nitroSrc.loop = true;
      const nitroFilter = ctx.createBiquadFilter();
      nitroFilter.type = 'bandpass';
      nitroFilter.frequency.value = 380;
      nitroFilter.Q.value = 0.8;
      const nitroGain = ctx.createGain();
      nitroGain.gain.value = 0;
      nitroSrc.connect(nitroFilter).connect(nitroGain).connect(master);
      nitroSrc.start();
      this.nitroGain = nitroGain;

      // Speed-scaled road & wind rush
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuffer;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 300;
      windFilter.Q.value = 0.55;
      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilter).connect(windGain).connect(cabinFilter);
      windSrc.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // Rain ambiance hiss
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuffer;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 1900;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rainSrc.connect(rainFilter).connect(rainGain).connect(cabinFilter);
      rainSrc.start();
      this.rainGain = rainGain;

      // Music bus
      const musicGain = ctx.createGain();
      musicGain.gain.value = this.musicEnabled ? this.musicVol * 0.24 : 0;
      musicGain.connect(master);
      this.musicGain = musicGain;

      this.setEngineLayout(this.layout);
      this.setCabinMode(this.inCabin);
      this.startMusicLoop();
    } catch {
      // Ignore blocked audio contexts
    }
  }

  public setVolumes(master: number, engine: number, music: number, musicEnabled: boolean): void {
    this.masterVol = master;
    this.engineVol = engine;
    this.musicVol = music;
    this.musicEnabled = musicEnabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(master, this.ctx.currentTime, 0.04);
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(musicEnabled ? music * 0.24 : 0, this.ctx.currentTime, 0.08);
    }
  }

  public setCabinMode(inside: boolean): void {
    this.inCabin = inside;
    if (!this.cabinFilter || !this.ctx) return;
    // Muffle high exterior frequencies warmly when seated in cockpit camera
    this.cabinFilter.frequency.setTargetAtTime(inside ? 1350 : 18000, this.ctx.currentTime, 0.08);
  }

  public setEngineLayout(layout: EngineLayout): void {
    this.layout = layout;
    if (!this.oscSub || !this.oscFund || !this.oscHarm || !this.oscUpper || !this.shaper) return;
    if (layout === 'v8_na') {
      // Authentic Mercedes-Benz 5.0L cross-plane NA V8: deep muscular thump + warm growl
      this.oscSub.type = 'triangle';
      this.oscFund.type = 'sawtooth';
      this.oscHarm.type = 'square';
      this.oscUpper.type = 'sawtooth';
      this.shaper.curve = makeSoftClipCurve(3.8);
    } else if (layout === 'v8_sc' || layout === 'v8_tt') {
      this.oscSub.type = 'square';
      this.oscFund.type = 'sawtooth';
      this.oscHarm.type = 'square';
      this.oscUpper.type = 'sawtooth';
      this.shaper.curve = makeSoftClipCurve(5.0);
    } else if (layout === 'v12') {
      this.oscSub.type = 'sawtooth';
      this.oscFund.type = 'sawtooth';
      this.oscHarm.type = 'sawtooth';
      this.oscUpper.type = 'triangle';
      this.shaper.curve = makeSoftClipCurve(2.6);
    } else if (layout === 'flat6') {
      this.oscSub.type = 'triangle';
      this.oscFund.type = 'sawtooth';
      this.oscHarm.type = 'triangle';
      this.oscUpper.type = 'sawtooth';
      this.shaper.curve = makeSoftClipCurve(3.0);
    } else {
      this.oscSub.type = 'triangle';
      this.oscFund.type = 'sawtooth';
      this.oscHarm.type = 'triangle';
      this.oscUpper.type = 'sine';
      this.shaper.curve = makeSoftClipCurve(3.2);
    }
  }

  public setDrivingActive(active: boolean): void {
    this.active = active;
    if(!active && this.ctx){
      this.starter?.stop();this.starter=null;
      for(const bed of this.beds)bed.level.gain.setTargetAtTime(0,this.ctx.currentTime,.045);
    }
    if (!active && this.ctx && this.engineGain && this.screechDryGain && this.screechWetGain && this.nitroGain && this.turboGain) {
      const t = this.ctx.currentTime;
      this.engineGain.gain.setTargetAtTime(0, t, 0.08);
      this.screechDryGain.gain.setTargetAtTime(0, t, 0.05);
      this.screechWetGain.gain.setTargetAtTime(0, t, 0.05);
      this.nitroGain.gain.setTargetAtTime(0, t, 0.05);
      this.turboGain.gain.setTargetAtTime(0, t, 0.05);
      this.windGain?.gain.setTargetAtTime(0, t, 0.08);
      this.rainGain?.gain.setTargetAtTime(0, t, 0.12);
    }
  }

  /** Authentic ignition crank-to-bark sequence played on launch / car switch. */
  public playStartup(): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    this.wantedStart=t;
    if(this.ignition){this.startClip();return}
    const vol = this.engineVol * 0.08;

    // 1. Brief starter motor crank pulse
    const crank = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    crank.type = 'sawtooth';
    crank.frequency.setValueAtTime(62, t);
    crank.frequency.linearRampToValueAtTime(78, t + 0.16);
    cg.gain.setValueAtTime(0.001, t);
    cg.gain.linearRampToValueAtTime(vol * 0.45, t + 0.04);
    cg.gain.linearRampToValueAtTime(0.001, t + 0.18);
    const cf = this.ctx.createBiquadFilter();
    cf.type = 'lowpass';
    cf.frequency.value = 340;
    crank.connect(cf).connect(cg).connect(this.masterGain);
    crank.start(t);
    crank.stop(t + 0.2);

    // 2. Deep V8 ignition bark flare settling to warm idle
    const bark = this.ctx.createOscillator();
    const bark2 = this.ctx.createOscillator();
    const bf = this.ctx.createBiquadFilter();
    const bg = this.ctx.createGain();
    bark.type = 'sawtooth';
    bark2.type = 'square';
    const baseHz = this.layout === 'v12' ? 92 : this.layout === 'flat6' ? 76 : 54;
    bark.frequency.setValueAtTime(baseHz * 0.85, t + 0.16);
    bark.frequency.exponentialRampToValueAtTime(baseHz * 2.55, t + 0.34);
    bark.frequency.exponentialRampToValueAtTime(baseHz * 1.15, t + 0.92);
    bark2.frequency.setValueAtTime(baseHz * 0.425, t + 0.16);
    bark2.frequency.exponentialRampToValueAtTime(baseHz * 1.28, t + 0.34);
    bark2.frequency.exponentialRampToValueAtTime(baseHz * 0.57, t + 0.92);
    bf.type = 'lowpass';
    bf.frequency.setValueAtTime(1400, t + 0.28);
    bf.frequency.exponentialRampToValueAtTime(380, t + 0.95);
    bg.gain.setValueAtTime(0.001, t + 0.16);
    bg.gain.linearRampToValueAtTime(vol, t + 0.32);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.98);
    bark.connect(bf);
    bark2.connect(bf);
    bf.connect(bg).connect(this.masterGain);
    bark.start(t + 0.16);
    bark2.start(t + 0.16);
    bark.stop(t + 1.0);
    bark2.stop(t + 1.0);
  }

  /** Crisp exhaust overrun crackle pops on throttle lift-off at high RPM. */
  public playOverrunCrackle(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || !this.active) return;
    if (this.crackleCooldown > 0) return;
    this.crackleCooldown = 0.08 + Math.random() * 0.11;

    const t = this.ctx.currentTime;
    const bursts = Math.random() < 0.4 ? 2 : 1;
    for (let i = 0; i < bursts; i++) {
      const start = t + i * (0.045 + Math.random() * 0.04);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 340 + Math.random() * 480;
      filt.Q.value = 1.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime((0.1 + Math.random() * 0.08) * this.engineVol, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.055);
      src.connect(filt).connect(g).connect(this.masterGain);
      src.start(start);
      src.stop(start + 0.065);
    }
  }

  /** Soft low-frequency chassis thump for curbs, bumps, and off-road jolts. */
  public playSuspensionBump(intensity: number): void {
    if (!this.ctx || !this.masterGain || !this.active) return;
    const t = this.ctx.currentTime;
    const clamped = Math.min(1, Math.max(0.1, intensity));
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(84, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.09);
    g.gain.setValueAtTime(clamped * 0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public update(
    rpmNorm: number,
    throttle: number,
    slipIntensity: number,
    nitroActive: boolean,
    speedNorm = 0,
    isRaining = false,
  ): void {
    if (this.crackleCooldown > 0) this.crackleCooldown -= 0.016;
    if (!this.ctx || !this.active || !this.engineGain || !this.oscSub || !this.oscFund || !this.oscHarm || !this.oscUpper || !this.engineLp || !this.exhaustBp) {
      return;
    }
    const t = this.ctx.currentTime;
    const baseMult =
      this.layout === 'v12'
        ? 1.56
        : this.layout === 'flat6'
          ? 1.24
          : this.layout === 'v8_sc'
            ? 0.72
            : this.layout === 'v8_na'
              ? 0.78
              : this.layout === 'v8_tt'
                ? 0.84
                : 1.02;

    const f = (40 + rpmNorm * 168) * baseMult;
    const detuneHarm = this.layout === 'v12' ? 1.5 : this.layout === 'v8_na' ? 1.498 : this.layout === 'v8_sc' ? 0.502 : 2.004;
    const detuneUpper = this.layout === 'v8_na' ? 2.5 : this.layout === 'flat6' ? 2.98 : 3.0;

    this.oscSub.frequency.setTargetAtTime(f * 0.5, t, 0.025);
    this.oscFund.frequency.setTargetAtTime(f, t, 0.025);
    this.oscHarm.frequency.setTargetAtTime(f * detuneHarm, t, 0.028);
    this.oscUpper.frequency.setTargetAtTime(f * detuneUpper, t, 0.03);

    // Camshaft idle lope strongest at low RPM & smooths out cleanly as revs climb
    if (this.lopeOsc && this.lopeGain) {
      const lopeAmt = (this.layout === 'v8_na' || this.layout === 'v8_sc' ? 0.14 : 0.05) * Math.max(0, 1 - rpmNorm * 2.8);
      this.lopeOsc.frequency.setTargetAtTime(11 + rpmNorm * 18, t, 0.05);
      this.lopeGain.gain.setTargetAtTime(lopeAmt, t, 0.06);
    }

    const cutoff = 310 + rpmNorm * 2150 + throttle * 720;
    this.engineLp.frequency.setTargetAtTime(cutoff, t, 0.035);
    this.exhaustBp.frequency.setTargetAtTime(185 + rpmNorm * 390, t, 0.04);
    const engAmp = (0.075 + throttle * 0.1 + rpmNorm * 0.07) * this.engineVol;
    const pitch=this.layout==='v12'?1.25:this.layout.startsWith('v8')?.87:this.layout==='flat6'?1.08:1.16;
    const u=Math.min(1,Math.max(0,(rpmNorm-.15)*1.22));
    for(const bed of this.beds){
      const weight=Math.max(0,1-Math.abs(2*u-bed.index));
      const gain=Math.sqrt(weight)*(.56+.44*throttle)*this.engineVol;
      bed.level.gain.setTargetAtTime(gain,t,.065);
      bed.source.playbackRate.setTargetAtTime(pitch*(.94+u*1.7)/(1+bed.index*.22),t,.045);
    }
    this.engineGain.gain.setTargetAtTime(engAmp*(this.beds.length===3?.38:1), t, 0.035);

    // Strict forced-induction rule: zero fake turbo whine on NA cars (CLS 500 = v8_na)!
    if (this.turboOsc && this.turboGain) {
      const isSC = this.layout === 'v8_sc';
      const hasTurbo = this.layout === 'i6_turbo' || this.layout === 'v6_tt' || this.layout === 'v8_tt';
      this.turboOsc.frequency.setTargetAtTime(isSC ? 520 + rpmNorm * 2600 : 880 + rpmNorm * 2100, t, 0.04);
      this.turboGain.gain.setTargetAtTime(
        isSC
          ? Math.max(0, rpmNorm * 0.034 * throttle * this.engineVol)
          : hasTurbo
            ? Math.max(0, (rpmNorm - 0.36) * 0.032 * throttle * this.engineVol)
            : 0,
        t,
        0.05,
      );
    }

    // Dual-band slip-angle tire screech (shifts higher & softer hiss on rain-wet asphalt!)
    const slip = Math.min(1, Math.max(0, slipIntensity));
    if (this.screechDryGain && this.screechDryFilter) {
      this.screechDryGain.gain.setTargetAtTime(slip * (isRaining ? 0.045 : 0.155), t, 0.035);
      this.screechDryFilter.frequency.setTargetAtTime(1380 + slip * 680 + speedNorm * 180, t, 0.04);
    }
    if (this.screechWetGain && this.screechWetFilter) {
      const wetAmt = isRaining ? Math.max(slip * 0.13, speedNorm * 0.045) : 0;
      this.screechWetGain.gain.setTargetAtTime(wetAmt, t, 0.05);
      this.screechWetFilter.frequency.setTargetAtTime(2400 + speedNorm * 1200, t, 0.06);
    }

    if (this.nitroGain) {
      this.nitroGain.gain.setTargetAtTime(nitroActive ? 0.24 : 0, t, 0.04);
    }

    if (this.windGain && this.windFilter) {
      const spd = Math.min(1, Math.max(0, speedNorm));
      this.windFilter.frequency.setTargetAtTime(240 + spd * 1100, t, 0.08);
      this.windGain.gain.setTargetAtTime(spd * spd * 0.085, t, 0.08);
    }

    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(isRaining ? 0.042 : 0, t, 0.16);
    }
  }

  public playGearShift(): void {
    if (!this.ctx || !this.masterGain || !this.active) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.09);
    g.gain.setValueAtTime(0.2 * this.engineVol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  public playCollision(intensity: number): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const clamped = Math.min(1, Math.max(0.15, intensity));

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, t);
    osc.frequency.exponentialRampToValueAtTime(26, t + 0.25);
    g.gain.setValueAtTime(clamped * 0.34, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.27);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.28);

    if (this.noiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const nFilt = this.ctx.createBiquadFilter();
      nFilt.type = 'bandpass';
      nFilt.frequency.setValueAtTime(1450 + clamped * 900, t);
      nFilt.frequency.exponentialRampToValueAtTime(480, t + 0.22);
      nFilt.Q.value = 1.6;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(clamped * 0.28, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      nSrc.connect(nFilt).connect(nGain).connect(this.masterGain);
      nSrc.start(t);
      nSrc.stop(t + 0.25);
    }
  }

  public playBeep(high = false): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(high ? 880 : 440, t);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (high ? 0.35 : 0.18));
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.38);
  }

  public playCheckpoint(): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.055);
      g.gain.setValueAtTime(0.12, t + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.22);
      osc.connect(g).connect(this.masterGain!);
      osc.start(t + i * 0.055);
      osc.stop(t + i * 0.055 + 0.24);
    });
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    const bassNotes = [55, 55, 55, 55, 65.41, 65.41, 73.42, 65.41, 49, 49, 49, 49, 65.41, 61.74, 55, 55];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || !this.musicEnabled || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const freq = bassNotes[this.musicStep % bassNotes.length];
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(this.active ? 500 : 280, t);
      filter.frequency.exponentialRampToValueAtTime(140, t + 0.2);
      g.gain.setValueAtTime(0.21, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(filter).connect(g).connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.24);

      if (this.active && this.musicStep % 4 === 2) {
        const tick = this.ctx.createOscillator();
        const tg = this.ctx.createGain();
        tick.type = 'square';
        tick.frequency.setValueAtTime(180, t);
        tick.frequency.exponentialRampToValueAtTime(60, t + 0.06);
        tg.gain.setValueAtTime(0.07, t);
        tg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
        tick.connect(tg).connect(this.musicGain);
        tick.start(t);
        tick.stop(t + 0.09);
      }

      this.musicStep++;
    }, 254);
  }

  public dispose(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
