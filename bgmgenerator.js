const renderTimelapseBgm = (() => {
  "use strict";
  const MOODS = {
    bittersweet: { bpm:84, wave:"sine", melodyWave:"triangle", melodyVol:.21, range:[60,76], decay:.64,
      minor:["Am7","Em7","Fmaj7","C/E","Dm7","Am7","Fmaj7","E7"], roll:.045 },
    sparkle: { bpm:112, wave:"sine", melodyWave:"sine", melodyVol:.19, range:[72,88], decay:.58,
      minor:["Am7","Cmaj7","Fmaj7","Em7"], roll:.075, partial:2.01 },
    quirky: { bpm:116, wave:"triangle", melodyWave:"triangle", melodyVol:.22, range:[62,81], decay:.18,
      minor:["Am7","Dm7","E7sus4","E7"], roll:0 },
    japanese: { bpm:96, wave:"triangle", melodyWave:"sine", melodyVol:.23, range:[60,81], decay:.32,
      minor:["AmOpen","GOpen","DOpen","AmOpen"], roll:.055, partial:3 },
    jazz: { bpm:126, wave:"sine", melodyWave:"triangle", melodyVol:.19, range:[60,79], decay:.48,
      minor:["Am7","Dm7","Bm7b5","E7"], roll:.012 },
    rush: { bpm:156, wave:"triangle", melodyWave:"square", melodyVol:.105, range:[65,82], decay:.17,
      minor:["Am7","Fmaj7","G7","Em7","Fmaj7","Dm7","E7sus4","E7"], roll:0 },
    playful: { bpm:120, wave:"triangle", melodyWave:"sine", volume:.14, melodyVol:.18, bassVol:.12, density:1.0, range:[64,81], step:0.25, chordBars:2, decay:.20, reverb:.10 },
    soft:    { bpm:96,  wave:"triangle", melodyWave:"triangle", volume:.11, melodyVol:.13, bassVol:.08, density:.72, range:[60,77], step:0.5, chordBars:2, decay:.42, reverb:.15 },
    ambient: { bpm:100, wave:"sine", melodyWave:"sine", volume:.09, melodyVol:.12, bassVol:.06, density:.58, range:[60,79], step:0.5, chordBars:2, decay:.62, reverb:.23 },
    retro:   { bpm:132, wave:"square", melodyWave:"square", volume:.09, melodyVol:.10, bassVol:.09, density:1.15, range:[65,84], step:0.25, chordBars:1, decay:.12, reverb:.02 }
  };
  const CHORDS = {
    COpen:   { root:36, notes:[48,55,60,62] },
    GOpen:   { root:43, notes:[55,62,67,69] },
    DOpen:   { root:38, notes:[50,57,62,64] },
    AmOpen:  { root:45, notes:[57,64,69,72] },
    Bm7b5:   { root:47, notes:[59,62,65,69] },
    C6:      { root:48, notes:[60,64,67,69], tones:[0,4,7,9] },
    Am7:     { root:45, notes:[57,60,64,67], tones:[0,3,7,10] },
    Fmaj7:   { root:41, notes:[53,57,60,64], tones:[0,4,7,11] },
    "C/E":   { root:40, notes:[52,55,60,64], tones:[0,7,12,16] },
    Dm7:     { root:38, notes:[50,53,57,60], tones:[0,3,7,10] },
    G7:      { root:43, notes:[55,59,62,65], tones:[0,4,7,10] },
    "G7sus4":{ root:43, notes:[55,60,62,65], tones:[0,5,7,10] },
    "C6add9":{ root:36, notes:[48,52,55,57,62], tones:[0,4,7,9,14] },
    Cmaj7:   { root:36, notes:[48,52,55,59], tones:[0,4,7,11] },
    Em7:     { root:40, notes:[52,55,59,62], tones:[0,3,7,10] },
    Dm:      { root:38, notes:[50,53,57,62], tones:[0,3,7,12] },
    E7:      { root:40, notes:[52,56,59,62], tones:[0,4,7,10] },
    E7sus4:  { root:40, notes:[52,57,59,62], tones:[0,5,7,10] },
    Amadd9:  { root:33, notes:[45,52,55,57,59,64], tones:[0,7,12,14] }
  };
  const PROGRESSIONS = {
    bittersweet:["Fmaj7","G7","Em7","Am7","Dm7","C/E","Fmaj7","G7"],
    sparkle:["C6","Em7","Fmaj7","G7sus4"],
    quirky:["C6","G7","C/E","Fmaj7","Dm7","G7"],
    japanese:["COpen","GOpen","AmOpen","COpen"],
    jazz:["Cmaj7","Am7","Dm7","G7","Em7","Am7","Dm7","G7"],
    rush:["C6","G7","Am7","Em7","Fmaj7","C/E","Dm7","G7"],
    playful:["C6","Am7","Fmaj7","C/E","Dm7","G7","G7sus4"],
    soft:["Cmaj7","Am7","Fmaj7","G7"],
    ambient:["Cmaj7","Em7","Dm7","G7"],
    retro:["C6","Fmaj7","Dm7","G7"]
  };
  const CHARACTER_PRESETS = {
    bouncy: {label:"ぴょこぴょこ", rest:.12, leap:.30,
      chord:[[[0,.45],[.75,.35],[1.5,.4]],[[0,.55],[1,.35],[1.5,.3]],[[.5,.35],[1.25,.35],[1.75,.2]],[[0,.35],[.5,.25],[1,.35],[1.5,.25]]],
      bass:[[[0,.45,0],[.75,.3,12],[1.5,.3,7]],[[0,.55,0],[1,.3,7],[1.5,.25,12]],[[.5,.35,0],[1.25,.3,7],[1.75,.2,12]],[[0,.4,0],[.5,.25,7],[1,.35,12],[1.5,.25,7]]],
      rhythms:[[.25,.25,.5,.5,.5],[.5,.25,.25,.5,.5],[.25,.25,.25,.25,1],[.5,.5,.25,.25,.5],[.75,.25,.5,.5],[.25,.5,.25,.5,.5]],
      shapes:[[0,3,5,2],[0,4,2,5],[0,2,5,3,1],[0,5,3,7,4],[0,-2,2,5]] },
    rolling: {label:"ころころ", rest:.18, leap:.22,
      chord:[[[0,1],[1,1]],[[0,.75],[.75,.5],[1.25,.75]],[[.5,.5],[1,1]],[[0,1.5],[1.5,.5]]],
      bass:[[[0,.7,0],[.75,.45,7],[1.5,.4,12]],[[0,.5,0],[.5,.35,7],[1,.5,12],[1.5,.35,7]],[[0,.8,0],[1,.45,7]],[[.5,.55,0],[1.25,.45,7],[1.75,.25,12]]],
      rhythms:[[.5,.5,.5,.5],[.75,.25,.5,.5],[.5,.25,.25,.5,.5],[1,.5,.5],[.25,.75,.5,.5]],
      shapes:[[0,2,4,3,1],[0,2,3,5,2],[0,-2,0,2,4],[0,3,1,-1,2],[0,1,3,2,4]] },
    sparse: {label:"ぽつぽつ", rest:.48, leap:.16,
      chord:[[[0,1.8]],[[0,1.2],[1.5,.35]],[[.5,.65],[1.75,.2]],[[0,.7],[1.25,.5]]],
      bass:[[[0,.8,0]],[[0,.45,0],[1.5,.3,7]],[[.5,.55,0]],[[0,.4,0],[1,.3,12]]],
      rhythms:[[1.5,.5],[1,.5,.5],[.5,1.5],[2],[.75,1.25]],
      shapes:[[0,2,1],[0,-2,0],[0,3,1],[0,-1,2],[0,2,-1]] },
    floaty: {label:"ふわふわ", rest:.34, leap:.12,
      chord:[[[0,2]],[[0,1.5]],[[0,1],[1,1]],[[.5,1.5]]],
      bass:[[[0,1.7,0]],[[0,1.1,0],[1.25,.5,7]],[[.5,1.2,0]],[[0,.8,0],[1.5,.35,12]]],
      rhythms:[[2],[1.5,.5],[1,1],[.5,1.5],[1,.5,.5]],
      shapes:[[0,1,2,1],[0,2,3,2],[0,-1,1,2],[0,2,1,-1],[0,3,2,1]] }
  };
  const KEYS = {
    C:  {label:"Cメジャー", mode:"major", shift:0, progression:null, final:"C6add9", finalLabel:"C6(add9)", cadence:[71,72], dominant:"G7", scale:[0,2,4,5,7,9,11]},
    G:  {label:"Gメジャー", mode:"major", shift:7, progression:null, final:"C6add9", finalLabel:"G6(add9)", cadence:[71,72], dominant:"G7", scale:[0,2,4,5,7,9,11]},
    F:  {label:"Fメジャー", mode:"major", shift:5, progression:null, final:"C6add9", finalLabel:"F6(add9)", cadence:[71,72], dominant:"G7", scale:[0,2,4,5,7,9,11]},
    D:  {label:"Dメジャー", mode:"major", shift:2, progression:null, final:"C6add9", finalLabel:"D6(add9)", cadence:[71,72], dominant:"G7", scale:[0,2,4,5,7,9,11]},
    Am: {label:"Aマイナー", mode:"minor", shift:0, progression:["Am7","Fmaj7","Cmaj7","G7","Dm7","E7","E7sus4"], final:"Amadd9", finalLabel:"Am(add9)", cadence:[68,69], dominant:"E7", scale:[0,2,4,5,7,9,11]},
    Dm: {label:"Dマイナー", mode:"minor", shift:5, progression:["Am7","Fmaj7","Cmaj7","G7","Dm7","E7","E7sus4"], final:"Amadd9", finalLabel:"Dm(add9)", cadence:[68,69], dominant:"E7", scale:[0,2,4,5,7,9,11]},
    Em: {label:"Eマイナー", mode:"minor", shift:7, progression:["Am7","Fmaj7","Cmaj7","G7","Dm7","E7","E7sus4"], final:"Amadd9", finalLabel:"Em(add9)", cadence:[68,69], dominant:"E7", scale:[0,2,4,5,7,9,11]}
  };
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function() {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function midiHz(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function choose(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
  function weighted(rng, arr) {
    const total = arr.reduce((s,x)=>s+x.w,0);
    let v = rng()*total;
    for (const x of arr) { v -= x.w; if (v <= 0) return x.v; }
    return arr[arr.length-1].v;
  }
  function buildSong(mood, timeline, seed, keyName="C", characterName="bouncy") {
    const cfg = MOODS[mood], rng = mulberry32(seed >>> 0);
    const character = CHARACTER_PRESETS[characterName] || CHARACTER_PRESETS.bouncy;
    const key = KEYS[keyName] || KEYS.C;
    const { duration, drawingEnd: end, finalStart } = timeline;
    const beat = 60 / cfg.bpm, beatsToEnd = end / beat;
    const events = [];
    const minor = key.mode === "minor";
    const progression = minor ? (cfg.minor ?? key.progression) : PROGRESSIONS[mood];
    const finalChord = mood === "japanese" ? CHORDS[minor ? "AmOpen" : "COpen"] : CHORDS[key.final];
    function shiftedChord(name) {
      const base = CHORDS[name] || CHORDS.Cmaj7;
      return { ...base, root:base.root+key.shift, notes:base.notes.map(n=>n+key.shift), tones:base.tones };
    }
    const chordDuration = 2;
    function chordAt(t) {
      if (t >= end - 1.5) return key.dominant;
      const idx = Math.floor(Math.max(0,t) / (beat*chordDuration));
      return progression[idx % progression.length];
    }
    // Seeded accompaniment patterns: chord stabs and bass movement vary independently of the melody.

    const chordGrooves = character.chord;
    const bassGrooves = character.bass;
    for (let t=0, i=0; t<end-1.45; t += beat*chordDuration, i++) {
      const name = progression[i % progression.length];
      const chord = shiftedChord(name);
      const slotDur = Math.min(beat*chordDuration, end-t);
      const cpat = choose(rng, chordGrooves);
      cpat.forEach(([offset,duration]) => {
        const hitT=t+offset*beat;
        if(hitT>=end-1.45) return;
        const hitDur=Math.min(duration*beat,end-hitT);
        events.push({type:"chord", t:hitT, dur:hitDur, notes:chord.notes.slice(0, mood==="ambient"?3:4), name, vel:(.48+rng()*.22)*(offset===0?1:.82)});
      });
      const bpat = choose(rng, bassGrooves);
      bpat.forEach(([offset,duration,interval]) => {
        const hitT=t+offset*beat;
        if(hitT>=end-1.45) return;
        events.push({type:"bass", t:hitT, dur:Math.min(duration*beat,end-hitT), note:chord.root+interval, name, vel:.38+rng()*.28});
      });
    }
    // Melody: varied rhythm cells + recognizable contour motifs, with small phrase-to-phrase changes.
    const [low,high] = cfg.range;
    const rhythmPatterns = character.rhythms;
    const motifShapes = character.shapes;
    const scale = (mood === "retro" || mood === "japanese" ? [0,2,4,7,9] : key.scale).map(pc=>(pc+key.shift)%12);
    function candidatesFor(chord, around) {
      const out=[];
      for(let n=low;n<=high;n++) {
        if(scale.includes((n%12+12)%12) && Math.abs(n-around)<=12) {
          const pc=(n%12+12)%12;
          const chordTone=chord.notes.some(m=>m%12===pc);
          out.push({n,w:(chordTone?4.5:1)*(Math.abs(n-around)<=2?1.6:1)});
        }
      }
      if (!out.length) return candidatesFor(chord, Math.round((low+high)/2));
      return out;
    }
    function pickPitch(chord, target, previous, allowLeap=false) {
      let pool=candidatesFor(chord,target).filter(c=>allowLeap || Math.abs(c.n-previous)<=7);
      if(!pool.length) pool=candidatesFor(chord,target);
      // Favor the intended contour, but let chord tones and random variation shape the result.
      return weighted(rng,pool.map(c=>({v:c.n,w:c.w/(1+Math.abs(c.n-target)*.8)})));
    }
    let t = 1, lastNote = 69 + Math.floor(rng()*8), phraseIndex=0, lastShape=null;
    // Keep the original four moods' timing and seeded event order intact.
    const arranged = !["soft", "playful", "ambient", "retro"].includes(mood);
    const beatEnd = end - (arranged ? beat * 1.5 : .42);
    while (t < beatEnd) {
      const pat = choose(rng, rhythmPatterns);
      let shape;
      if(lastShape && rng()<.28) {
        shape=lastShape.slice();
        if(rng()<.55) shape=shape.map((v,i)=>i===0?0:v+(rng()<.5?-1:1));
      } else shape=choose(rng,motifShapes).slice();
      lastShape=shape.slice();
      const transposition=(rng()<character.leap ? choose(rng,[-5,-2,2,5]) : 0);
      const phraseStart=lastNote;
      for(let j=0;j<pat.length && t<beatEnd;j++) {
        const durBeats=pat[j], dur=durBeats*beat;
        const chordName=chordAt(t), chord=shiftedChord(chordName);
        const interval=shape[j%shape.length] + (j>=shape.length ? choose(rng,[-2,0,0,2]) : 0) + transposition;
        const target=(j===0 ? phraseStart + choose(rng,[-2,0,0,2]) : phraseStart+interval);
        let note=pickPitch(chord,target,lastNote,j===0);
        // Phrase endings lean toward stable chord tones; occasional octave/skip keeps seeds distinct.
        if(j===pat.length-1 && rng()<.62) {
          const stable=candidatesFor(chord,target).filter(c=>chord.notes.some(m=>m%12===c.n%12));
          if(stable.length) note=weighted(rng,stable.map(c=>({v:c.n,w:1/(1+Math.abs(c.n-target)*.65)})));
        }
        const accent=(j===0?1.08:(durBeats<=.25?.78:.94));
        const velocity=(.48+rng()*.40)*accent;
        events.push({type:"melody",t,dur:Math.min(dur,beatEnd-t),note,vel:velocity,name:chordName,motif:phraseIndex});
        lastNote=note;
        t+=dur;
      }
      phraseIndex++;
      // Optional offbeat breath; its probability is seed-dependent and mood-specific.
      const restChance=Math.min(.68, character.rest + (mood==="ambient"?.12:(mood==="soft"?.06:0)));
      if(rng()<restChance && t<beatEnd-beat*.8) t+=choose(rng,[.125,.25,.25])*beat;
    }
    if (arranged) arrange(events, mood, beat, end, progression, shiftedChord, rng);
    // Leave the last phrase clear for the cadence.
    const cadenceStart = Math.max(1, end - beat*1.5);
    const pickup = mood === "japanese" ? (minor ? 67 : 74) : key.cadence[0];
    events.push({type:"melody", t:cadenceStart, dur:beat*.5, note:pickup+key.shift, vel:.68, name:key.dominant, cadence:true});
    events.push({type:"melody", t:cadenceStart+beat*.5, dur:Math.max(.12,end-(cadenceStart+beat*.5)), note:key.cadence[1]+key.shift, vel:.78, name:key.finalLabel, cadence:true});
    // Resolve when the finished drawing returns, then hold the tonic sonority into the visual outro.
    events.push({type:"final", t:finalStart, dur:duration-finalStart, notes:finalChord.notes.map(n=>n+key.shift), name:key.finalLabel, vel:.78});
    events.sort((a,b)=>a.t-b.t || ({bass:0,chord:1,melody:2,final:3}[a.type]-({bass:0,chord:1,melody:2,final:3}[b.type])));
    return {mood,character:characterName,characterLabel:character.label,key:keyName,keyLabel:key.label,mode:key.mode,duration,seed,bpm:cfg.bpm,drawEnd:end,finalStart,beat,cfg,events};
  }
  function arrange(events, mood, beat, end, progression, shiftedChord, rng) {
    const cutoff = end - 1.5 * beat;
    const original = events.splice(0);
    for (const e of original) {
      if (mood === "jazz") {
        // Swing eighth notes while keeping each downbeat in place.
        const phase = (e.t / beat) % 1;
        e.t += Math.min(phase, 1 - phase) * beat / 3;
        if (e.type === "bass") continue;
        if (e.type === "chord") {
          e.t += beat * 2/3;
          e.dur = Math.min(e.dur, beat * .68);
        }
      }
      if (e.t >= cutoff) continue;
      e.dur = Math.min(e.dur, cutoff - e.t);
      if (mood === "quirky") {
        e.dur *= .46;
        if (e.type === "bass" && rng() < .5) e.note += 12;
        if (e.type === "melody" && rng() < .32) e.note += e.note < 72 ? 12 : -12;
      }
      if (mood === "bittersweet" && e.type === "melody") {
        e.dur = Math.min(cutoff - e.t, e.dur * 1.25);
      }
      if (e.type === "chord" && ["sparkle","rush","japanese","bittersweet"].includes(mood)) {
        const fast = mood === "rush";
        const step = beat * (fast ? .25 : .5);
        const order = fast ? [0,2,1,3] : mood === "bittersweet" ? [3,2,1,0] : [0,1,2,3];
        for (let i=0; i*step < e.dur - .001; i++) {
          const note = e.notes[order[i % 4]] + (mood === "sparkle" ? 12 : 0);
          events.push({...e, t:e.t+i*step, notes:[note], dur:Math.min(step*(fast ? 1.4 : 2.6), cutoff-e.t-i*step)});
        }
      } else {
        events.push(e);
      }
    }
    if (mood === "jazz") {
      for (let i=0; i*beat < cutoff; i++) {
        const index = Math.floor(i/2);
        const chord = shiftedChord(progression[index % progression.length]);
        const next = shiftedChord(progression[(index+1) % progression.length]);
        const note = i%2 ? choose(rng, [chord.root+7, next.root-1, next.root+1]) : chord.root;
        events.push({type:"bass", t:i*beat, dur:Math.min(.95*beat, cutoff-i*beat), note, vel:.62});
      }
    }
  }

  function envelope(gain, t, dur, peak, decay, release=.05) {
    const d=Math.max(.035,dur);
    gain.gain.setValueAtTime(0.0001,t);
    gain.gain.linearRampToValueAtTime(Math.max(.0002,peak),t+Math.min(.018,d*.25));
    const sustainTime=Math.max(t+Math.min(.02,d*.25),t+d*(1-decay));
    gain.gain.setValueAtTime(Math.max(.0002,peak*(decay>.45?.50:.24)),sustainTime);
    gain.gain.linearRampToValueAtTime(.0001,t+d+release);
  }
  function createVoice(ctx, dest, freq, t, dur, type, peak, decay=.3, pan=0) {
    const osc=ctx.createOscillator(), gain=ctx.createGain();
    osc.type=type; osc.frequency.setValueAtTime(freq,t);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0002,peak),t+.012);
    gain.gain.exponentialRampToValueAtTime(Math.max(.00015,peak*(decay>.45?.38:.15)),t+Math.max(.025,dur*.22));
    gain.gain.exponentialRampToValueAtTime(.0001,t+dur);
    osc.connect(gain);
    if (ctx.createStereoPanner) {
      const p=ctx.createStereoPanner();p.pan.value=pan;gain.connect(p);p.connect(dest);
    } else gain.connect(dest);
    osc.start(t); osc.stop(t+dur+.02);
    return [osc,gain];
  }
  function scheduleSong(ctx, song, startAt, destination, leadIn) {
    const cfg=song.cfg;
    const master=ctx.createGain(); master.gain.value=1.5;
    const compressor=ctx.createDynamicsCompressor();
    compressor.threshold.value=-12;
    compressor.knee.value=6;
    compressor.ratio.value=6;
    compressor.attack.value=.003;
    compressor.release.value=.15;
    master.connect(compressor); compressor.connect(destination);
    const dry=ctx.createGain(); dry.gain.value=1; dry.connect(master);
    const voices=[];
    // Keep the drawing cadence and final chord aligned by compressing the drawing
    // section to compensate for the configurable lead-in silence.

    const drawingScale=(song.drawEnd-leadIn)/song.drawEnd;
    for(const e of song.events){
      const isFinal=e.type==="final";
      const eventT=isFinal ? e.t : leadIn + e.t*drawingScale;
      const dur=Math.max(.06, e.dur*(isFinal?1:drawingScale));
      const t=startAt+eventT;
      if(e.type==="chord" || isFinal){
        const notes=e.notes;
        notes.forEach((n,i)=>{
          const delay = isFinal ? i * (cfg.roll ?? 0) : 0;
          const noteDur=isFinal?Math.min(dur, song.duration-e.t)-delay:Math.min(dur, song.drawEnd-eventT);
          if(noteDur<=0)return;
          const pan=(i-(notes.length-1)/2)*.12;
          voices.push(...createVoice(ctx,dry,midiHz(n),t+delay,noteDur,cfg.wave,
            (isFinal?.075:.040)*e.vel, isFinal?.52:.28,pan));
          if (isFinal && song.mood === "quirky") {
            createVoice(ctx,dry,midiHz(n+12),t+.23,noteDur,cfg.wave,.026,.52,pan);
          }
        });
      } else if(e.type==="bass"){
        voices.push(...createVoice(ctx,dry,midiHz(e.note),t,Math.min(dur,Math.max(.06,song.drawEnd-eventT)),"sine",.065*e.vel,.35,0));
      } else if(e.type==="melody"){
        const peak=cfg.melodyVol*.18*e.vel;
        if (cfg.partial) {
          createVoice(ctx,dry,midiHz(e.note)*cfg.partial,t,Math.min(dur,.24),"sine",peak*.42,.3);
        }
        voices.push(...createVoice(ctx,dry,midiHz(e.note),t,Math.min(dur,.7*drawingScale),cfg.melodyWave,peak,cfg.decay,(e.note%2?-.12:.12)));
      }
    }
    return {master,voices};
  }

  return async function render(settings, timeline) {
    const { mood, seed, key, character } = settings;
    const song = buildSong(mood, timeline, seed, key, character);
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new Offline(2, timeline.duration * 44100, 44100);
    const output = ctx.createGain();
    output.connect(ctx.destination);
    output.gain.setValueAtTime(1, timeline.duration - 0.2);
    output.gain.linearRampToValueAtTime(0, timeline.duration);
    scheduleSong(ctx, song, 0, output, timeline.drawingStart);
    return ctx.startRendering();
  };
})();
