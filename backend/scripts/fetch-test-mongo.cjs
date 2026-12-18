// Download only the mongod.exe ZIP entry from the official distribution.
// This avoids downloading Windows debug symbols. Never used for production.
const https = require("node:https"),
  fs = require("node:fs"),
  path = require("node:path"),
  zlib = require("node:zlib");
const url =
  "https://fastdl.mongodb.org/windows/mongodb-windows-x86_64-7.0.14.zip";
function request(method, range) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      { method, headers: range ? { Range: range } : {} },
      (res) => {
        if (method === "HEAD") {
          res.resume();
          resolve(Number(res.headers["content-length"]));
          return;
        }
        if (res.statusCode !== 206) {
          res.destroy();
          reject(new Error("Server did not honor a bounded range request."));
          return;
        }
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => resolve(Buffer.concat(chunks)));
        res.on("error", reject);
      },
    );
    req.setTimeout(120000, () => req.destroy(new Error("Download timed out.")));
    req.on("error", reject);
    req.end();
  });
}
function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++)
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
(async () => {
  if (process.platform !== "win32")
    throw new Error(
      "This helper is for Windows. Other platforms use the normal test download.",
    );
  const size = await request("HEAD");
  if (!Number.isSafeInteger(size) || size < 100000)
    throw new Error("Invalid archive size.");
  const tail = await request(
    "GET",
    "bytes=" + (size - 65557) + "-" + (size - 1),
  );
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--)
    if (tail.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw new Error("ZIP directory not found.");
  const length = tail.readUInt32LE(eocd + 12),
    offset = tail.readUInt32LE(eocd + 16);
  const directory = await request(
    "GET",
    "bytes=" + offset + "-" + (offset + length - 1),
  );
  let entry;
  for (let at = 0; at + 46 <= directory.length;) {
    if (directory.readUInt32LE(at) !== 0x02014b50)
      throw new Error("Invalid ZIP entry.");
    const nameLength = directory.readUInt16LE(at + 28),
      extra = directory.readUInt16LE(at + 30),
      comment = directory.readUInt16LE(at + 32),
      name = directory.subarray(at + 46, at + 46 + nameLength).toString();
    if (/\/bin\/mongod\.exe$/.test(name))
      entry = {
        crc: directory.readUInt32LE(at + 16),
        compressed: directory.readUInt32LE(at + 20),
        uncompressed: directory.readUInt32LE(at + 24),
        method: directory.readUInt16LE(at + 10),
        offset: directory.readUInt32LE(at + 42),
      };
    at += 46 + nameLength + extra + comment;
  }
  if (!entry || entry.compressed > 150 * 1024 * 1024 || entry.method !== 8)
    throw new Error("Unsupported ZIP entry.");
  const header = await request(
    "GET",
    "bytes=" + entry.offset + "-" + (entry.offset + 29),
  );
  const begin =
    entry.offset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
  console.log(
    "Downloading " +
      Math.round(entry.compressed / 1024 / 1024) +
      " MB test executable (excluding debug symbols).",
  );
  const pieces = [];
  for (let offset = 0; offset < entry.compressed; offset += 512 * 1024) {
    const end = Math.min(entry.compressed, offset + 512 * 1024);
    let chunk;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        chunk = await request(
          "GET",
          "bytes=" + (begin + offset) + "-" + (begin + end - 1),
        );
        break;
      } catch (error) {
        if (attempt === 4) throw error;
      }
    }
    pieces.push(chunk);
    if (offset % (4 * 1024 * 1024) === 0)
      console.log(Math.round((100 * end) / entry.compressed) + "%");
  }
  const compressed = Buffer.concat(pieces);
  const binary = zlib.inflateRawSync(compressed, {
    maxOutputLength: entry.uncompressed,
  });
  if (binary.length !== entry.uncompressed || crc32(binary) !== entry.crc)
    throw new Error("ZIP integrity check failed.");
  const target = path.resolve(__dirname, "../../.test-tools/mongod.exe");
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, binary);
  console.log("Isolated test executable ready.");
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
