# 設計語言區塊地圖

> 由 design-language skill 產生。修改後請保留欄位結構。

| 區塊 | 檔案範圍 | 選擇器範圍 | token 來源 | dark 機制 | 框架 | CSS 方案 |
|---|---|---|---|---|---|---|
| 前台 | `src/**` | — | `src/styles/tokens.css` | `[data-theme]` | Vue | scoped CSS |
| 後台 | `app/**` | — | `app/admin-tokens.css` | 無 | 無 | inline |

## 本專案畫面檔類型

| 類型 | 依據（引用端 → token 來源） |
|---|---|
| `.mjml` | `src/emails/welcome.mjml` → `src/styles/tokens.css` |
