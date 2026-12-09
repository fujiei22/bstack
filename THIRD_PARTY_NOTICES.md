# Third-party notices

bstack 的部分設計規則參考下列開源專案，以**繁體中文改寫**（重新組織、取交集、刪去不適用的部分）。除 huashu-design 外，都沒有逐字翻譯，也沒有複製任何程式碼。`scripts/page-audit.js`、`scripts/page-inventory.js`、`scripts/page-inventory-diff.mjs` 三支量測腳本與 `scripts/hardcoded-values.mjs` 寫死值掃描是參考這些專案的**檢查項目與門檻**自行撰寫，沒有移植原始碼。每份借用的檔案或段落註明來源 repo 與 commit；本檔列出出處與授權，供追溯。

各專案的著作權屬原作者。下表的「commit」是改寫時讀取的版本。

## 出處

| 專案 | commit | 授權 | 著作權 | bstack 裡用在哪 |
|---|---|---|---|---|
| [jakubkrehel/skills](https://github.com/jakubkrehel/skills) | `672ae44` | MIT | © 2026 Jakub Krehel | `skills/design-language/references/interaction-floor.md`、`skills/design-language/SKILL.md` §照設計稿施工（設計值對 token、2px 門檻、只做畫出來的狀態、逐元素比對表）、`skills/request-review/SKILL.md` §畫面審查 |
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | `b37ebc7a` | MIT | © 2024 Next Level Builder | `skills/design-language/references/interaction-floor.md`、`scripts/page-audit.js`（圖片、名稱、h1、viewport / lang、捲到底再截圖）、`skills/request-review/SKILL.md` §畫面審查、`scripts/hardcoded-values.mjs`（掃寫死色值、對 token 檔給最接近的建議） |
| [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | `952435f`；資料畫面規則取自 tag `v2.1.5` | MIT | © 2026 Leonxlnx | `interaction-floor.md` §5 動態、`skills/design-language/SKILL.md` §對齊檢查清單 第 1 項（資料區塊三態）、`skills/frontend-test/SKILL.md` §證據分級（只借規則，不借其結束時自動執行的 hook）、`scripts/page-audit.js`（點擊目標門檻） |
| [Nutlope/hallmark](https://github.com/Nutlope/hallmark) | `04977e1` | MIT | © 2026 Hallmark contributors | `skills/design-language/SKILL.md` §對齊檢查清單 第 1 項（資料區塊三態）、`scripts/page-audit.js`（多寬度溢出、字級）、`scripts/page-inventory.js` 與 `page-inventory-diff.mjs`（改版前後清單）、`skills/frontend-test/SKILL.md` §頁面量測與功能比對、`skills/request-review/SKILL.md` §畫面審查、`scripts/hardcoded-values.mjs`（新色碼與沿用色的分法） |
| [google-labs-code/stitch-skills](https://github.com/google-labs-code/stitch-skills) | `74b8bcf` | Apache-2.0 | LICENSE 未列著作權人（repo 屬 google-labs-code 組織） | `skills/design-language/SKILL.md` §照設計稿施工（同視口並排比對）、`scripts/hardcoded-values.mjs`（元件裡不得寫死色值的檢查概念） |
| [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design) | `8a6398c` | MIT | © 2025 Cathryn Lavery | `skills/frontend-test/SKILL.md` §證據分級、`scripts/page-audit.js`（重疊、對比契約、字型載入） |
| [JCodesMore/ai-website-cloner-template](https://github.com/JCodesMore/ai-website-cloner-template) | `14085f8` | MIT | © 2025 JCodesMore | `skills/frontend-test/SKILL.md` §頁面量測與功能比對（前後截圖對照）（只借驗證方法，不借任何複製他站的用途） |
| [tt-a1i/archify](https://github.com/tt-a1i/archify) | `3dccf81` | Apache-2.0 | © 2026 tt-a1i (Archify)、© 2025 Cocoon AI | `skills/frontend-test/SKILL.md` §證據分級（量測與目視分開記、修正輪數上限）、`scripts/page-audit.js`（溢出、焦點、錨點、字級）、§頁面量測與功能比對（前後截圖對照） |
| [alchaincyf/huashu-design](https://github.com/alchaincyf/huashu-design) | `a790f70` | MIT | © 2026 alchaincyf (花叔 · 花生) | `skills/design-language/SKILL.md` §設計語言抽取 |

## huashu-design 的借用範圍

bstack 的設計語言抽取最早是從 huashu-design 精選整合而來：上游是簡體中文，轉成繁體中文並刪改，段落結構與不少例子沿用原文。整合時（2026-08）沒有放出處與授權聲明，本檔補上。上游自 2026-05-14 起改採 MIT（之前是個人使用授權）；bstack 讀取的 commit `a790f70`（2026-08-25）在改授權之後。原本從同一來源整合的 `design-direction` skill 已於 2026-12-09 移除。

## Apache-2.0 專案的修改說明

stitch-skills 與 archify 以 Apache License 2.0 授權（全文：<https://www.apache.org/licenses/LICENSE-2.0>）。bstack 只借用其中的規則概念並以繁體中文重寫，**已修改**：重新措辭、與其他來源合併、刪去不適用於 bstack 流程的部分。archify 的 NOTICE 載明：Archify, Copyright (c) 2026 tt-a1i (Archify), Copyright (c) 2025 Cocoon AI；源自 Cocoon-AI/architecture-diagram-generator。

## MIT License（上表標 MIT 者適用，著作權人見上表）

```
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
