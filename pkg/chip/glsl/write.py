"""Writes the texts for the chip into shaders.blood, because a program must bring all that it needs."""
import json, pathlib
here = pathlib.Path(__file__).resolve().parent
out = "/// From glsl/, by glsl/write.py. Do not change it here.\nnamespace chip\n\n"
for p in sorted(here.glob("*.glsl")): out += f'const {p.name.replace(".glsl", "").replace(".", "_").upper()}: str = {json.dumps(p.read_text()).replace("$", chr(92) + "$")}\n'
new = here.parent / "shaders.blood"
if not new.exists() or new.read_text() != out: new.write_text(out)
