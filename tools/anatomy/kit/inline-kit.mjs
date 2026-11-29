import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const KIT = dirname(fileURLToPath(import.meta.url));
const strip = (file) => readFileSync(join(KIT, file), "utf8").replace(/^export /gm, "");

export function kitScript() {
  return strip("iso-kit.mjs");
}

export function glScript() {
  return strip("gl.mjs");
}

export function turnScript() {
  return strip("turn.mjs");
}

export function fixedScript() {
  return strip("turn-fixed.mjs") + "\n" + strip("canvas-painter.mjs");
}

export function glSharedScript() {
  return strip("gl-shared.mjs");
}

// round parts (kit/lathe.mjs) for figures that rebuild them in the page; its import of the
// core is dropped because the core is inlined in the same script
export function latheScript(names = ["frameAlong", "lathe", "solidOf", "ribsOf", "circleOf", "dotsOf", "pointOf"]) {
  // its own scope (it shares some helper names with the core), exposed as G
  return `const G = (() => {\n${strip("lathe.mjs").replace(/^import .*$/gm, "")}\nreturn { ${names.join(", ")} };\n})();\n`;
}
