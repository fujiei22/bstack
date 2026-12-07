# 設計語言區塊地圖

> 照舊流程產出：檔案範圍只取 token 來源的直接引用端（樣式目錄），沒有樣板目錄。

| 區塊 | 檔案範圍 | 選擇器範圍 | token 來源 | dark 機制 | 框架 | CSS 方案 |
|---|---|---|---|---|---|---|
| 後台 | `public/theme/**` | — | `public/theme/scss/_tokens.scss` | 無 | Laravel Blade | 外部 stylesheet |

## 本專案畫面檔類型

| 類型 | 依據（引用端 → token 來源） |
|---|---|
| `.blade.php` | `resources/views/admin/layout.blade.php` → `public/theme/scss/_tokens.scss` |
