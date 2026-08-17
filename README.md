# dsh-blue-fat-fish-pet

[English](README.md) | [中文](README.zh.md)

**dsh-blue-fat-fish-pet** is a free desktop companion plugin for [deepseek-harness](https://github.com/deepseek-ai/deepseek-harness). It shows the original high-framerate pet 蓝色大肥鱼 as a transparent always-on-top overlay and switches animations with the DSH agent state.

- **Plugin-first**: a normal DSH/Cordis bundle installed with `dsh plugin add`.
- **High framerate**: ships `assets/pets/blue-fat-fish/` with 79–121 frames per action at 20–48 ms; the hover jump plays at 1.2× size.
- **Codex pet package compatibility**: standard Codex pet folders can be added under `assets/pets/`.
- **Zero added LLM cost**: deterministic event → state → animation mapping.
- **State indicator**: idle / thinking / working / waiting / success / failure / sleeping; `ask_user_question` also enters the waiting animation while the user is choosing an answer.
- **Interactive**: drag plays directional running, hover plays the enlarged jump, right-click closes.
- **Bottom-right default**: first launch places the pet in the primary work area's bottom-right; drags are remembered.
- **Settings page**: a dedicated "Desktop pet" section in the web settings controls show/hide, size, and pet selection.
- **Zero network**: all assets ship with the plugin.

Code is based on [sereinmono/dsh-desktop-pet](https://github.com/sereinmono/dsh-desktop-pet) (MIT). 蓝色大肥鱼 is original art.

## Documentation

- [User guide (中文使用文档)](docs/使用文档.md)
- [Adding a pet](docs/adding-a-pet.md) / [添加宠物](docs/adding-a-pet.zh.md)
- [Art requirements (美术要求)](docs/桌宠美术要求.md)

## Install

```sh
npm install
npm run build
dsh plugin --profile <name> add /path/to/dsh-blue-fat-fish-pet
```

From a deepseek-harness source checkout, prefix dsh commands with `pnpm`.

```sh
pnpm dsh plugin --profile <name> add /path/to/dsh-blue-fat-fish-pet
pnpm dsh --profile <name>
```

## Platforms

| Platform | Status |
|----------|--------|
| Windows 11 | ✅ Primary (Win32 layered window via koffi) |
| Linux (X11 / XWayland) | ✅ (XCB ARGB overlay; requires a compositor) |
| macOS | ❌ Not implemented (backend interface reserved) |

## Configuration

All fields are optional and validated by a Schemastery schema.

| Field | Default | Description |
|-------|---------|-------------|
| `enabled` | `true` | Master switch. |
| `alwaysOnTop` | `true` | Keep the pet above other windows. |
| `petScale` | `1` | Pet size, 0.5–4× in 0.25 steps. |
| `petId` | `blue-fat-fish` | Which pet to show (a directory under `assets/pets/`). |
| `hideWhenIdle` | `false` | Hide the pet once it falls asleep. |
| `animationEnabled` | `true` | Run frame animation. |
| `idleFrequencySec` | `20` | Seconds between randomized idle variations (≥8). |
| `clickThrough` | `false` | Pass pointer events through (Windows only). |
| `startSleeping` | `false` | Start in the sleeping state. |
| `animationSpeed` | `1` | Global animation speed multiplier (0.25–4). |

## Build and verify

```sh
npm test
npm run typecheck
npm run typecheck:client
npm run build
```

The high-framerate atlas is rebuilt with `scripts/build-blue-fat-fish.py` from the local `art-source/whale-girl` folder. `art-source/` is kept out of the public repository; the built `assets/pets/blue-fat-fish/atlas.png` is committed instead.

## Asset license

- Plugin code: MIT, inherited from [sereinmono/dsh-desktop-pet](https://github.com/sereinmono/dsh-desktop-pet).
- `assets/pets/blue-fat-fish/`: original art (published). `art-source/`: original source material, kept local-only.
