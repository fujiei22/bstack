# 設計語言區塊地圖

| 區塊 | 檔案範圍 | 選擇器範圍 | token 來源 | dark 機制 | 框架 | CSS 方案 |
|---|---|---|---|---|---|---|
| 後台 | `public/theme/**`、`resources/views/admin/**` | — | `public/theme/scss/_gone.scss` | 無 | Laravel Blade | 外部 stylesheet |

## 本專案畫面檔類型

| 類型 | 依據（引用端 → token 來源） |
|---|---|
| `.blade.php` | `resources/views/admin/gone.blade.php` → `public/theme/scss/_also-gone.scss` |
