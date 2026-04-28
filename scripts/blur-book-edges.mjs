import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const input = path.join(root, 'public', 'props_cutout', 'book_character.png')
const outputDir = path.join(root, 'public', 'props_cutout')
const output = path.join(outputDir, 'book_character_blurred.png')

await mkdir(outputDir, { recursive: true })

// Read the image and apply blur to edges
const image = sharp(input).ensureAlpha()

// Extract alpha channel, blur it for feathering effect
const alpha = await image.extractChannel('alpha').blur(2).toBuffer()

// Composite the blurred alpha back to create soft edges
await image
  .composite([{ input: alpha, blend: 'dest-in' }])
  .png()
  .toFile(output)

console.log(output)
