import { z } from "zod";
import { makeApp } from "./app";
import { watchBuilds } from "./builder";

const env = z.object({ PORT: z.coerce.number().int().min(0).max(65535).default(8830), HOST: z.string().default("127.0.0.1") }).parse(process.env);
const builds = await watchBuilds();
const first = builds.last();
console.log(first.ok ? `built in ${first.ms} ms` : first.text);
const server = Bun.serve({ port: env.PORT, hostname: env.HOST, idleTimeout: 60, fetch: makeApp(builds).fetch });
console.log(`http://${server.hostname}:${server.port}`);
