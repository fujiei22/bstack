# 設計語言區塊地圖

> 欄名被手改成「範圍」「Token 來源」，判定器認不出區塊表。

| 區塊 | 範圍 | 選擇器範圍 | Token 來源 | dark 機制 | 框架 | CSS 方案 |
|---|---|---|---|---|---|---|
| 後台 | `public/theme/**`、`resources/views/admin/**` | — | `public/theme/scss/_gone.scss` | 無 | Laravel Blade | 外部 stylesheet |

## 本專案畫面檔類型

| 類型 | 依據（引用端 → token 來源） |
|---|---|
| `.blade.php` | `resources/views/admin/layout.blade.php` → `public/theme/scss/_tokens.scss` |
