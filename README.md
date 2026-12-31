# Z's Movie Log

個人觀影記錄網站。沒有後端，直接在瀏覽器執行，由 GitHub Pages 發布。

- 網站程式：這個 repo（公開）
- 觀影記錄：`movie-log-data`（私人），記錄存在 `data.json`，自己上傳的海報在 `posters/`
- 電影資料：TMDB

## 第一次使用

開啟網站後，在設定頁填入：

1. GitHub fine-grained 權杖，只開放 `movie-log-data`，權限為 Contents: Read and write
2. TMDB API 金鑰

兩者只存在該裝置的瀏覽器。**不要把權杖或金鑰寫進這個 repo。**

## 檔案

| 檔案 | 用途 |
| --- | --- |
| `config.js` | 帳號與資料 repo 名稱 |
| `app.js` | 畫面與操作 |
| `api.js` | GitHub 與 TMDB 連線 |
| `story.js` | 限動圖模板 |
| `style.css` | 樣式 |

## 還原記錄

每次新增、修改、刪除都是一筆 commit，可以在 `movie-log-data` 的 `data.json` 修改歷史找回舊版本。

電影資料與圖片來自 TMDB。This product uses the TMDB API but is not endorsed or certified by TMDB.
字體 M PLUS 1 依 SIL Open Font License 授權，見 `fonts/OFL.txt`。
