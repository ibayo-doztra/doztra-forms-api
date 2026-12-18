import { test } from '@japa/runner'
import { imageTypeOf } from '#helpers/image_type'

const svg = (text: string) => imageTypeOf(Buffer.from(text))

test.group('imageTypeOf', () => {
  test('reconnaît PNG, JPEG et WebP à leur signature', ({ assert }) => {
    assert.equal(imageTypeOf(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'png')
    assert.equal(imageTypeOf(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'jpg')
    assert.equal(imageTypeOf(Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1')), 'webp')
  })

  test('reconnaît un SVG après prologue XML, commentaires et DOCTYPE', ({ assert }) => {
    assert.equal(svg('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'svg')
    assert.equal(svg('\uFEFF  <?xml version="1.0"?>\n<!-- logo -->\n<svg>'), 'svg')
    assert.equal(
      svg('<?xml version="1.0"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN"><!-- a --><SVG\n>'),
      'svg'
    )
  })

  test('refuse ce qui n’est pas une image acceptée', ({ assert }) => {
    for (const text of [
      '',
      'GIF89a',
      '<html><svg></svg></html>',
      '<svgx>',
      '<!-- jamais fermé <svg>',
      '<?xml version="1.0"?>',
    ]) {
      assert.isNull(svg(text), text)
    }
  })

  test('reste rapide sur une suite de commentaires piégée (ReDoS)', ({ assert }) => {
    const hostile = '<!--' + '--><!--'.repeat(600) + 'x'
    const started = performance.now()

    assert.isNull(svg(hostile))
    assert.isBelow(performance.now() - started, 100)
  })
})
