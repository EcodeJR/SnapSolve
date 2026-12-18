const sharp = require("sharp");
async function imageQuality(buffer) {
  const { data, info } = await sharp(buffer)
    .resize({
      width: 256,
      height: 256,
      fit: "inside",
      withoutEnlargement: true,
    })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let sum = 0,
    squares = 0,
    count = 0;
  for (let y = 1; y < info.height - 1; y++)
    for (let x = 1; x < info.width - 1; x++) {
      const i = y * info.width + x,
        value =
          4 * data[i] -
          data[i - 1] -
          data[i + 1] -
          data[i - info.width] -
          data[i + info.width];
      sum += value;
      squares += value * value;
      count++;
    }
  const variance = count ? squares / count - (sum / count) ** 2 : 0;
  return variance < 15
    ? "Low image detail detected. Check focus, lighting and the recognized symbols before continuing."
    : null;
}
module.exports = { imageQuality };
