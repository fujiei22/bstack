---
name: session-team
description: |
  多 session 分工（繁中，Claude Code 限定）：Windows Terminal 分頁起 worker session、派工訊息、固定格式回報、主 session 代問 user、授權分級、資源排隊、收尾清理。
  載入：brainstorm 0d 判出可拆 ≥2 個獨立 PR 且 user 選 session-team 時；亦可顯式呼叫。
---

# session-team

把一件事拆成幾份**各自獨立成 PR** 的工作，交給幾個完整的 Claude Code session 平行做。你是**主 session**：拆工、起 worker、轉問 user、排資源、收 PR。worker 是另一個完整 session，開在同一個 Windows Terminal 視窗的分頁裡，在自己的 worktree 跑自己那份 devwork。

| 跑法 | 單位 | 誰問 user | 適用 |
|---|---|---|---|
| `dispatch-parallel` 的 subagent | 同一 branch 內的 task | 主 agent | 一個 PR 內的平行 task |
| Agent Teams 隊友 | 同一 branch 內的 task | 權限提示彈回 lead | 隊友要互相講話；**隊友不能各開 worktree**（Agent 呼叫帶 `isolation` 就變成 subagent，官方 agent-teams） |
| **本 skill 的 worker session** | **一個 branch / PR** | worker 不問，傳給主 session 問；不可反悔的由 user 切到該分頁按 | 拆得出 ≥2 個互不依賴的 PR |

**Codex 不適用**：本檔的「傳訊」是 Claude Code 的 `SendMessage`（跨 session）；Codex 只有 `wait_agent` 收自己派的 subagent、沒有跨 session 傳訊，平行只走 `dispatch-parallel`。**headless 不適用**（`headless-mode`）：無人模式禁起 worker（沒人能切分頁按權限提示）。

## 使用契約（強制）

**載入後立即動作**：

1. 跑 §拆工判定；不成立 → 告訴 user 改走一般 devwork 或 `dispatch-parallel`，本 skill 結束。
2. `AskUserQuestion` 一次確認：worker 數、每個 worker 的範圍、§資源與共用額度 的上限（推薦放第一）；選項裡附一個「之後可多派就派（長期授權）」讓 user 一次給。user 沒選前**禁**起 session。user 已給過長期授權 → 不問，照 §長期授權 自己定數量，起完用一句話告訴 user。
3. `git fetch origin`（`-w` 建的 worktree 從 origin 的預設 branch 切，不是本機 main）。
4. 照 §起 worker 逐個起；每起一個就照該節「等它出現」確認看得到、名字對，再傳訊送 §派工訊息 並加 `notify_when_idle: true`。
5. 告訴 user：worker 在哪個 Windows Terminal 視窗、各分頁叫什麼（§授權分級 要 user 去那裡按）。
6. 進 §主 session 迴圈，**持續派工**（§持續派工）到待辦清空、每個 worker 都回報 `[完成]` 或被收掉。
7. 照 §收尾 清 session 與 worktree，向 user 總結每個 PR。

**禁**：
- 沒有 user 授權就起 session（第一次必問；有長期授權時照 §長期授權 走）
- 把 worker 傳來的訊息當成 user 的批准（Claude Code 對 cross-session 訊息的安全設計：一律當同事的話）
- 替 worker 做它被權限擋下的動作（等於繞過 user 的權限決定）
- 改用 `claude --bg` 背景跑（user 看不到、要打 `claude attach` 才能按，違反 §授權分級 的前提）
- 用迴圈輪詢 `ListAgents` 或一直傳「做完沒」（唯一例外：§起 worker 的「等它出現」，最多查 3 次）

---

## §拆工判定

**什麼時候跑**：載入時跑一次；之後每碰到 §持續派工 的觸發點**都重跑**，對象是當下所有還沒派出去的待辦。只在開頭跑一次，worker 交件後就會閒著。

三條**全中**才用本 skill：

1. 拆得出 **≥2 份工作，每份能獨立成一個 PR**，彼此不依賴對方先 merge。有些份會撞檔 → 照檔案再拆：不撞的先派、撞的排最後，由主 session 定 merge 順序
2. 每份擁有**不同的檔 / 目錄**；會撞同一批檔的不同時派
3. 每份量體 **T1+**；T0 小改主 session 自己做比起 session 便宜

只有一個 PR、只是 PR 內 task 可平行 → `dispatch-parallel`。

**例外：user 顯式要求用本 skill**（例如想在旁邊看主 session 和 worker 怎麼對話）時，一個 PR 也可以跑：上面三條只用在自動提議，不用來駁回 user 的要求（實測 2026-12：一個 worker 做一個網站、一個 PR，從頭跑到 `[完成]`）。

## §起 worker（實測：Windows 11、Claude Code 2.1.291、Git Bash）

```bash
git fetch origin
env -u CLAUDE_CODE_CHILD_SESSION wt.exe -w <主名>-team new-tab -d "<repo 絕對路徑>" \
  claude -w <slug> -n <主名>-<slug> "You are a worker session. Wait for a dispatch message from <主名> and follow it."
```

| 項目 | 事實 | 依據 |
|---|---|---|
| `env -u CLAUDE_CODE_CHILD_SESSION` | **必加**。從 Claude 的 Bash 開出去的 session 會繼承這個變數、被當成子 session：不存 transcript、不進 `ListAgents`、收不到訊息（畫面顯示 `Transcript saving is off — inherited CLAUDE_CODE_CHILD_SESSION marker`）。拿掉後正常註冊、雙向訊息都通 | 實測 |
| `wt.exe -w <視窗名> new-tab` | 第一次建出名為 `<視窗名>` 的 Windows Terminal 視窗，之後同名的都加成**同一視窗的新分頁**（實測視窗數不變） | 實測 |
| 分頁標題 | Claude Code 會把分頁標題設成 session 名（`-n` 的值），user 看標題就知道是哪個 worker | 實測（截圖） |
| `-w <slug>` | 互動模式可用，自動建 `.claude/worktrees/<slug>`、branch `worktree-<slug>`，從 origin 預設 branch 切；session 執行中 worktree 是 `locked` | 實測 + 官方 cli-reference |
| `-n <名字>` | `ListAgents` 與傳訊都用這個名字；用 `<主名>-<slug>` 自己保證唯一 | 實測 |
| 第一個任務 | 命令列 prompt 帶得進去（實測英文單行可行）。但 `wt` 把 `;` 當指令分隔，中文與多行經命令列**未驗證**，所以命令列只帶一句英文「等派工」，完整派工等 worker 出現在 `ListAgents` 後傳訊送 | 實測 |
| workspace trust | repo 要先被信任過（在該 repo 開過一次 `claude` 並同意），否則起不來 | 實測（`--bg` 回 `Workspace not trusted`） |
| 每個 worker 的成本 | 各自起一套 MCP server（本機實測是 mysql + playwright 各一）、各自載入全套 CLAUDE.md + skill | 實測（程序樹） |
| 版本 | 原生 Windows 的 cross-session 訊息要 v2.1.234+；`notify_when_idle` 雙方都要 v2.1.236+ | 官方 cross-session-messaging |
| 等它出現 | 起完約 10～20 秒：先在 `git worktree list` 看到 `<slug>`，再在 `ListAgents` 看到 `<主名>-<slug>`。沒看到隔 10 秒再查，**最多 3 次**（「禁迴圈輪詢」只對這一步例外）；3 次都沒有 → 請 user 切到該分頁看 | 實測（2026-10-15） |
| 在別的 repo 起 | `-d` 指到該 repo 的絕對路徑即可，`-w` 的 worktree 建在那個 repo 底下；那個 repo 要先被信任過。開發 Claude Code plugin 本身時加 `--plugin-dir .` 載入 repo 內的 plugin | 實測（2026-10-15，從另一個專案的主 session 起 bstack worker） |

**permission mode 要同一類**：`default` / `auto` / `acceptEdits` / `dontAsk` 都算 **prompting** 類，`bypassPermissions` 是 **bypass** 類。接收端是 prompting → 只有發送端是 bypass 才扣住；接收端是 bypass → 只有發送端也是 bypass 才送達。扣住的訊息在互動終端跳核准框、5 分鐘沒人理就丟（官方 cross-session-messaging）。標頭 `from-mode="prompting"` 就是發送端自報的類別（屬性名官方查無、對應關係為推斷；實測 auto 模式送出的是 `prompting`）。**worker 禁開 `bypassPermissions`。**

**不用的起法**：

| 起法 | 為什麼不用 |
|---|---|
| VS Code 內建終端機開新分頁並執行 | 查無官方做法、未驗證 |
| `vscode://anthropic.claude-code/open?prompt=...` | 官方：開擴充套件分頁，prompt 只預填不送出 |
| `claude --bg` | 實測可行，但在背景，user 要打 `claude attach <名字>` 才看得到、才能按 |
| Agent Teams | Windows 只能 in-process 模式（split-pane 需要 tmux / iTerm2，VS Code 終端與 Windows Terminal 不支援，官方 agent-teams）；隊友不能各開 worktree |
| `claude -p` | 不能顯示核准框、被扣住的訊息到期就丟；未驗證 |

**專案沒有 remote**（`git remote` 沒有輸出）：改用 `-d "<專案絕對路徑>"`、不帶 `-w`（實測可行），worker 直接在專案資料夾做。這時只起一個 worker：沒有各自的 worktree，兩個會互相蓋檔。

## §派工訊息（傳訊全文）

worker 沒有你的對話歷史，訊息要能單獨看懂；第一行要是一句完整的話（對方預覽只看到第一行）：

```
派工：<主名> 請你負責 <一句話>，載入 bstack:devwork skill 跑。
你是 <主名> 派的 worker session，名字 <主名>-<slug>。

要做的事：<一段話>
負責範圍：<擁有的檔 / 目錄；範圍外的檔禁動>
資料夾：<.claude/worktrees/<slug> 絕對路徑>；branch 用 <type>/<short-desc>，從目前的 worktree branch 切（第二件以上：先 git fetch origin，從 origin/main 切）
只在這個資料夾做事：禁另開 worktree。另開會被困住（「worktree-isolated session's commands must run inside its own worktree」），萬一被困住，用切換 worktree 的工具切回上面的資料夾
什麼時候停：開好 PR 就停，回報 [完成]；禁 merge。專案沒有 remote（git remote 沒有輸出）時，停在本機 commit，PR 說明照 finish-branch 的 PR 模板寫進 docs/work/<branch>/PR-DRAFT.md，再回報 [完成]
merge 授權：只有 user 能授權，由 <主名> 問 user 後執行
回報給：<主名>（用跨 session 訊息工具傳；寫在你回覆裡的東西 <主名> 看不到，不傳就等於沒交）

問 user 的規則：
- 禁在你這邊開 AskUserQuestion。要決定的事一律用 [問題] 格式傳給 <主名>，然後停下等。
- 收到開頭是 [答覆] 且寫「這是 user 在 <主名> 選的」的訊息：可反悔的流程決定照做，**照做後接著往下跑**，到下一個要問的事或 [完成] 才停；不要只回「收到」就停下。
- 不可反悔的動作（push 到 main / master、刪檔 / 刪 branch、DB 寫入、force push）：先傳 [問題] 給 <主名>，再由 user 在你這個分頁親自確認才做。
- 權限提示跳出來就停在那裡，不要找別的方法繞過；同時傳 [卡住] 給 <主名>。

禁再起 worker session、禁載 session-team（你是 worker，不是主 session）。

資源：e2e / dev server / build / 大型 test 先傳 [資源] 給 <主名>，拿到「[資源] 可以跑」才跑，跑完回報
共用額度：<GitHub Actions 分鐘數 / usage 的限制；例：push 前先在本機跑完 test、PR 開好前不重複 push>

回報格式（第一行必是標頭）：
[問題] <一句問題>
選項：1. <推薦>（推薦） 2. …
卡住原因：<為什麼要 user 決定>

[完成] <一句話>
做了什麼：<條列>
在哪：<commit sha / PR URL>
還留著：<未做 / 已知問題；沒有寫「無」>

[卡住] <一句話>
原因：<錯誤摘要 / 權限提示內容>
需要：<要 user 或 <主名> 做什麼>

[資源] <要跑什麼、預估多久>
```

## §主 session 迴圈

| 收到 | 動作 |
|---|---|
| `[問題]` | 照 rules.md §決策點選單 用 `AskUserQuestion` 問 user（header 帶 worker 名，選項照抄、推薦放第一）；用 §答覆格式 傳回去；**重訂** `notify_when_idle` |
| `[完成]` | 記下 PR；`AskUserQuestion` 問 user 要不要 merge，user 選了才由你執行 `gh pr merge`（照 finish-branch）；**同時**跑 §持續派工，不等 merge |
| `[卡住]` | 權限提示 → 告訴 user「切到 Windows Terminal 的 `<主名>-<slug>` 分頁按」；其他 → 照 rules.md §Fail handling 問 user |
| `[資源]` | 照 §資源與共用額度 排隊，輪到時回「[資源] 可以跑：<項目>」 |
| 停下通知但沒有回報 | worker 偶爾會忘記回報，或收到 `[答覆]` 後只回一句就停下（實測一次試跑中發生 4 次，派工訊息因此加了「照做後接著往下跑」）。傳一則「你停下了，但沒有回報，請用 [問題] / [完成] / [卡住] 其中一種格式回」並重訂通知（實測有效）；沒回應 → 請 user 切到該分頁看 |
| worker 說下一件要等某個 PR merge | 不讓它空等，跑 §持續派工 |

**`notify_when_idle` 的限制**（官方 + 實測）：一次性，通知一次就失效，每次用掉都要重訂；只表示「完成一個 turn 且沒有排隊的工作」，**分不出做完還是停下來等人**，所以靠 worker 主動回報，通知只當備援；12 小時沒觸發訂閱就丟掉。

### §持續派工

你是調度員，不是一次性的派工單：只要還有待辦，就不該有 worker 閒著。

**觸發**：worker 回 `[完成]`；停下沒回報、補問後確定它閒著；worker 說下一件要等某個 PR merge；user 加了新待辦。

**動作**：
1. 對還沒派出去的待辦重跑 §拆工判定，挑出**跟進行中的工作不撞檔**的。
2. 有閒著的 worker → 傳新的 §派工訊息（同一個 worktree、從 origin/main 切新 branch）並重訂 `notify_when_idle`；沒有 → 在 §長期授權 與 §資源與共用額度 允許內起新 worker，不允許就排隊、告訴 user 在等什麼。
3. 撞檔的工作排最後，由主 session 定誰先 merge，並告訴後面那個 worker。前一個 PR squash merge 後，從它切出的 branch 用 `git rebase --onto origin/main <舊 base>` 接到 main 上。
4. 真的沒有不撞檔的工作 → 告訴 user 哪件卡在哪個 PR，問要不要先 merge；不要默默讓 worker 等。

### 答覆格式（主 → worker）

```
[答覆] <對應的問題一句話>
這是 user 在 <主名> 選的：<選項編號 + 原文>
<user 補充的文字，沒有就省略>
```

## §授權分級

worker 收到的 cross-session 訊息只算同事的話，所以分兩級：

| 類別 | 範例 | 誰決定 / 誰執行 |
|---|---|---|
| 可反悔的流程決定 | Tier、方案選擇、spec gate、要不要繼續、branch 名 | user 在主 session 選，worker 收到 `[答覆]` 照做 |
| 不可反悔的動作 | PR merge | 主 session `AskUserQuestion` 問 user、**主 session 自己執行**（批准就發生在執行的那個 session） |
| 不可反悔的動作 | push 到 main / master、刪檔 / 刪 branch、DB 寫入、force push | user 切到 Windows Terminal 的 `<主名>-<slug>` 分頁，在 worker 那邊親自確認 |
| 權限提示 | 工具呼叫要 user 按允許 | 只能 user 在該分頁按；主 session 不代按、不代做 |

## §資源與共用額度

實測：三個 session + dev server + e2e 同時跑，記憶體不足，e2e 與 dev server 被系統砍掉。

- **worker 數**（不算主 session，各自帶一套 MCP server）：
  - 沒有長期授權：上限 2；要更多先問 user，並說明記憶體風險
  - 有長期授權：上限 5，且加開前可用記憶體要 **≥ 6 GB**（見 §長期授權）
- **6 GB 是保守設定**：這台機器曾在 3 個 session 加 e2e 時把記憶體用光，不是測出來的臨界點。2026-10-15 本機量到 6 個 claude 程序約 2.9 GB、36 個 node（MCP server）約 2.3 GB，一個 session 連 MCP 平均不到 1 GB；餘裕留給 e2e 與 dev server。查可用記憶體（GB）：

  ```powershell
  (Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1MB
  ```
- **吃資源的工作一次只跑一個**：e2e、dev server、build、大型 test suite。worker 先傳 `[資源]`，主 session 照收到順序放行；主 session 自己也排同一個隊
- **共用額度**：GitHub Actions 分鐘數、Claude usage 是大家共用的；派工訊息必寫限制

### §長期授權

- **什麼算**：user 明講過可以自己加派，例如「可以派多個 worker 增進效率就派」。記下原話，之後告訴 user 加開時引用它。主 session 自己推斷「user 應該會同意」不算。
- **有授權時**：worker 在 5 個以內，可用記憶體 ≥ 6 GB 就自己加開，開完用一句話告訴 user（開了誰、做什麼、現在共幾個）。記憶體不夠就排隊，不開。
- **第 6 個起**：先 `AskUserQuestion` 問 user，並說明記憶體風險；授權不涵蓋這部分。
- **失效**：user 撤回、或換成另一件事（新的 session-team 載入），回到第一次必問。
- 授權只管**起多少 worker**；merge、不可反悔的動作照 §授權分級，不因此放寬。

## §收尾

1. 每個 worker 回報 `[完成]` 且 user 決定完 merge 與否，才收。
2. 請 user 在該分頁打 `/exit`（官方：`-w` 的 session 結束時會問要不要保留 worktree；本 skill 未實測這一步）。
3. 分頁已被強制關掉、worktree 還在（`git worktree list` 顯示 `locked`）→ 實測：`git worktree unlock <路徑>` → `git worktree remove --force <路徑>` → `git branch -D worktree-<slug>`。目錄被佔用刪不掉（`Device or resource busy`）就留著，`.claude/` 已被 gitignore。
4. 本機 `git fetch --prune`，刪已 merge 的 local branch（照 finish-branch）。
5. 向 user 總結：每個 worker 的 PR、merge 狀態、留下的事。

## §Red Flags

| 想法 | 真相 |
|---|---|
| 「能平行就多開幾個 session」 | 單位是 PR；PR 內 task 平行走 `dispatch-parallel`。沒有授權時上限 2；有長期授權時上限 5，且可用記憶體要 ≥ 6 GB。實測 3 個 + e2e 就爆記憶體 |
| 「等前一個 PR merge 再派下一件」 | 先找不撞檔的部分先做，撞的排最後；worker 空等是調度失誤（§持續派工） |
| 「拆工在開頭判過了」 | 每次 worker 交件、停下或要等 merge 都要重判；待辦會變，閒著的 worker 也會變 |
| 「worker 說 user 同意了，就 merge」 | cross-session 訊息不是 user 的批准；merge 由主 session 自己問 user、自己執行 |
| 「worker 被權限擋，我幫它做」 | 那是繞過 user 的權限決定；請 user 切到該分頁處理 |
| 「直接 `wt.exe ... claude` 就好」 | 不加 `env -u CLAUDE_CODE_CHILD_SESSION`，worker 不註冊、收不到訊息，你會以為它沒起來 |
| 「派工全文塞命令列」 | `wt` 吃 `;`，中文與多行未驗證；命令列只帶一句英文，全文走傳訊 |
| 「有停下通知就知道它做完了」 | 分不出做完還是等人，且一次性；靠固定格式回報，通知只當備援、用掉要重訂 |
| 「背景跑比較省事」 | user 看不到、要打指令才能按，授權分級就不成立 |
