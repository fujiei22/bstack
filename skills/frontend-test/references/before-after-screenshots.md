# 改版前後截圖對照（目視）

> 來源：繁中改寫，非逐字翻譯——JCodesMore/ai-website-cloner-template @14085f8（inspection-guide 的 Handoff and comparison；只借驗證方法）、tt-a1i/archify @3dccf81（REVIEWING.md）、Nutlope/hallmark @04977e1（references/redesign.md）。授權見 repo 根目錄 `THIRD_PARTY_NOTICES.md`。
>
> **誰讀**：frontend-test 矩陣命中「改版 / 重做既有頁」列、要拿 base 截圖（`docs/work/<branch-name>/inventory/base/<頁名>-<WxH>.png`）與改後截圖對照時。

這是目視，不是像素 diff，報告要寫明「目視比對」。

- **同條件**：同 viewport、同捲動位置（全頁截圖從頂端）、同互動狀態（選單收合、tab 同一頁、沒有 hover）、都等過字型與進場動畫；條件對不上的那張不比，重拍
- **先並排找差異、再看原尺寸**：並排看版面骨架有沒有變、有沒有區塊消失；可疑處再開原尺寸看細節
- **修正順序**：幾何（尺寸、位置、溢出）→ 缺漏的層（背景、邊框、圖示）→ 字體與換行 → 圖片裁切 → 間距與動態；前面沒對齊，後面調了也會跑掉
- **殘留差異要具體寫**（「卡片標題在 390 寬從一行變兩行」），**不准寫「像素級一致」「完全相同」**——這是目視，沒有量過像素；看不出差異就寫「目視未見差異」
- 改版本來就要改的地方，對照時標「刻意」並附 spec 依據；沒有依據的差異當作問題回報
