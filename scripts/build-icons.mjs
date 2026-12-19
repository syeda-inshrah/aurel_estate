// Derives the favicon and Apple touch icon from the supplied logo's gold "A" mark.
// The source logo (public/images/brand/aurel-logo.png) is read, never modified.
import sharp from "sharp";

const SRC = "public/images/brand/aurel-logo.png";
const MARK = { left: 340, top: 194, width: 562, height: 485 }; // measured opaque bounds of the mark
const IVORY = { r: 245, g: 241, b: 232, alpha: 1 };

async function icon(size, out, background) {
  const inner = Math.round(size * 0.78);
  const mark = await sharp(SRC).extract(MARK).resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: mark, gravity: "center" }])
    .png({ compressionLevel: 9 })
    .toFile(out);
  console.log("wrote", out);
}

await icon(192, "src/app/icon.png", IVORY);
await icon(180, "src/app/apple-icon.png", IVORY);
