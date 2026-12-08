/**
 * Listens to the candidate without the browser's speech recognition. It records the microphone, tells speech
 * from silence by its loudness, and has Google turn the speech into text (see /api/voice/transcribe).
 *
 * The answer goes to Google in parts. A part is cut at each pause and sent at once, while the candidate is
 * still thinking or speaking, so the words show up phrase by phrase and almost nothing is left to wait for
 * when the answer ends. The caller decides when the answer is over from `status()`.
 *
 * Loudness is only a first guess. A quiet voice, a distant microphone or a noisy room put much of the speech
 * under the line, and on 8 Dec 2026 a real answer of 12 seconds came out as three words and was cut off after
 * a few seconds. So, once an answer has started:
 *   1. nothing is thrown away: every part starts where the last one ended;
 *   2. speech stays speech down to a lower level than it takes to start it;
 *   3. a part is only cut at a pause that is as quiet as the room gets. A "pause" with sound in it may be soft
 *      speech, and the recording goes on in one piece;
 *   4. before a silence ends the answer, the caller has it checked (`probe()`): unless it is as quiet as the
 *      room gets, Google listens to a copy of it, and words in it mean the candidate is still speaking.
 */

/** A pause this long ends a part: it is sent for transcription right away. */
const PAUSE_MS = 700;
/** A part is cut here at the latest, pause or not (Google takes about a minute per request). */
const PART_MAX_S = 45;
/** Loudness (0–1, root mean square) below which a block is silence in a quiet room. */
const QUIET = 0.008;
/** In a noisy room the line between silence and speech rises with the noise, up to here. */
const QUIET_MAX = 0.04;
/** Once speech has started, it lasts down to this share of the level that starts it (and never below STAY_MIN): soft words and sentence ends belong to it. */
const STAY = 0.7;
const STAY_MIN = 0.005;
/** Google checks a stretch that loudness takes for silence from this length on: in less, it finds no words even where there are some… */
const TAIL_MIN_S = 1;
/** When the answer is over, what is left is sent from this length on. */
const REST_MIN_S = 0.3;
/** …and, with no speech before it in its part, is sent or dropped at this length at the latest. */
const TAIL_MAX_S = 20;
/** No check is needed where such a stretch is as quiet as the room's quietest moment: within this factor of it, or under DEAD_QUIET. */
const DEAD_QUIET = 0.002;
const DEAD_QUIET_OVER_FLOOR = 1.6;
/** Speech starts with this much sound in a row, so a click or a key press doesn't count. */
const ONSET_MS = 200;
/**
 * While the interviewer has the floor the recorder goes on, to hear the candidate cut in. What is left of the
 * interviewer's own voice in the microphone must not pass for the candidate: speech then has to last this long…
 */
const GUARD_ONSET_MS = 380;
/** …and be at least this loud. */
const GUARD_LEVEL = 0.025;
/** Kept from before the first word, so its beginning isn't clipped. */
const LEAD_MS = 400;
/** Sound before the first word that is no silence may be a soft start of the sentence: that much more of it is kept. */
const LEAD_SOFT_MS = 8000;
/** The noise level is the quietest moment of the last few seconds. */
const NOISE_WINDOW_MS = 10_000;
const TARGET_RATE = 16000;

type Result = { text: string; end?: number } | { error: string };

interface Part {
  result?: Result;
  done: Promise<void>;
}

/** Numbers about the microphone during one answer, to find out why speech was missed. No audio, no words. */
export interface MicStats {
  floor: number;
  startsAt: number;
  peak: number;
  /** Share of the answer's blocks that counted as speech by loudness. */
  loudShare: number;
  parts: number;
  /** Silences that were checked, how many of those went to Google, and how many held words. */
  probes: number;
  checked: number;
  hadWords: number;
}

export interface Heard {
  /** Speech was heard in this answer. */
  spoke: boolean;
  /** How long it has been silent since the last speech; 0 before any speech. */
  quietMs: number;
  /** The words so far, in order, as far as Google has returned them. */
  text: string;
  /** Speech that isn't text yet, or a silence Google is still checking for words. */
  pending: boolean;
  /** Google could not transcribe a part of this answer, so its text can't be complete. */
  failed: boolean;
  /** When the first and the last speech were heard (Date.now()). */
  firstAt: number;
  lastAt: number;
}

async function request(pcm: Int16Array<ArrayBuffer>, rate: number, language: string, times: boolean): Promise<Result> {
  try {
    const res = await fetch(`/api/voice/transcribe?rate=${rate}&lang=${encodeURIComponent(language)}${times ? "&times=1" : ""}`, {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: pcm.buffer,
      signal: AbortSignal.timeout(30000),
    });
    const d = (await res.json().catch(() => ({}))) as { text?: string; end?: number; error?: string };
    if (!res.ok) return { error: d.error || `The server answered ${res.status}.` };
    return { text: d.text ?? "", end: typeof d.end === "number" ? d.end : undefined };
  } catch {
    return { error: "No answer from the server." };
  }
}

/** One more try after a failure: a part that is lost can't be recorded again. */
async function sendPart(pcm: Int16Array<ArrayBuffer>, rate: number, language: string, times = false): Promise<Result> {
  const first = await request(pcm, rate, language, times);
  if ("text" in first) return first;
  await new Promise((r) => setTimeout(r, 400));
  return request(pcm, rate, language, times);
}

function join(blocks: Int16Array<ArrayBuffer>[]) {
  let samples = 0;
  for (const b of blocks) samples += b.length;
  const all = new Int16Array(samples);
  let at = 0;
  for (const b of blocks) {
    all.set(b, at);
    at += b.length;
  }
  return all;
}

/** Speech recognition works at 16 kHz. Browsers that record at 44.1 or 48 kHz send three times too much without this. */
function to16k(pcm: Int16Array<ArrayBuffer>, rate: number): { pcm: Int16Array<ArrayBuffer>; rate: number } {
  if (rate < TARGET_RATE * 1.2) return { pcm, rate };
  const step = rate / TARGET_RATE;
  const out = new Int16Array(Math.floor(pcm.length / step));
  for (let i = 0; i < out.length; i++) {
    // The average of the samples each new one stands for, which also removes what 16 kHz can't carry.
    const from = Math.floor(i * step);
    const to = Math.min(pcm.length, Math.max(from + 1, Math.floor((i + 1) * step)));
    let sum = 0;
    for (let j = from; j < to; j++) sum += pcm[j];
    out[i] = sum / (to - from);
  }
  return { pcm: out, rate: TARGET_RATE };
}

export class Ears {
  private ctx: AudioContext;
  private source: MediaStreamAudioSourceNode;
  private node: ScriptProcessorNode;
  private sink: GainNode;
  private blockMs: number;
  // The part being recorded: its blocks, and how loud each one is.
  private blocks: Int16Array<ArrayBuffer>[] = [];
  private blockLevels: number[] = [];
  private samples = 0;
  // Speech was found in this part: by its loudness, or by Google in a check.
  private voiced = false;
  private loudRun = 0;
  private quietRun = 0;
  /** The last block of this part that was loud enough to be speech; -1 if none. */
  private lastLoud = -1;
  // Checks of what loudness takes for silence (see probe()): how far they reach in this part, and how many are at Google.
  private part = 0;
  private checkedTo = 0;
  private tailOpen = 0;
  private checking = 0;
  private levels: number[] = [];
  // The answer being recorded.
  private parts: Part[] = [];
  private answer = 0;
  private active = false;
  private held = false;
  private guarded = false;
  private spoke = false;
  private firstAt = 0;
  private lastAt = 0;
  private peak = 0;
  private blocksIn = 0;
  private loudIn = 0;
  private probes = 0;
  private checked = 0;
  private hadWords = 0;

  /** `onChange`: speech started, or more text arrived. Read `status()`. */
  constructor(
    stream: MediaStream,
    private language: string,
    private onChange: () => void = () => {},
  ) {
    // 16 kHz is what speech recognition works with. Chrome and Safari convert the microphone to it;
    // Firefox refuses a context at another rate than the microphone's, so there we convert each part ourselves.
    let ctx: AudioContext;
    let source: MediaStreamAudioSourceNode;
    try {
      ctx = new AudioContext({ sampleRate: TARGET_RATE });
      source = ctx.createMediaStreamSource(stream);
    } catch {
      ctx = new AudioContext();
      source = ctx.createMediaStreamSource(stream);
    }
    this.ctx = ctx;
    this.source = source;
    const size = ctx.sampleRate > 24000 ? 4096 : 2048;
    this.blockMs = (size / ctx.sampleRate) * 1000;
    this.node = ctx.createScriptProcessor(size, 1, 1);
    this.node.onaudioprocess = (e) => this.take(e.inputBuffer.getChannelData(0));
    // The recorder only runs while it leads somewhere; this output is silent.
    this.sink = ctx.createGain();
    this.sink.gain.value = 0;
    this.source.connect(this.node);
    this.node.connect(this.sink);
    this.sink.connect(ctx.destination);
  }

  /** A new answer starts: forget the previous one. */
  begin() {
    this.answer++;
    this.clearPart();
    this.parts = [];
    this.spoke = false;
    this.firstAt = 0;
    this.lastAt = 0;
    this.peak = this.blocksIn = this.loudIn = this.probes = this.checked = this.hadWords = this.checking = 0;
    this.active = true;
    void this.ctx.resume().catch(() => {});
  }

  /** While the microphone is muted, nothing is recorded, and the silence doesn't count as the end of the answer. */
  hold(on: boolean) {
    if (this.held === on) return;
    this.held = on;
    if (on) this.cut(true);
    else if (this.spoke) this.lastAt = Date.now();
  }

  /** The interviewer is speaking or about to: be harder to convince that the candidate is speaking (see GUARD_ONSET_MS). */
  guard(on: boolean) {
    this.guarded = on;
  }

  status(): Heard {
    const texts: string[] = [];
    // Only what is complete from the start: a later part that came back first waits for the ones before it.
    for (const p of this.parts) {
      if (!p.result || "error" in p.result) break;
      if (p.result.text) texts.push(p.result.text);
    }
    return {
      spoke: this.spoke,
      quietMs: this.spoke && !this.held ? Math.max(0, Date.now() - this.lastAt) : 0,
      text: texts.join(" ").replace(/\s+/g, " ").trim(),
      pending: this.voiced || this.checking > 0 || this.parts.some((p) => !p.result),
      failed: this.parts.some((p) => !!p.result && "error" in p.result),
      firstAt: this.firstAt,
      lastAt: this.lastAt,
    };
  }

  /**
   * Check what loudness has taken for silence: this part since its last loud moment, or since the last check.
   * Where it is not as quiet as the room gets, Google listens to a copy of it. If that holds words, the candidate
   * is still speaking: "last heard" moves to the end of the last word, and the part goes on. If it holds none, the
   * sound was noise, and a part with speech in it is sent off. False when there is too little to check yet
   * (`atLeast` seconds, for the caller to space the checks out).
   */
  probe(atLeast = TAIL_MIN_S) {
    if (!this.active || this.held || !this.spoke) return false;
    const from = Math.max(this.checkedTo, this.lastLoud + 1);
    const all = join(this.blocks.slice(from));
    const seconds = all.length / this.ctx.sampleRate;
    if (seconds < Math.max(TAIL_MIN_S, atLeast)) return false;
    this.checkedTo = this.blocks.length;
    this.probes++;
    // Dead quiet: silence for sure. (A part with speech in it has been cut at such a pause already, see take().)
    if (this.deadQuiet(from)) return true;
    const { pcm, rate } = to16k(all, this.ctx.sampleRate);
    const { answer, part } = this;
    const endAt = Date.now();
    this.checked++;
    this.checking++;
    this.tailOpen++;
    void sendPart(pcm, rate, this.language, true).then((r) => {
      if (answer !== this.answer) return;
      this.checking--;
      const same = part === this.part;
      if (same) this.tailOpen--;
      // A check that fails counts as silence: nothing that was heard as speech depends on it.
      if ("text" in r && r.text.trim()) {
        this.hadWords++;
        const lastWord = r.end != null ? endAt - (seconds - r.end) * 1000 : endAt;
        this.lastAt = Math.max(this.lastAt, Math.min(endAt, lastWord));
        if (same) this.voiced = true;
      } else if (same && this.voiced && this.lastLoud < from && this.active) {
        this.cut();
      }
      if (this.active) this.onChange();
    });
    return true;
  }

  /**
   * Asked right before a silence ends the answer: is everything since the last speech accounted for, as dead
   * quiet or as checked by Google? If not, a check is on its way (or will be, once there is enough sound to check),
   * and the caller should ask again in a moment. The first second of a sentence spoken softly is caught here.
   */
  settled() {
    if (this.checking > 0) return false;
    if (!this.active || this.held || !this.spoke) return true;
    if (this.deadQuiet(Math.max(this.checkedTo, this.lastLoud + 1))) return true;
    this.probe();
    return false;
  }

  /** The blocks of the current part from `from` on are as quiet as the room's quietest moment (but for a click). */
  private deadQuiet(from: number) {
    const levels = this.blockLevels.slice(Math.max(0, from)).sort((a, b) => a - b);
    if (!levels.length) return true;
    return levels[Math.floor((levels.length - 1) * 0.9)] <= Math.max(DEAD_QUIET, this.floor() * DEAD_QUIET_OVER_FLOOR);
  }

  stats(): MicStats {
    const r = (n: number) => Math.round(n * 10000) / 10000;
    return {
      floor: r(this.floor()),
      startsAt: r(this.threshold()),
      peak: r(this.peak),
      loudShare: this.blocksIn ? Math.round((this.loudIn / this.blocksIn) * 100) / 100 : 0,
      parts: this.parts.length,
      probes: this.probes,
      checked: this.checked,
      hadWords: this.hadWords,
    };
  }

  /** What was taken for speech held no words (a cough, a door): carry on as if nothing was said. */
  forget() {
    this.clearPart();
    this.parts = [];
    this.spoke = false;
    this.firstAt = 0;
    this.lastAt = 0;
  }

  private clearPart() {
    this.blocks = [];
    this.blockLevels = [];
    this.samples = 0;
    this.voiced = false;
    this.loudRun = 0;
    this.quietRun = 0;
    this.lastLoud = -1;
    this.part++;
    this.checkedTo = 0;
    this.tailOpen = 0;
  }

  /** The room's own noise: the quietest moment of the last few seconds. */
  private floor() {
    let floor = Infinity;
    for (const l of this.levels) if (l < floor) floor = l;
    return Number.isFinite(floor) ? floor : 0;
  }

  /** Where silence ends and speech begins right now: above the room's own noise. */
  private threshold() {
    return Math.min(QUIET_MAX, Math.max(QUIET, this.floor() * 2.5));
  }

  private take(input: Float32Array) {
    if (!this.active || this.held) return;
    const block = new Int16Array(input.length);
    let sum = 0;
    for (let i = 0; i < input.length; i++) {
      const v = Math.max(-1, Math.min(1, input[i]));
      block[i] = v * 32767;
      sum += v * v;
    }
    const level = Math.sqrt(sum / input.length);
    // Once the candidate is speaking, the guard no longer applies: their pauses and soft words belong to the answer.
    const guarding = this.guarded && !this.voiced;
    const starts = this.threshold();
    const stays = Math.min(starts * STAY, Math.max(STAY_MIN, this.floor() * 1.8));
    const loud = level > (guarding ? Math.max(GUARD_LEVEL, starts * 1.5) : this.voiced ? stays : starts);
    if (this.spoke) {
      this.blocksIn++;
      if (loud) this.loudIn++;
      if (level > this.peak) this.peak = level;
    }
    this.levels.push(level);
    if (this.levels.length > NOISE_WINDOW_MS / this.blockMs) this.levels.shift();
    this.blocks.push(block);
    this.blockLevels.push(level);
    this.samples += block.length;

    const now = Date.now();
    if (loud) {
      this.loudRun++;
      this.quietRun = 0;
      if (this.voiced || this.loudRun * this.blockMs >= (guarding ? GUARD_ONSET_MS : ONSET_MS)) {
        this.voiced = true;
        this.lastAt = now;
        this.lastLoud = this.blocks.length - 1;
        if (!this.spoke) {
          this.spoke = true;
          this.firstAt = now - this.loudRun * this.blockMs;
          this.onChange();
        }
      }
    } else {
      this.loudRun = 0;
      // Before the answer starts, keep only a moment of lead-in; more where there is sound in it, which may be the
      // sentence beginning softly (not while the interviewer speaks: that sound is their voice). Once the answer has
      // started, keep everything: what looks like silence may be soft speech, and it goes to Google with the next
      // part (see also probe()).
      if (!this.voiced && !this.spoke) {
        this.quietRun = level <= Math.max(DEAD_QUIET, this.floor() * DEAD_QUIET_OVER_FLOOR) ? this.quietRun + 1 : 0;
        const silent = this.guarded || this.quietRun * this.blockMs >= PAUSE_MS;
        const keep = Math.ceil((silent ? LEAD_MS : LEAD_SOFT_MS) / this.blockMs);
        while (this.blocks.length > keep) {
          this.samples -= this.blocks.shift()!.length;
          this.blockLevels.shift();
        }
      }
    }
    const seconds = this.samples / this.ctx.sampleRate;
    if (this.voiced) {
      // A pause ends the part only if it is a real one: with sound in it, it may be soft speech (see probe()).
      const pause = Math.ceil(PAUSE_MS / this.blockMs);
      if (seconds >= PART_MAX_S || (now - this.lastAt >= PAUSE_MS && this.deadQuiet(this.blocks.length - pause))) this.cut();
    } else if (this.spoke && seconds >= TAIL_MAX_S) this.cut(true);
  }

  /**
   * Send what was recorded since the last part. With no speech found in it, it is dropped, except with `tail`:
   * then what no check has covered goes to Google in case it holds words, unless it is dead quiet.
   */
  private cut(tail = false) {
    const { voiced, samples } = this;
    let blocks = this.blocks;
    // A check is still at Google: it may find words, so all of it is sent.
    const sure = voiced || this.tailOpen > 0;
    if (!sure) blocks = tail && this.spoke && !this.deadQuiet(this.checkedTo) ? blocks.slice(this.checkedTo) : [];
    this.clearPart();
    if (!samples || !blocks.length) return;
    const all = join(blocks);
    if (!voiced && all.length / this.ctx.sampleRate < REST_MIN_S) return;
    const { pcm, rate } = to16k(all, this.ctx.sampleRate);
    const answer = this.answer;
    const part: Part = { done: Promise.resolve() };
    const endAt = Date.now();
    part.done = sendPart(pcm, rate, this.language).then((r) => {
      // A stretch sent only in case it holds words loses nothing if it can't be read: it counts as silence.
      part.result = !sure && "error" in r ? { text: "" } : r;
      if (answer !== this.answer) return;
      if (!voiced && "text" in r && r.text.trim()) this.lastAt = Math.max(this.lastAt, endAt);
      if (this.active) this.onChange();
    });
    this.parts.push(part);
  }

  /** The answer is over: its text, or why Google could not give it. */
  async finish(): Promise<Result> {
    this.active = false;
    this.cut(true);
    const parts = this.parts;
    await Promise.all(parts.map((p) => p.done));
    const failed = parts.map((p) => p.result).find((r): r is { error: string } => !!r && "error" in r);
    if (failed) return failed;
    return {
      text: parts
        .map((p) => (p.result && "text" in p.result ? p.result.text : ""))
        .filter(Boolean)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim(),
    };
  }

  /** Drop the current recording without transcribing it. */
  cancel() {
    this.active = false;
    this.answer++;
    this.clearPart();
    this.parts = [];
  }

  close() {
    this.cancel();
    this.node.onaudioprocess = null;
    try {
      this.source.disconnect();
      this.node.disconnect();
      this.sink.disconnect();
    } catch {}
    if (this.ctx.state !== "closed") void this.ctx.close().catch(() => {});
  }
}
