import * as Speech from 'expo-speech';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { requestSpeech } from './api';

let player: AudioPlayer | null = null;
// Each new reply gets a number, so an old reply can never start late
let currentRun = 0;
// So that Stop can tell the screen the voice has ended
let currentOnState: ((speaking: boolean) => void) | null = null;
// So that Stop can end the piece that is playing right now
let finishCurrentPiece: ((ok: boolean) => void) | null = null;

// A spoken reply must stay short (same limit as the server)
const MAX_SPEECH_CHARS = 600;
// The first piece is small, so the voice can start quickly
const FIRST_CHUNK_MAX = 140;
// The other pieces are bigger, to keep the number of requests low
const NEXT_CHUNK_MAX = 260;
// If a piece has not started after this time, use the device voice
const START_TIMEOUT_MS = 8000;

// Arabic letters -> speak Arabic, otherwise English (device voice fallback)
export function detectSpeechLanguage(text: string): string {
  return /[؀-ۿ]/.test(text) ? 'ar-SA' : 'en-US';
}

// Remove emoji and symbols that sound bad when read aloud
export function cleanForSpeech(text: string): string {
  return text
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ')
    .replace(/[*_`#>~|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Cut very long text at the last full sentence
function limitLength(text: string): string {
  if (text.length <= MAX_SPEECH_CHARS) return text;
  const cut = text.slice(0, MAX_SPEECH_CHARS);
  const end = Math.max(
    cut.lastIndexOf('.'),
    cut.lastIndexOf('!'),
    cut.lastIndexOf('?'),
    cut.lastIndexOf('؟')
  );
  return end > 200 ? cut.slice(0, end + 1) : cut;
}

// Split the reply into pieces of whole sentences.
// Piece 1 is short (fast to create), the next pieces are longer.
export function splitForSpeech(text: string): string[] {
  // Split only where a sentence end is followed by a space,
  // so "3.5g" stays in one piece
  const sentences = text
    .split(/(?<=[.!?؟])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const limit = chunks.length === 0 ? FIRST_CHUNK_MAX : NEXT_CHUNK_MAX;
    if (current && current.length + 1 + sentence.length > limit) {
      chunks.push(current);
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current) chunks.push(current);

  return chunks;
}

function releasePlayer(): void {
  if (player) {
    try {
      player.pause();
      player.remove();
    } catch {
      // already released
    }
    player = null;
  }
}

export function stopSpeaking(): void {
  currentRun += 1;
  releasePlayer();
  Speech.stop();
  finishCurrentPiece?.(false);
  finishCurrentPiece = null;
  currentOnState?.(false);
  currentOnState = null;
}

// Device voice for ONE piece: resolves when it is finished or stopped
function speakWithDevice(text: string): Promise<void> {
  return new Promise((resolve) => {
    Speech.speak(text, {
      language: detectSpeechLanguage(text),
      rate: 0.95,
      onDone: () => resolve(),
      onStopped: () => resolve(),
      onError: () => resolve(),
    });
  });
}

// Gemini voice for ONE piece (an audio link from the server).
// Resolves true when it played to the end, false if it never started
// or was stopped.
function playPiece(
  url: string,
  run: number,
  onFirstSound?: () => void
): Promise<boolean> {
  return new Promise((resolve) => {
    let started = false;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      finishCurrentPiece = null;
      releasePlayer();
      resolve(ok);
    };
    finishCurrentPiece = finish;

    try {
      const next = createAudioPlayer({ uri: url });
      player = next;
      next.volume = 1;
      next.muted = false;

      next.addListener('playbackStatusUpdate', (status) => {
        if (run !== currentRun) return;
        if (status.playing && !started) {
          started = true;
          onFirstSound?.();
        }
        if (status.didJustFinish) finish(true);
      });
      next.play();

      // Never stay quiet: if it does not start, let the caller use the device voice
      timer = setTimeout(() => {
        if (!started) finish(false);
      }, START_TIMEOUT_MS);
    } catch (error) {
      console.warn('Could not play the voice piece:', error);
      finish(false);
    }
  });
}

// Read the assistant's reply aloud.
//
// Pipeline ("streaming" by sentences):
//   1. split the reply into pieces (the first one is short)
//   2. ask the server for ALL pieces at the same time
//   3. play piece 1 as soon as it is ready; the other pieces are
//      created while piece 1 is playing, so there is no long wait
//
// `onState` tells the screen when the voice starts and stops,
// so it can show a Stop button.
export async function speakReply(
  text: string,
  onState: (speaking: boolean) => void
): Promise<void> {
  const clean = limitLength(cleanForSpeech(text));
  if (!clean) return;

  stopSpeaking();
  const run = currentRun;
  currentOnState = onState;
  const startedAt = Date.now();

  try {
    // iPhone: allow sound even when the silent switch is on
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  } catch (error) {
    console.warn('Could not set audio mode:', error);
  }

  onState(true);

  const pieces = splitForSpeech(clean);

  // Start every request now. null = this piece failed.
  const requests = pieces.map((piece) =>
    requestSpeech(piece).catch((error) => {
      console.warn('Voice piece failed:', error);
      return null;
    })
  );

  for (let i = 0; i < pieces.length; i++) {
    const url = await requests[i];
    if (run !== currentRun) return; // a newer reply or Stop came first

    let played = false;
    if (url) {
      played = await playPiece(
        url,
        run,
        i === 0
          ? () =>
              console.log(
                `VOICE: first sound after ${Date.now() - startedAt} ms ` +
                  `(${pieces.length} pieces)`
              )
          : undefined
      );
      if (run !== currentRun) return;
    }

    // This piece failed or never started: read just this piece
    // with the device voice, then continue with the next one
    if (!played) {
      console.warn(`Piece ${i + 1} used the device voice`);
      await speakWithDevice(pieces[i]);
      if (run !== currentRun) return;
    }
  }

  if (run === currentRun) {
    currentOnState = null;
    onState(false);
  }
}