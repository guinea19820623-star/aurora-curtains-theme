# tools

The aurora is `hooks/aurora.ts`, a shader file in the `claude-code/shader` language that the desktop app plays on the GPU. Its arithmetic is kept to plain numbers lane by lane, so these scripts can run the very same file on the CPU, through `shim.mjs`, a small stand-in for `claude-code/shader`. They need Node 23.6 or later (it reads the TypeScript directly) and, for pictures, ffmpeg on the PATH.

| Script | What it does |
| --- | --- |
| `node tools/preview.mjs hooks/aurora.ts out.png 12 800 500 3` | One frame: 12 seconds in, 800×500, palette 0 green, 1 violet, 2 crimson, 3 rainbow; an optional last number presses Dance at that second. |
| `node tools/still.mjs hooks/aurora.ts hooks/still.js` | Rebuilds the still Svg of each palette (shown on phones, under Reduce Motion and on GPUs too weak for the shader) from the shader's first frame: the aurora as vertical strips of gradients under a soft blur, and the stars. Each stays under the 131,072-character limit. Run it after changing the shader. |
| `node tools/gif.mjs hooks/aurora.ts out 0 56 560 350 0.6` | Frames 0 to 55 of a tour through the palettes, one every 0.6 seconds, as PPM files in `out/`; `AURORA_TOUR` (a JSON list of `[second, palette]`) and `AURORA_DANCE` (a JSON list of seconds) set the tour. `docs/preview.gif` was made from them with ffmpeg (each frame its own palette of 128 colours). |

`claude plugin validate .` reports what the shader costs on a weak and a fast GPU.
