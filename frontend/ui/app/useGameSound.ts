import { useEffect, useRef, useState } from 'react';
import { readPreference, savePreference } from './preferences';

const MUTE_KEY = 'meridiani.muted';

type Note = readonly [frequency: number, start: number, duration: number];
const cues = {
  select: [[440, 0, .055]],
  next: [[392, 0, .06], [440, .045, .075]],
  correct: [[440, 0, .13], [554.37, .08, .18]],
  partial: [[392, 0, .12], [415.3, .075, .14]],
  incorrect: [[349.23, 0, .14], [329.63, .085, .15]],
  finish: [[440, 0, .15], [554.37, .095, .16], [659.25, .19, .23]],
} satisfies Record<string, readonly Note[]>;
type Cue = keyof typeof cues;

function playNotes(audio: AudioContext, cue: Cue) {
  const output = audio.createGain();
  output.gain.value = cue === 'select' || cue === 'next' ? .045 : .095;
  output.connect(audio.destination);

  const now = audio.currentTime;
  for (const [frequency, offset, duration] of cues[cue]) {
    const tone = audio.createOscillator();
    const envelope = audio.createGain();
    const start = now + offset;
    tone.type = 'triangle';
    tone.frequency.value = frequency;
    envelope.gain.setValueAtTime(.001, start);
    envelope.gain.linearRampToValueAtTime(1, start + .009);
    envelope.gain.exponentialRampToValueAtTime(.001, start + duration);
    tone.connect(envelope).connect(output);
    tone.onended = () => { tone.disconnect(); envelope.disconnect(); };
    tone.start(start);
    tone.stop(start + duration);
  }
  return output;
}

export function useGameSound() {
  const [muted, setMuted] = useState(() => readPreference(MUTE_KEY) !== 'false');
  const muteRef = useRef(muted);
  const mounted = useRef(false);
  const context = useRef<AudioContext | null>(null);
  const voice = useRef<GainNode | null>(null);
  const sequence = useRef(0);

  function stop() {
    sequence.current++;
    voice.current?.disconnect();
    voice.current = null;
    const audio = context.current;
    context.current = null;
    if (audio && audio.state !== 'closed') void audio.close().catch(() => {});
  }
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; stop(); };
  }, []);

  async function play(cue: Cue) {
    if (!mounted.current || muteRef.current || document.hidden || !window.AudioContext) return;
    const id = ++sequence.current;
    try {
      const audio = context.current ??= new AudioContext();
      if (audio.state !== 'running') await audio.resume();
      if (sequence.current !== id || document.hidden || audio.state !== 'running') return;
      voice.current?.disconnect();
      voice.current = playNotes(audio, cue);
    } catch {
      return;
    }
  }

  function toggleMuted() {
    const next = !muteRef.current;
    muteRef.current = next;
    setMuted(next);
    savePreference(MUTE_KEY, String(next));
    if (next) stop();
    else play('select');
  }

  return { muted, toggleMuted, play };
}
