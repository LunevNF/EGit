'use strict';
// ICONDIR followed by ICONDIRENTRY records and independent 32-bit PNG images.
module.exports = function ico(sizes, png) {
  const directory = Buffer.alloc(6 + sizes.length * 16);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(sizes.length, 4);
  let offset = directory.length;
  for (const [index, size] of sizes.entries()) {
    const start = 6 + 16 * index;
    directory[start] = directory[start + 1] = size === 256 ? 0 : size;
    directory.writeUInt16LE(1, start + 4);
    directory.writeUInt16LE(32, start + 6);
    directory.writeUInt32LE(png(size).length, start + 8);
    directory.writeUInt32LE(offset, start + 12);
    offset += png(size).length;
  }
  return Buffer.concat([directory, ...sizes.map(png)]);
};
