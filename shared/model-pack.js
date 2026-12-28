// Small models. `npm run build` rewrites every .glb (tools/pack-models.mjs) so that it compresses much better in a download, and this
// turns it back into an ordinary .glb. Numbers are stored as the difference to the one before, low bytes and high bytes apart.
// Layout: "RG5M", length of the JSON, the glTF JSON with `pack` added, then for each accessor in `pack` its bytes, then the raw views.
const MAGIC = 0x4d354752, TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5126: Float32Array };
const pad = (n) => (n + 3) & ~3;

/** Takes and returns an ArrayBuffer. A file that is not packed comes back as it is. */
export function unpackModel(buffer) {
  const head = new DataView(buffer); if (buffer.byteLength < 8 || head.getUint32(0, true) !== MAGIC) return buffer;
  const size = head.getUint32(4, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, size))), data = new Uint8Array(buffer, 8 + size), { list, raw } = json.pack; delete json.pack;
  // Where everything goes: one view for each packed accessor, after the views that were left alone.
  const views = json.bufferViews; let total = 0;
  for (const i of raw) { views[i].byteOffset = total; total += pad(views[i].byteLength); }
  const places = list.map(({ a, n, index }) => {
    const accessor = json.accessors[a], bytes = TYPES[accessor.componentType].BYTES_PER_ELEMENT, stride = index ? bytes : pad(n * bytes), byteLength = stride * accessor.count, at = total; total += pad(byteLength);
    accessor.bufferView = views.length; delete accessor.byteOffset; views.push({ buffer: 0, byteOffset: at, byteLength, ...(index ? { target: 34963 } : { byteStride: stride, target: 34962 }) }); return { at, step: stride / bytes };
  });
  // Views nobody uses any more would point outside the buffer.
  for (const [i, v] of views.entries()) if (!raw.includes(i) && i < views.length - list.length) Object.assign(v, { byteOffset: 0, byteLength: 4 }), delete v.byteStride;
  json.buffers = [{ byteLength: total }];
  const text = new TextEncoder().encode(JSON.stringify(json)), start = 20 + pad(text.length) + 8, out = new ArrayBuffer(start + total), bytes = new Uint8Array(out), view = new DataView(out);
  [0x46546c67, 2, out.byteLength, pad(text.length), 0x4e4f534a].forEach((x, i) => view.setUint32(i * 4, x, true)); bytes.fill(32, 20, start - 8); bytes.set(text, 20); view.setUint32(start - 8, total, true); view.setUint32(start - 4, 0x004e4942, true);

  const body = new ArrayBuffer(total); let from = 0; // aligned, whatever the length of the JSON is
  list.forEach(({ a, n, index, lo, by }, k) => {
    const { count, componentType } = json.accessors[a], { at, step } = places[k], to = new TYPES[componentType](body, at, index ? count : count * step), all = count * n, high = from + all;
    for (let c = 0; c < n; c++) for (let i = 0, last = 0, seen = 0; i < count; i++) {
      const z = data[from + c * count + i] | data[high + c * count + i] << 8;
      if (index) { to[i] = seen - z; if (!z) seen++; continue; } // 0: a vertex that was not used yet
      last = (last + ((z >> 1) ^ -(z & 1))) << 16 >> 16; to[i * step + c] = by ? lo + (last & 0xffff) * by : last;
    }
    from += all * 2;
  });
  const flat = new Uint8Array(body); for (const i of raw) { const { byteOffset, byteLength } = views[i]; flat.set(data.subarray(from, from + byteLength), byteOffset); from += byteLength; }
  bytes.set(flat, start); return out;
}
