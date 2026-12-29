import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { cutOut } from './cutOut.js'

const garment = (fill: string, shadow = '') =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000">${shadow}<path d="M200 0H600L800 300H640V1000H160V300H0Z" fill="${fill}"/></svg>`)).png().toBuffer()

const alphaAt = async (outline: Buffer, x: number, y: number) => {
  const { data, info } = await sharp(outline).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  expect([info.width, info.height]).toEqual([1000, 1250])
  return data[(y * info.width + x) * info.channels + 3]
}

describe('cutOut', () => {
  it('keeps the garment and lets go of everything around it', async () => {
    const cut = await cutOut(await garment('#101010'))
    expect(await alphaAt(cut!, 500, 600)).toBe(255)
    expect(await alphaAt(cut!, 60, 1000)).toBe(0)
  })

  it('leaves out a soft shadow', async () => {
    const cut = await cutOut(await garment('#eeeeee', '<rect x="0" y="900" width="800" height="100" fill="#000" opacity=".3"/>'))
    expect(await alphaAt(cut!, 60, 1200)).toBe(0)
  })

  it('has nothing to cut on an ordinary photo, with or without an alpha channel', async () => {
    const photo = sharp({ create: { width: 800, height: 1000, channels: 3, background: '#888' } })
    expect(await cutOut(await photo.clone().jpeg().toBuffer())).toBeNull()
    expect(await cutOut(await photo.clone().ensureAlpha().png().toBuffer())).toBeNull()
  })
})
