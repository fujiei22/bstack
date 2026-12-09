# 8b-8d 結果處置選單與修正輪數

> **誰讀**：frontend-test §Result handling 有 FAIL 或 INCONCLUSIVE 時（互動模式）；AI 要動手修 FAIL 或目視毛病時。headless 時 8b-8d 一律 B 類 `frontend-test/fail`（`headless-mode`），不用選單。

```
8b. 有 FAIL（不論是否同時有 INCONCLUSIVE）→ AskUserQuestion：
      1. retry（單純偶發 / async race、原樣重跑）
      2. adjust + retry（**只限**補 wait 條件、修過時的 selector——元素還在、只是寫法變了；不動 viewport / expected / 矩陣）
      3. 改檢查標準，需 user 判斷（改 viewport、改 expected、拿掉 scenario、加豁免；AI 列出改前 / 改後與理由。依 frontend-test §證據分級 這是「改檢查器」，只有 user 選這項才能做）
      4. rollback（回前一 commit、放棄此次前端改動）
      5. 回 execute-plan 改實作
      6. escalate（user 接手）
8c. 僅 INCONCLUSIVE（無 FAIL）→ AskUserQuestion（**純環境問題**處置）：
      1. retry（等 dev server 起 / 重跑）
      2. 跳該 scenario、其餘照常 hand-off
      3. 暫停整批、user 修環境後再來
8d. FAIL + INCONCLUSIVE 並存 → 單次 AskUserQuestion：
      列 FAIL 清單（要 retry / fix / rollback）
      + 列 INCONCLUSIVE 清單（要 retry / skip / 暫停）
      user 一次決
```

**修正輪數上限**：同一個 FAIL（或同一個目視毛病）AI 自己修最多 **2 輪**（一輪＝改 → 重拍 / 重跑），8b 選 1–3 也算輪數。兩輪後仍不過就停，把缺口照實列出走 8b。與 rules.md §Fail handling「同前提連敗不准修第三次」同一個道理。

**修的順序**：先改結構（版面、容器、換行規則）再挪位置（margin、偏移）——反過來只會在這個寬度剛好對、換個寬度又壞。修法受 frontend-test §證據分級「禁止為過關而改」約束。
