// Fewer faces for a thing, with the same look. lighter.mjs MESHOPTIMIZER ERROR: from stdin the numbers of points and faces, then places, directions, places in the drawing and faces. To stdout the faces that stay.
import { readFileSync, writeSync } from "node:fs";
const { MeshoptSimplifier: s } = await import(process.argv[2] + "/index.js");
await s.ready;
const all = readFileSync(0), b = all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
const [points, faces] = new Uint32Array(b, 0, 2);
const at = new Float32Array(b, 8, points * 3), more = new Float32Array(b, 8 + points * 12, points * 5), tri = new Uint32Array(b, 8 + points * 32, faces * 3);
const [out] = s.simplifyWithAttributes(tri, at, 3, more, 5, [0.35, 0.35, 0.35, 0.6, 0.6], null, 0, Number(process.argv[3]), ["Prune"]);
const bytes = Buffer.from(out.buffer, out.byteOffset, out.byteLength);
for (let i = 0; i < bytes.length; ) i += writeSync(1, bytes, i);
