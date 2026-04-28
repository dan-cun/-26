import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const input = path.join(root, 'public', 'props', 'book.png')
const outputDir = path.join(root, 'public', 'props_cutout')
const output = path.join(outputDir, 'book_character.png')

await mkdir(outputDir, { recursive: true })

const image = sharp(input).ensureAlpha()
const { data, info } = await image.raw().toBuffer({ resolveWithObject: true })
const { width, height, channels } = info
const visited = new Uint8Array(width * height)
const queue = []

const index = (x, y) => y * width + x
const offset = (x, y) => (y * width + x) * channels
const isBackground = (x, y) => {
  const i = offset(x, y)
  const r = data[i]
  const g = data[i + 1]
  const b = data[i + 2]
  const a = data[i + 3]
  return a === 0 || (r > 176 && g > 160 && b > 126 && r >= g && g >= b - 18 && r - b < 96)
}

for (let x = 0; x < width; x += 1) {
  queue.push([x, 0], [x, height - 1])
}
for (let y = 0; y < height; y += 1) {
  queue.push([0, y], [width - 1, y])
}

let minX = width
let minY = height
let maxX = 0
let maxY = 0

while (queue.length) {
  const [x, y] = queue.pop()
  if (x < 0 || y < 0 || x >= width || y >= height) continue
  const id = index(x, y)
  if (visited[id]) continue
  visited[id] = 1
  if (!isBackground(x, y)) continue
  data[offset(x, y) + 3] = 0
  queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1])
}

for (let y = 0; y < height; y += 1) {
  for (let x = 0; x < width; x += 1) {
    if (data[offset(x, y) + 3] > 0) {
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }
  }
}

const pad = 24
const left = Math.max(0, minX - pad)
const top = Math.max(0, minY - pad)
const right = Math.min(width, maxX + pad)
const bottom = Math.min(height, maxY + pad)

await sharp(data, { raw: { width, height, channels } })
  .extract({ left, top, width: right - left, height: bottom - top })
  .png()
  .toFile(output)

console.log(output)
