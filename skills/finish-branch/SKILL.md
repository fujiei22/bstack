---
name: finish-branch
description: |
  收尾 branch + git workflow 細則（繁中）：rebase、push、開 PR、squash merge（user 授權才 merge）。
  載入：dev-workflow Phase 7；亦可顯式呼叫。
---

# finish-branch

Phase 7：把 feature branch 收尾、開 PR。git workflow 細則（commit / branch 命名 / PR 模板 / rebase / squash merge）合於一處。

**不是 merge** — merge 由 user 觸發（GitHub 側按 squash、或對 AI 明說「merge」/「自己 merge」）。Past PR 授權**不延續**到下個 PR；session 級明授權才能 auto-merge（見 §Squash merge）；headless 時無此例外。

## 使用契約（強制）

**載入後立即動作**：

1. **讀 hand-off state** 取 `commits`、`tier`、`spec_path`、`plan_path`、`review_summary_path`。
2. **clean check**：working tree clean、無未追蹤檔、最後 commit 過 verify（見 §Clean check）。
3. **rebase main**：`git fetch origin && git rebase origin/main`，衝突 → 走 §Conflict 流程。
3.5 **§教訓收集**（開 PR 前做，headless 的候選要進 PR body）：有訊號才問，沒訊號一行帶過；T0 跳過。
4. **push**：`git push -u origin <branch>`；rebase 過要 `--force-with-lease`，**禁裸 `--force`**（見 §Push）。
5. **開 PR**：用 `gh pr create`，套 §PR title 規範 + §PR body 模板。
6. **印 PR URL**。**T3 → 交棒 pr-explain**；T0-T2 → 到此為止、等 user merge（PR body 已含動機 / 改動 / 測試，pr-explain 對這個量體是純成本）。**禁順手 `gh pr merge`**（除非 session 級明授權；見 §Squash merge）。
7. **merge 之後**（同 session 內 user 觸發 merge 時）把 `docs/work/<branch-name>/` 搬進 `docs/archive/<年>/`（見 §Merge 後：docs 歸檔）。

**禁**：
- 直接 push 到 `main / master / production / prod / release`（Branch safety hook 會擋；見 §Branch safety 雙保險）
- skip pre-commit hook（`--no-verify`）
- 在 PR body 內貼 PII / secret / API key

## §Branch 命名

見 rules.md §Branch 命名。範例：`feat/user-auth-jwt`

## §Commit 訊息規範（繁中）

格式與 type 見 rules.md §Commit 訊息。範例：

```
feat: 加入 JWT 驗證 middleware

- 取代原 session cookie 驗證
- 支援 refresh token rotation
- 過期 token 回 401 而非 redirect

Refs: #45
```

## §Clean check

```bash
git status               # 應 working tree clean
git log <base>..HEAD    # commit 清單
```

不 clean → 處置：
- 未 commit 改動 → 評：是不是該補進 review？該 commit？該 stash？
- 未追蹤檔 → 評：要不要進 PR？該加 .gitignore？

不能盲目 `git add .` — 會挾帶意外檔（依 rules.md「§File-type 硬規則」可能漏 secret）。

## §Rebase main（PR 落後時）

無衝突 → 跑 §Push；有衝突 → 走 §Conflict 流程。PR 內落後 main 用 rebase，進 main 用 squash merge（見 §Squash merge）。

## §Conflict 流程

`git rebase` 中 conflict：

1. **不自作主張 resolve** — git 衝突常有 semantic 意圖
   headless 時 → B 類 `finish-branch/conflict`（`headless-mode`），留言後結束本輪。
2. `AskUserQuestion`：
   ```
   問：rebase main 時遇 conflict 在 <file>。
   options:
     1. 我 propose resolution（推薦）— 我列出 ours / theirs / 合理 merge 並請你選
     2. 你直接告訴我怎麼 resolve
     3. abort rebase 退回（保留 origin pre-rebase 狀態）
   ```
3. 選 1 → 主 agent 列 ours / theirs / 提建議 merge → user 選 → apply → `git add` → `git rebase --continue`
4. 選 3 → `git rebase --abort` → 退 receive-review 重評

## §Push

```bash
git push -u origin <branch>   # 第一次
git push --force-with-lease   # rebase 過後
```

**禁裸 `--force`**：可能覆寫 remote 別人推的東西；feature branch 才能用 `--force-with-lease`，main / master / production 等永遠禁 force。

## §開 PR

```bash
gh pr create \
  --title "<type>: <subject 繁中、50 字內>" \
  --body "$(cat <<'EOF'
[填好的 PR body，見 §PR body 模板]
EOF
)"
```

**title**：type 對齊 branch type（feat / fix / refactor / docs / chore / test / hotfix）；規範同 commit subject（繁中、50 字內、祈使句、不結尾標點）。範例：`feat: 加入 JWT 驗證 middleware`

### §PR body 模板

headless 時在測試節之後**新增**「## headless 自動決策」表（phase / decision_id / 問題 / 採用 / 未採用 / 理由 六欄，來源 `state.auto_decisions`）與 receive-review 各 fix commit 的 sha 清單；模板本身不帶。

```markdown
## 動機 / Why

<為何要做、user 在意什麼>

## 改動內容 / What

- <列點>

## 測試 / Test

- [x] verify-done 全綠（test / lint / build / type-check；e2e: <pass | smoke（文字節點豁免，未跑整套）| skipped>）
- 畫面證據（有畫面檔改動才寫，來源 `state.frontend_test.evidence` / `waivers`；四種宣稱分開寫，見 `frontend-test` §證據分級）：量測 <n> 個 scenario／截圖 <n> 張／目視 <passed（model | human）| failed（model | human）| skipped：原因 | not_requested>；豁免 <n> 筆（<check — target — reason>）
- 畫面量測與審查（有畫面檔改動才寫）：頁面量測 FAIL <n>（新 <n> / 既有 <n>，基準 <路徑 | 無>；已修好 <n>；本 branch 新建基準 <檔：既有 n 筆 | 無>；更新基準依 <user 原話 | 無>）/ WARN <n>，沒量到 <id：原因 | 無>（`state.frontend_test.page_audit`）；功能比對 少 <n> / 確認 <n> | 未跑：<skipped_reason>（`state.frontend_test.inventory_diff`）；畫面審查 <ship | fix | rebuild | recapture | 未派：原因>，第 <n> 輪（`state.ui_review`）；寫死值 命中 <n>、留下 <n>（每筆附理由：<file:line 值：理由>）、只記錄 <n>（沒有 token 來源，不擋；有就加一句「可以建立 token 檔」）| 未跑：<原因>；讀不到、沒掃的畫面檔 <檔名 | 無>（`state.verify_results.hardcoded_values`，讀不到的檔在 `unreadable_screen`，只記錄的筆數在 `record_only`）
- 安全依據（T2+，來源 `state.verify_results.safety_facts`）：<事實>（<L1-L5 | unproven>，<證據>）
- [x] review 過（reviewer: <列>）
- [x] security-audit 過（若 tier T2 涉敏感 / T3 程式碼 diff；純文件 diff 跳過時寫 skipped + 理由）
- [ ] 上 staging 驗 / 手動跑過 e2e（若 UI）

## 風險 / Risk

- <若有；無寫「無」>

## 相關 / Refs

- spec: docs/work/<branch-name>/spec.md
- plan: <docs/work/<branch-name>/plan.md（T3）| N/A（T2 施工清單在 spec）>
- review: <hand-off state 的 review_summary_path 實際值；
  request-review 寫的是 docs/work/<branch-name>/_temp/<task-slug>.md，不要寫死 review.md>
- (issue) #<N>
```

## §Squash merge

- **AI 預設不自動 `gh pr merge`**：`gh pr create` 開好 PR、印 URL、停。Merge 由 **user 觸發**（在 GitHub 側按 squash、或對 AI 明說「merge」/「自己 merge」/「可以 merge」）。**headless 時 merge 永不自動**：issue 留言不算授權，開好 PR 寫 `state.pr_url` 即止。
- Past 授權**不延續**：user 在 PR A 說「commit push merge」、不代表 PR B 也能自動 merge。每次明授權**只覆蓋當下這個 PR**。
- 唯一例外：user 對**整個 workflow / session** 明授權「這個流程可以自己 merge」、session 內延伸；新 session 不繼承。**headless 時不適用**：無人環境沒有 session 級授權的成立條件。
- headless 的終點是 PR：`state.pr_url` 進 snapshot、本輪 `done` 結束；後續輪次只查 PR 狀態（`headless-mode` §本輪結束協定），merge 由人在 GitHub 側按。
- 理由：merge 進 main **不可逆**（要 revert 是另開 PR）、屬 rules.md「risky actions / 影響共享狀態」類、需 user 明確同意。
- GitHub Flow 單線：所有 feature 從 main 切出、無 develop / release branch；repo 預設 squash merge，squash 後 commit message 以 PR title 為準。
- merge 後立即刪 remote feature branch（GitHub 設定 auto-delete head branches）；local 由 `git fetch --prune` 同步清。
- **stacked PR（下游 PR 的 base 是本 branch）例外**：merge 時**不帶** `--delete-branch`——GitHub 對「base 被刪」的處置是把下游 PR **關掉**而不是 retarget，且下游 rebase force-push 後拒絕 reopen（2026-09-07 #67 實踩，只能重開 #69）。順序：上游 squash merge → 下游 `git rebase --onto main <舊上游 head sha>`、驗證、`push --force-with-lease` → `gh pr edit <下游> --base main` 確認 MERGEABLE → 這時才刪上游 branch。最後一層沒有下游才可直接 `--delete-branch`。
- **禁** force push 到 `main / master`。

## §Merge 後：docs 歸檔

merge 完成後把該 branch 的施工文件從 `work/` 移進 `archive/`，否則 `work/` 會累積成
分不出死活的雜物堆（見 rules.md §Docs 落檔）。

```bash
mkdir -p docs/archive/<年>
mv docs/work/<branch-name> docs/archive/<年>/<主題>
```

- `<主題>` = branch 的 short-desc，**不帶 `<type>/` prefix**：merge 之後「這是 feat 還是
  fix」已無資訊量，找文件是用主題找
- **單檔主題平放**：只剩一個檔就不開夾，直接 `docs/archive/<年>/<主題>.md`
- **抽長期價值**：搬之前先問這批裡有沒有「規則」性質的（別支 branch 會回頭查的），有就
  挑出來放 `docs/reference/`；一次性調查 / 量測報告的**結論寫進 memory**、報告本體照樣進
  archive
- **docs 有進版控的專案**：這個搬移是 `git mv` + 一支 `chore:` commit，可併進下一支 branch；
  docs 被 `.gitignore` 排除的專案直接本機 `mv`，不需 commit

## §Branch safety 雙保險

- **Hook**：plugin 的 `hooks/guard.mjs`（branch-safety 段；PreToolUse 擋 Write / Edit / NotebookEdit（NotebookEdit 是 Claude Code 才有）、Codex 的 apply_patch）；命中主分支（`main / master / production / prod / release`）→ 阻擋（Claude Code 是 exit 2 + stderr；Codex 是 stdout JSON deny，見 guard.mjs）
- **rules.md**：見 rules.md §Branch safety
- 處置：依 rules.md「§決策點選單」走 AskUserQuestion 取 feature branch 名 → `git checkout -b <name>` → retry

## §特殊情境

### Hotfix
branch 名 `hotfix/<short>`、title prefix `hotfix:`、PR body 加「## Hotfix justification」section 寫為何跳 brainstorm / plan

### Tier T0 直接到此
不寫 spec / plan；PR body 簡：「動機 + What + 一句 verify 說明」即可

### Bug track
PR title 用 `fix:` prefix；PR body 額外加「## Bug reproduce」section（症狀 / 重現步驟 / root cause）

## §教訓收集

每個任務都會走到這裡，所以教訓在這裡收，不靠 user 記得跑 `retro`。

**訊號**（任一成立才往下；都沒有 → 印「教訓收集：無訊號，略過」，不問）：
- `state.fail_history` 非空
- 本 branch 期間 user 糾正過做法：否定你的方案、要你重做、指出你判斷錯

**每個訊號產一則候選**，先比對 memory index（`MEMORY.md`）：已有同一條就略過，或改提「更新那一條」。接著由高往低判層級，停在第一個做得到的：架構（刪掉會犯錯的路）> 檢查（hook / 契約腳本，錯誤訊息寫該怎麼改）> 測試 > 文字（memory）。

**全部候選合成一個 `AskUserQuestion`**（multiSelect，一個候選一個選項）：判到前三層的選項寫「開 issue：<要防的錯>」，判到文字的寫「寫 memory：<一句>」，user 勾的才做，不勾就不做。開 issue 用 `gh issue create`，內文附證據與建議層級；寫 memory 依 `devwork/hosts.md` §Memory 路徑與 CLAUDE.md「auto memory」格式，並更新 `MEMORY.md`。

headless 時 → A 類 `finish-branch/lesson`：不開 issue、不寫 memory，候選全列進 PR body「## 候選教訓」段（候選 / 層級 / 證據三欄），由人決定（`headless-mode`）。

## §hand-off state

```yaml
state:
  branch_name: <name>
  pr_url: <URL>
  pr_number: <int>
  pr_state: open
  lessons: [...]              # §教訓收集；每筆 {lesson, level: 架構 | 檢查 | 測試 | 文字, action: issue | memory | 略過, ref: <issue URL / memory 檔名>}
  current_phase: finish-branch-done
```

**下一 phase**：T3 → `pr-explain`；T0-T2 → 無（等 merge；merge 後做 §Merge 後：docs 歸檔）

## §Red Flags

| 想法 | 真相 |
|---|---|
| 「rebase conflict 我先試 resolve」 | 不自作主張；走 §Conflict 流程 |
| 「force push 比 force-with-lease 簡單」 | 禁裸 force；可能覆 remote 別人推的；feature branch 才能用 `--force-with-lease`、main 永遠禁 |
| 「PR 開好順手 `gh pr merge`」 | **禁**；merge 由 user 觸發、past PR 授權不延續；session 級明授權才能 auto；headless 時連 session 級授權都不成立 |
| 「這次有 fail 但不值得記」「沒訊號也問一下」 | 有訊號就產候選讓 user 勾；沒訊號不問，不製造打擾（§教訓收集） |
| 「skip pre-commit hook」 | 禁；hook 失敗 = 真問題、修了再 commit |
| 「e2e pass 就寫『畫面已確認』」「豁免太多就不列了」 | 畫面證據照 `state.frontend_test.evidence` 分開寫量測 / 截圖 / 目視；豁免逐筆列，reviewer 才知道哪裡沒驗 |
| 「merge 完就結束、docs 留在 work 沒差」 | 沒搬 archive 的話 `work/` 會變成死活不分的雜物堆；見 §Merge 後：docs 歸檔 |
