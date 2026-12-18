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
  if (SVG_START.test(head.toString('utf8'))) return 'svg'
  return null
}

/**
 * Document SVG : BOM, déclaration XML, commentaires et DOCTYPE facultatifs, puis `<svg`.
 */
const SVG_START =
  /^\uFEFF?\s*(?:<\?xml[^>]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*(?:<!DOCTYPE[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i
