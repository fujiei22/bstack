# 設計語言區塊地圖

> 虛構專案的地圖（給畫面檔判定器的 fixture）。照新流程產出：檔案範圍含第 3a 步追到的樣板目錄。
> 舊版的 token 來源 `public/theme/css/legacy.css` 已刪除——備註裡的裸檔名不是地圖欄位，失效檢查不看。

| 區塊 | 檔案範圍 | 選擇器範圍 | token 來源 | dark 機制 | 框架 | CSS 方案 |
|---|---|---|---|---|---|---|
| 後台 | `public/theme/**`、`resources/views/admin/**` | — | `public/theme/scss/_tokens.scss` | 無 | Laravel Blade | 外部 stylesheet |

## 本專案畫面檔類型

| 類型 | 依據（引用端 → token 來源） |
|---|---|
| `.blade.php` | `resources/views/admin/layout.blade.php` → `public/theme/scss/_tokens.scss` |

備註：`resources/views/old/gone.blade.php` 已搬走，只在備註提到、不檢查。
