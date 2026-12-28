/**
 * Découpe MP3 à la trame près (26 ms) — logique pure, sans réencodage.
 * Sert à retirer les silences de tête et de queue avant l'assemblage des versets.
 */

const BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
const SAMPLE_RATES = [44100, 48000, 32000]
const SAMPLES_PER_FRAME = 1152

export type Mp3Frames = {
  data: Uint8Array<ArrayBuffer>
  /** Position de chaque trame, plus la fin de la dernière. */
  offsets: number[]
  /** Durée d'une trame en secondes. */
  frameDuration: number
}

/** Taille de la trame MPEG-1 Layer III qui commence à `i`, ou 0. */
function frameAt(d: Uint8Array, i: number): { size: number; rate: number } | null {
  if (i + 4 > d.length || d[i] !== 0xff || (d[i + 1] & 0xfe) !== 0xfa) return null
  const bitrate = BITRATES[d[i + 2] >> 4]
  const rate = SAMPLE_RATES[(d[i + 2] >> 2) & 3]
  if (!bitrate || !rate) return null
  return { size: Math.floor((144000 * bitrate) / rate) + ((d[i + 2] >> 1) & 1), rate }
}

/** Trame d'information Xing/Info : des métadonnées, décodées comme 26 ms de silence. */
function isInfoFrame(d: Uint8Array, start: number): boolean {
  const mono = d[start + 3] >> 6 === 3
  const tag = start + 4 + (mono ? 17 : 32)
  const name = String.fromCharCode(...d.subarray(tag, tag + 4))
  return name === 'Xing' || name === 'Info'
}

/** Repère les trames audio, étiquettes ID3 et trame d'information écartées. Null si illisible. */
export function parseMp3(data: Uint8Array<ArrayBuffer>): Mp3Frames | null {
  let i = 0
  if (data[0] === 0x49 && data[1] === 0x44 && data[2] === 0x33) {
    i = 10 + ((data[6] << 21) | (data[7] << 14) | (data[8] << 7) | data[9])
  }
  const offsets: number[] = []
  let rate = 0
  let end = 0
  while (i + 4 <= data.length) {
    const frame = frameAt(data, i)
    const next = frame ? i + frame.size : 0
    // une vraie trame est suivie d'une autre — ou de la fin du fichier
    if (!frame || next > data.length || (rate && frame.rate !== rate) || (!offsets.length && next + 4 <= data.length && !frameAt(data, next))) {
      if (offsets.length) break
      i += 1
      continue
    }
    if (offsets.length || !isInfoFrame(data, i)) {
      offsets.push(i)
      end = next
    }
    rate = frame.rate
    i = next
  }
  if (!offsets.length) return null
  offsets.push(end)
  return { data, offsets, frameDuration: SAMPLES_PER_FRAME / rate }
}

export function frameCount(mp3: Mp3Frames): number {
  return mp3.offsets.length - 1
}

export function sliceFrames(mp3: Mp3Frames, from: number, to: number): Uint8Array<ArrayBuffer> {
  return mp3.data.slice(mp3.offsets[from], mp3.offsets[to])
}

/**
 * Trames à garder pour que la voix commence et finisse sans blanc : deux trames
 * d'amorce (le décodeur MP3 s'appuie sur la trame précédente), puis `tailMargin`
 * secondes de résonance après la dernière voix audible.
 */
export function voicedRange(count: number, frameDuration: number, voiceStart: number, voiceEnd: number, tailMargin: number): [number, number] {
  const from = Math.min(count - 1, Math.max(0, Math.floor(voiceStart / frameDuration) - 2))
  const to = Math.min(count, Math.max(from + 1, Math.ceil((voiceEnd + tailMargin) / frameDuration)))
  return [from, to]
}
