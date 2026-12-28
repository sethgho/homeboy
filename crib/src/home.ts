/** Who plays, and where the handhelds are: carts/home.json of this home, and without that samples/home.json. bin/home reads the same file for the Blood code. */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

/** `who` is what an agent reads about somebody, so that it does not take a player for the operator. `addresses` are where its SSH answers, the one at home first. */
const Player = z.object({ name: z.string().regex(/^[A-Za-z]{1,8}$/), who: z.string(), body: z.string(), addresses: z.array(z.string()) });
const Home = z.object({ operator: z.string(), players: z.tuple([Player, Player]) });

const root = join(import.meta.dir, "../..");
const own = join(root, "carts/home.json");
/** A test counts on the two of the sample, whoever plays in this home. */
const file = existsSync(own) && process.env.NODE_ENV !== "test" ? own : join(root, "samples/home.json");
const home = Home.parse(JSON.parse(readFileSync(file, "utf8")));

export const OPERATOR = home.operator;
export const PLAYERS = { 1: home.players[0], 2: home.players[1] };
