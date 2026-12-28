/** A cart file: the program, and then the label that bin/label makes. */
const NAME = "HBCART03";
const LABEL = 664;
/** In front of the label, when the game has a new name: the name (16) and this. */
const NAMED = "HBNAMED1";

export type Cart = { file: Uint8Array<ArrayBuffer>; title: string; code: Uint8Array<ArrayBuffer> };

export function readCart(file: Uint8Array<ArrayBuffer>): Cart {
  const text = (from: number, to: number): string => new TextDecoder().decode(file.subarray(from, to));
  if (file.length <= LABEL || text(file.length - NAME.length, file.length) !== NAME) throw new Error("this is not a cart");
  const start = file.length - LABEL;
  return { file, title: text(start, start + 16).replaceAll("\0", ""), code: file.slice(0, text(start - NAMED.length, start) === NAMED ? start - 24 : start) };
}

export const titleOf = (cart: Cart): string => cart.title;
