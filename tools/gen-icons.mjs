import sharp from 'sharp';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="#2563eb"/>
  <text x="256" y="330" font-family="Arial, Helvetica, sans-serif" font-size="200"
        font-weight="bold" fill="#ffffff" text-anchor="middle">БА</text>
</svg>`;

for (const size of [180, 192, 512]) {
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(`../icon-${size}.png`);
  console.log(`icon-${size}.png готов`);
}
