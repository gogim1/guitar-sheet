/**
 * PNG text metadata: embed the score DSL into exported images so the tab can
 * be restored to an editable score later.
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function u32(value: number): Uint8Array {
  return new Uint8Array([(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]);
}

function readU32(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}

function textChunk(keyword: string, text: string): Uint8Array {
  const encoder = new TextEncoder();
  const keyBytes = encoder.encode(keyword);
  const textBytes = encoder.encode(text);
  // iTXt layout: keyword\0 compressionFlag compressionMethod languageTag\0 translatedKeyword\0 UTF-8 text
  const data = new Uint8Array(keyBytes.length + 5 + textBytes.length);
  data.set(keyBytes, 0);
  let offset = keyBytes.length;
  data[offset] = 0;
  offset += 1;
  data[offset] = 0; // not compressed
  offset += 1;
  data[offset] = 0; // compression method
  offset += 1;
  data[offset] = 0; // empty language tag
  offset += 1;
  data[offset] = 0; // empty translated keyword
  offset += 1;
  data.set(textBytes, offset);

  const type = new TextEncoder().encode('iTXt');
  const crcInput = new Uint8Array(type.length + data.length);
  crcInput.set(type, 0);
  crcInput.set(data, type.length);
  const crc = crc32(crcInput);

  const chunk = new Uint8Array(4 + 4 + data.length + 4);
  chunk.set(u32(data.length), 0);
  chunk.set(type, 4);
  chunk.set(data, 8);
  chunk.set(u32(crc), 8 + data.length);
  return chunk;
}

/** Insert an iTXt chunk right after IHDR. */
export function embedPngText(png: ArrayBuffer, keyword: string, text: string): Uint8Array {
  const src = new Uint8Array(png);
  const chunk = textChunk(keyword, text);
  const insertAt = 8 + 25; // 8-byte signature + IHDR (4 length + 4 type + 13 data + 4 CRC)
  const out = new Uint8Array(src.length + chunk.length);
  out.set(src.subarray(0, insertAt), 0);
  out.set(chunk, insertAt);
  out.set(src.subarray(insertAt), insertAt + chunk.length);
  return out;
}

/** Read all tEXt/iTXt chunks as a keyword -> text map. */
export function extractPngText(png: ArrayBuffer): Map<string, string> {
  const bytes = new Uint8Array(png);
  const result = new Map<string, string>();
  if (bytes.length < 8) return result;
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!signature.every((b, i) => bytes[i] === b)) return result;

  const decoder = new TextDecoder();
  let offset = 8;
  while (offset + 8 <= bytes.length) {
    const length = readU32(bytes, offset);
    const type = decoder.decode(bytes.subarray(offset + 4, offset + 8));
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'tEXt') {
      const zero = data.indexOf(0);
      if (zero > 0) {
        const keyword = decoder.decode(data.subarray(0, zero));
        const text = decoder.decode(data.subarray(zero + 1));
        result.set(keyword, text);
      }
    } else if (type === 'iTXt') {
      const zero = data.indexOf(0);
      if (zero > 0) {
        const keyword = decoder.decode(data.subarray(0, zero));
        let p = zero + 1;
        const compressionFlag = data[p];
        p += 2;
        while (p < data.length && data[p] !== 0) p += 1; // language tag
        p += 1;
        while (p < data.length && data[p] !== 0) p += 1; // translated keyword
        p += 1;
        if (compressionFlag === 0 && p <= data.length) {
          result.set(keyword, decoder.decode(data.subarray(p)));
        }
      }
    }
    if (type === 'IEND') break;
    offset += 12 + length;
  }
  return result;
}

export const DSL_META_KEY = 'GuitarSheetDSL';

export function dslFromPng(png: ArrayBuffer): string | null {
  const meta = extractPngText(png);
  return meta.get(DSL_META_KEY) ?? null;
}
