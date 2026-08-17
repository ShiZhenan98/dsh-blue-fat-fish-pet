# dsh-blue-fat-fish-pet

[English](README.md) | 中文

**dsh-blue-fat-fish-pet** 是 [deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) 的免费桌面宠物插件：在 Windows/Linux 桌面上显示透明置顶的悬浮宠物「蓝色大肥鱼」，并随 DSH 的 agent 状态切换动画。

- **插件优先**：普通 DSH/Cordis 组合包，`dsh plugin add` 安装，不另起 daemon、浏览器或桌面应用。
- **高帧率**：内置 `assets/pets/blue-fat-fish/`，每个动作 79–121 帧，20–48ms/帧；跳跃反应以 1.2 倍尺寸播放。
- **Codex 宠物包兼容**：`assets/pets/` 下也可以放标准 Codex 宠物包。
- **零额外 LLM 成本**：事件 → 状态的解析完全确定，不额外调用模型。
- **状态指示**：空闲 / 思考 / 工作 / 等待输入 / 成功 / 失败 / 睡眠对应不同动画；`ask_user_question` 向用户提问时也会进入等待输入动画。
- **可互动**：拖动时播放左右跑动，鼠标悬停播放放大的跳跃反应，右键菜单可关闭宠物。
- **右下角默认位置**：首次启动出现在主屏工作区右下角，拖动后记住位置。
- **设置页开关**：Web 设置里提供独立的「桌面宠物」页面，可开关显示、调大小、换宠物。
- **零网络**：所有资源随插件发布；无遥测、无 CDN、无远程服务。

代码基于 [sereinmono/dsh-desktop-pet](https://github.com/sereinmono/dsh-desktop-pet)（MIT）改造；蓝色大肥鱼为原创素材。

## 文档

- [使用文档](docs/使用文档.md)
- [添加宠物](docs/adding-a-pet.zh.md) / [Adding a Pet](docs/adding-a-pet.md)
- [桌宠美术要求](docs/桌宠美术要求.md)

---

## 安装

### 从本地目录安装

```sh
npm install
npm run build
dsh plugin --profile <name> add /path/to/dsh-blue-fat-fish-pet
```

从 deepseek-harness 源码运行 dsh 时，命令加 `pnpm` 前缀：

```sh
pnpm dsh plugin --profile <name> add /path/to/dsh-blue-fat-fish-pet
```

### 运行

```sh
dsh --profile <name>
```

源码运行方式：

```sh
pnpm dsh --profile <name>
```

### 启用 / 停用

把 `cordis.patch.yml` 或 profile 配置里的 `enabled` 设为 `false`，或从 profile 中移除该 bundle。

---

## 支持平台

| 平台 | 状态 |
|----------|--------|
| Windows 11 | ✅ 首要目标（基于 koffi 的 Win32 分层窗口）|
| Linux（X11 / XWayland）| ✅（XCB ARGB 悬浮层；需要合成器）|
| macOS | ❌ 未实现（后端接口已预留）|

---

## 配置

所有字段都可选，并用 Schemastery schema 校验。

| 字段 | 默认值 | 说明 |
|-------|---------|-------------|
| `enabled` | `true` | 总开关。 |
| `alwaysOnTop` | `true` | 让宠物置顶。 |
| `petScale` | `1` | 宠物大小，0.5–4 倍，步长 0.25。 |
| `petId` | `blue-fat-fish` | 显示哪个宠物（即 `assets/pets/` 下的目录名）。 |
| `hideWhenIdle` | `false` | 宠物睡眠（无任务）时自动隐藏。 |
| `animationEnabled` | `true` | 运行动画（为 false 时显示静态帧）。 |
| `idleFrequencySec` | `20` | 随机空闲动作间隔秒数（≥8）。 |
| `clickThrough` | `false` | 让指针事件穿透（仅 Windows）。 |
| `startSleeping` | `false` | 以睡眠状态启动。 |
| `animationSpeed` | `1` | 全局速度倍率（0.25–4）。 |

示例：

```yaml
- insert:
    - id: desktop-pet
      name: dsh-blue-fat-fish-pet
      config:
        petScale: 1
        petId: blue-fat-fish
        idleFrequencySec: 20
```

---

## 开发者模式

当核心的 `ctx.commands` 服务存在时，插件注册 `/pet <state>` 命令，用于不调用任何 LLM 地模拟状态：

```text
/pet thinking
/pet working
/pet waiting_for_user
/pet success
/pet error
/pet reset
```

---

## 构建与验证

```sh
npm test
npm run typecheck
npm run typecheck:client
npm run build
```

高帧率 `blue-fat-fish` 图集通过 `scripts/build-blue-fat-fish.py` 从本地 `art-source/whale-girl` 源素材重建。`art-source/` 不提交到公开仓库，仓库里提交的是构建好的 `assets/pets/blue-fat-fish/atlas.png`。

---

## 素材版权

- 插件代码：MIT，继承自 [sereinmono/dsh-desktop-pet](https://github.com/sereinmono/dsh-desktop-pet)。
- `assets/pets/blue-fat-fish/`：原创素材（随仓库发布）。`art-source/`：原创源素材，仅在本地保留。
