# Bortzot R

Bortzot R is a neural network AI for LF2 Remastered. It plays every fighter of this mod: the 10 heroes, Louis EX, Firzen, Julian, the stage soldiers and Template. Sauce's AIs stay the default. You turn Bortzot R on in one file.

Bortzot R 是 LF2 Remastered 的神经网络 AI. 它可以控制本 mod 的所有角色: 10 位英雄, Louis EX, Firzen, Julian, 闯关模式的士兵和 Template. 默认仍然使用酱油的 AI. 只需修改一个文件即可开启 Bortzot R.

## Turn it on

1. Install this mod as the main README says.
2. Open `_res_ai/bortzot/config.js` in a text editor.
3. Set `enabled: true`.
4. Start a new fight.

To let Bortzot R play only some fighters, set `fighters` to a list of fighter ids, for example `[1, 4, 11]` for Deep, Henry and Davis. The ids are the file names in `_res_ai` (`1.js` is Deep).

To turn it off, set `enabled: false`.

## 开启方法

1. 按照主 README 安装本 mod.
2. 用文本编辑器打开 `_res_ai/bortzot/config.js`.
3. 设置 `enabled: true`.
4. 开始新的对战.

如果只想让 Bortzot R 控制部分角色, 把 `fighters` 设为角色 id 列表, 例如 `[1, 4, 11]` 表示 Deep, Henry 和 Davis. id 就是 `_res_ai` 里的文件名 (`1.js` 是 Deep).

关闭时设置 `enabled: false`.

## Difficulty

On CRAZY! Bortzot R plays at full strength. On Difficult, Normal and Easy it changes its keys only on every 2nd, 3rd or 5th decision, so it reacts later. Set `scale_by_difficulty: false` to play at full strength on every level.

## 难度

CRAZY! 难度下 Bortzot R 全力对战. Difficult, Normal, Easy 难度下, 它只在每 2, 3, 5 次决策时更换按键, 所以反应更慢. 设置 `scale_by_difficulty: false` 可以在所有难度下全力对战.

## How it works

Bortzot R comes from the learning AI of [OpenLF2](https://github.com/OpenLF2/OpenLF2), an open source reimplementation of LF2 v2.0a. A large network ("Bort") learned the game in millions of fights against itself, earlier versions of itself and other AIs, among them older AIs by Sauce. Bortzot R also learned from fights against the AIs of this mod, translated to Lua for OpenLF2. Bortzot R is a small student network (1.6 million weights) that learned to choose the same keys as Bort, from the parts of the fight that a mod of LF2 Remastered can read.

Every second tick, the runtime reads the fight from the game objects: this fighter, its nearest enemies and ally, flying objects and weapons, and what happened in the last 16 ticks. The network then chooses one of 72 actions (a direction and a set of buttons), and the runtime presses those keys like a player. The network uses whole numbers only (8-bit weights), so it gives the same keys on every computer. One decision takes less than 1 ms.

## 工作原理

Bortzot R 来自 [OpenLF2](https://github.com/OpenLF2/OpenLF2) 的学习 AI. OpenLF2 是 LF2 v2.0a 的开源重制. 一个大型网络 ("Bort") 通过与自己, 自己的旧版本和其他 AI (包括酱油以前的 AI) 进行数百万场对战学会了这个游戏. Bortzot R 还学习了与本 mod 的 AI (翻译成 Lua, 在 OpenLF2 中运行) 的对战. Bortzot R 是一个小型学生网络 (160 万个权重), 它学习在 mod 能读取的信息下, 选择与 Bort 相同的按键.

运行时每两帧读取一次游戏对象: 本角色, 最近的敌人和队友, 飞行物和武器, 以及最近 16 帧发生的事情. 然后网络从 72 个动作 (一个方向加一组按键) 中选择一个, 运行时像玩家一样按下这些按键. 网络只使用整数 (8 位权重), 所以在每台电脑上给出相同的按键. 一次决策不到 1 毫秒.

## Files

| File | What it holds |
|---|---|
| `config.js` | The switch |
| `hook.js` | The code that each `_res_ai/ID.js` includes: it calls Bortzot R, or lets Sauce's AI play |
| `bortzot.js` | The runtime: it reads the game, runs the network and presses the keys |
| `network.js` | The weights of the network (base64) |

Each `_res_ai/ID.js` includes `bortzot/hook.js`, and its `id()` starts with `if (bortzot()) return;`. The stage soldiers have only `ego()`, so they get an `id()` that returns -1 when Bortzot R is off: the game's AI then plays with Sauce's `ego()`, as before. `load_ai.js` gets four names in `nameMap`: `attack_rest` (the rest after a hit), `shake` (the hit lag), and `left_before` and `right_before` (left and right of two ticks back). After a game update, these names must change with the others.

The game does not start special moves from the keys of a computer fighter. So the runtime follows its own presses (Defend, a direction or Jump, then Attack or Jump, as in LF2) and sets the flag of the move (`DrA = 3` and the others), as the helpers of `load_ai.js` do. A custom `id()` skips the game's own AI call, which moves the keys of the last two ticks. So the runtime moves them itself, and the game's rule against left, right, left on three ticks works as for the other computers.

## 文件

| 文件 | 内容 |
|---|---|
| `config.js` | 开关 |
| `hook.js` | 每个 `_res_ai/ID.js` 包含的代码: 调用 Bortzot R, 或者让酱油的 AI 控制 |
| `bortzot.js` | 运行时: 读取游戏, 运行网络, 按下按键 |
| `network.js` | 网络的权重 (base64) |

每个 `_res_ai/ID.js` 包含 `bortzot/hook.js`, 并且 `id()` 以 `if (bortzot()) return;` 开头. 士兵只有 `ego()`, 所以它们得到一个新的 `id()`: Bortzot R 关闭时返回 -1, 游戏的 AI 和酱油的 `ego()` 照常控制. `load_ai.js` 的 `nameMap` 增加四个名字: `attack_rest` (命中后的攻击间隔), `shake` (命中停顿), 以及 `left_before` 和 `right_before` (两帧前的左和右). 游戏更新后, 这些名字需要和其他名字一起更新.

游戏不会根据电脑角色的按键触发必杀技. 所以运行时跟踪自己的按键 (防御, 方向或跳, 然后攻击或跳, 与 LF2 相同), 并设置招式的标志 (`DrA = 3` 等), 与 `load_ai.js` 的辅助函数相同. 自定义的 `id()` 会跳过游戏自己的 AI 调用, 而这个调用负责移动最近两帧的按键. 所以运行时自己移动它们, 游戏 "三帧内左, 右, 左" 的规则对它和对其他电脑一样有效.

## Limits

- If Bortzot R fails (for example after a game update that changes the names in `nameMap`), Sauce's AI plays, and the developer tools show one error.
- In online rooms, every player must have the same files and the same `config.js`, as with Sauce's AIs.
- Bortzot R learned on the data of LF2 v2.0a. LF2 Remastered changed some attack and body boxes (most of them for Louis, Louis EX and Julian), so these fighters can play a little worse.
- In Stage mode, Bortzot R also plays the enemies when it is on, so Stage mode is harder than with Sauce's weakened enemies.
- In Stage mode, the network does not see the walls of a stage phase. So outside the players' area (left of 0 or right of the phase bound), the fighter's normal AI plays until the fighter is 40 pixels inside.
- Stage soldiers with little hp (for example Bandits with 50 hp) play carefully: they keep away and attack less often than Sauce's soldiers.

## 限制

- 如果 Bortzot R 出错 (例如游戏更新改变了 `nameMap` 的名字), 酱油的 AI 会接管, 开发者工具里会显示一条错误.
- 在线房间中, 和酱油的 AI 一样, 每位玩家都需要相同的文件和相同的 `config.js`.
- Bortzot R 是用 LF2 v2.0a 的数据训练的. LF2 Remastered 修改了一些攻击框和身体框 (大多是 Louis, Louis EX 和 Julian), 所以这些角色可能稍弱.
- 闯关模式中, 开启后 Bortzot R 也控制敌人, 所以比酱油削弱过的敌人更难.
- 闯关模式中, 网络看不到每个阶段的边界. 所以角色在玩家区域之外时 (0 的左边或阶段边界的右边), 由该角色原来的 AI 控制, 直到它回到区域内 40 像素.
- 血量少的士兵 (例如 50 血的 Bandit) 打法谨慎: 它们保持距离, 攻击比酱油的士兵少.

## Results

In the real game (LF2 Remastered 2.20), Bortzot R played duels against Sauce's AIs in the Demo: the game chose the fighters, the two first fighters of different teams stayed, and Bortzot R and Sauce's AI took turns on the two sides. A win counts 1, a time-out (5,400 ticks) counts 0.5.

| Difficulty | Duels | Bortzot R won | Sauce's AI won | Time-outs | Score of Bortzot R |
|---|---|---|---|---|---|
| CRAZY! | 40 | 32 | 7 | 1 | 81.2% ± 6.1% |
| Difficult | 30 | 15 | 10 | 5 | 58.3% ± 8.3% |

On Difficult, Bortzot R changes its keys only on every second decision (`scale_by_difficulty`), so it is weaker on purpose.

In OpenLF2 (the v2.0a rules), with Sauce's AIs translated to Lua, 100 fights a pair on Crazy, both sides with the same fighter:

| Fighter | vs classic AI | vs Sauce's AI | vs Bortzot 0.3 |
|---|---|---|---|
| Deep | 100.0% | 93.0% | 47.0% |
| John | 100.0% | 98.0% | 46.0% |
| Henry | 100.0% | 82.0% | 47.0% |
| Rudolf | 100.0% | 100.0% | 44.0% |
| Louis | 100.0% | 94.0% | 70.0% |
| Firen | 100.0% | 100.0% | 49.0% |
| Freeze | 100.0% | 100.0% | 40.5% |
| Dennis | 100.0% | 88.0% | 70.5% |
| Woody | 100.0% | 96.0% | 48.0% |
| Davis | 100.0% | 82.0% | 49.5% |
| Bandit | 100.0% | 100.0% | - |
| Hunter | 100.0% | 100.0% | - |
| Mark | 100.0% | 97.0% | - |
| Jack | 100.0% | 99.0% | - |
| Sorcerer | 100.0% | 99.0% | - |
| Monk | 100.0% | 100.0% | - |
| Jan | 100.0% | 100.0% | - |
| Knight | 100.0% | 100.0% | - |
| Bat | 100.0% | 97.0% | - |
| Justin | 100.0% | 100.0% | - |
| Louis EX | 100.0% | 94.0% | 38.5% |
| Firzen | 100.0% | 87.0% | 55.5% |
| Julian | 97.0% | 83.0% | 60.0% |
| Mean | 99.9% | 95.2% | 51.2% |

## 结果

在真实游戏 (LF2 Remastered 2.20) 的演示模式 (Demo) 中, Bortzot R 和酱油的 AI 进行单挑: 角色由游戏选择, 保留不同队伍的前两个角色, Bortzot R 和酱油的 AI 轮流使用两边. 胜利计 1 分, 超时 (5,400 帧) 计 0.5 分.

| 难度 | 场数 | Bortzot R 胜 | 酱油的 AI 胜 | 超时 | Bortzot R 得分 |
|---|---|---|---|---|---|
| CRAZY! | 40 | 32 | 7 | 1 | 81.2% ± 6.1% |
| Difficult | 30 | 15 | 10 | 5 | 58.3% ± 8.3% |

Difficult 难度下, Bortzot R 只在每两次决策中更换一次按键 (`scale_by_difficulty`), 所以有意变弱.

在 OpenLF2 (v2.0a 规则) 中, 酱油的 AI 翻译成 Lua, 每组 100 场, Crazy 难度, 双方使用同一个角色:

| 角色 | 对原版 AI | 对酱油的 AI | 对 Bortzot 0.3 |
|---|---|---|---|
| Deep | 100.0% | 93.0% | 47.0% |
| John | 100.0% | 98.0% | 46.0% |
| Henry | 100.0% | 82.0% | 47.0% |
| Rudolf | 100.0% | 100.0% | 44.0% |
| Louis | 100.0% | 94.0% | 70.0% |
| Firen | 100.0% | 100.0% | 49.0% |
| Freeze | 100.0% | 100.0% | 40.5% |
| Dennis | 100.0% | 88.0% | 70.5% |
| Woody | 100.0% | 96.0% | 48.0% |
| Davis | 100.0% | 82.0% | 49.5% |
| Bandit | 100.0% | 100.0% | - |
| Hunter | 100.0% | 100.0% | - |
| Mark | 100.0% | 97.0% | - |
| Jack | 100.0% | 99.0% | - |
| Sorcerer | 100.0% | 99.0% | - |
| Monk | 100.0% | 100.0% | - |
| Jan | 100.0% | 100.0% | - |
| Knight | 100.0% | 100.0% | - |
| Bat | 100.0% | 97.0% | - |
| Justin | 100.0% | 100.0% | - |
| Louis EX | 100.0% | 94.0% | 38.5% |
| Firzen | 100.0% | 87.0% | 55.5% |
| Julian | 97.0% | 83.0% | 60.0% |
| 平均 | 99.9% | 95.2% | 51.2% |

## License

MIT, like this mod. The runtime and the network: Copyright (c) 2026 Mete Fatih Cırıt and the OpenLF2 contributors.

## 许可

MIT, 与本 mod 相同. 运行时和网络: Copyright (c) 2026 Mete Fatih Cırıt and the OpenLF2 contributors.
