import { open } from 'node:fs/promises'

export type ImageType = 'png' | 'jpg' | 'webp' | 'svg'

const HEAD_BYTES = 4096

/**
 * Type réel d'une image, lu dans ses premiers octets (signature), jamais d'après le nom ni le
 * type déclaré par le navigateur (skill security-hardening). `null` : pas une image acceptée.
 */
export async function detectImageType(path: string): Promise<ImageType | null> {
  const handle = await open(path, 'r')
  try {
    const head = Buffer.alloc(HEAD_BYTES)
    const { bytesRead } = await handle.read(head, 0, HEAD_BYTES, 0)
    return imageTypeOf(head.subarray(0, bytesRead))
  } finally {
    await handle.close()
  }
}

export function imageTypeOf(head: Buffer): ImageType | null {
  if (head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'png'
  }
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpg'
  if (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP') {
    return 'webp'
  }
  if (isSvg(head.toString('utf8'))) return 'svg'
  return null
}

/**
 * Document SVG : BOM, déclaration XML, commentaires et DOCTYPE facultatifs, puis `<svg`.
 * Lecture linéaire, sans expression régulière à retour arrière (ReDoS).
 */
function isSvg(text: string): boolean {
  let at = text.charCodeAt(0) === 0xfeff ? 1 : 0
  for (;;) {
    while (at < text.length && /\s/.test(text[at])) at++
    const prologue = PROLOGUE_PARTS.find(([start]) => text.startsWith(start, at))
    if (!prologue) break
    const end = text.indexOf(prologue[1], at + prologue[0].length)
    if (end === -1) return false
    at = end + prologue[1].length
  }
  return text.slice(at, at + 4).toLowerCase() === '<svg' && /[\s>]/.test(text[at + 4] ?? '')
}

const PROLOGUE_PARTS: ReadonlyArray<readonly [string, string]> = [
  ['<?xml', '?>'],
  ['<!--', '-->'],
  ['<!DOCTYPE', '>'],
  ['<!doctype', '>'],
]
