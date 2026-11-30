import { crc32, deflateRawSync } from 'node:zlib';

export interface ZipEntry {
  name: string;
  data: Uint8Array;
  deflate?: boolean;
}

export interface ZipOptions {
  /** Drop this many bytes from the end (breaks the end-of-central-directory record). */
  truncateTail?: number;
  /** Store a wrong CRC-32 for every entry. */
  corruptCrc?: boolean;
}

/** Minimal ZIP writer (stored or deflated entries). Used to build small, inert fixtures. */
export function writeZip(entries: readonly ZipEntry[], options: ZipOptions = {}): Buffer {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'latin1');
    const raw = Buffer.from(entry.data);
    const body = entry.deflate ? deflateRawSync(raw, { level: 9 }) : raw;
    const crc = options.corruptCrc ? 0xdeadbeef : crc32(raw);
    const method = entry.deflate ? 8 : 0;

    const local = Buffer.alloc(30);

    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(33, 12); // 1980-01-01
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);

    const header = Buffer.alloc(46);

    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(method, 10);
    header.writeUInt16LE(33, 14);
    header.writeUInt32LE(crc, 16);
    header.writeUInt32LE(body.length, 20);
    header.writeUInt32LE(raw.length, 24);
    header.writeUInt16LE(name.length, 28);
    header.writeUInt32LE(offset, 42);

    parts.push(local, name, body);
    central.push(header, name);
    offset += local.length + name.length + body.length;
  }

  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);

  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);

  const whole = Buffer.concat([...parts, directory, end]);

  return options.truncateTail ? whole.subarray(0, whole.length - options.truncateTail) : whole;
}

export interface TarEntry {
  name: string;
  data: Uint8Array;
}

/** Minimal ustar writer. Entry names are written verbatim (up to 100 bytes). */
export function writeTar(entries: readonly TarEntry[]): Buffer {
  const blocks: Buffer[] = [];

  for (const entry of entries) {
    const header = Buffer.alloc(512);

    header.write(entry.name.slice(0, 100), 0, 'latin1');
    header.write('0000644\0', 100);
    header.write('0000000\0', 108);
    header.write('0000000\0', 116);
    header.write(`${entry.data.length.toString(8).padStart(11, '0')}\0`, 124);
    header.write('00000000000\0', 136);
    header.write('        ', 148);
    header.write('0', 156);
    header.write('ustar\0', 257);
    header.write('00', 263);

    let sum = 0;

    for (const byte of header) sum += byte;

    header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
    blocks.push(
      header,
      Buffer.from(entry.data),
      Buffer.alloc((512 - (entry.data.length % 512)) % 512),
    );
  }

  blocks.push(Buffer.alloc(1024));

  return Buffer.concat(blocks);
}
