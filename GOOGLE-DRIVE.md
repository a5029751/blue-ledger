# Pocketa 的 Google Drive 首次設定

**不登入也能記帳。** 帳本照常保存在瀏覽器，原有的下載備份與還原功能可以獨立使用。只有選擇雲端同步時，使用者才需要在 Google 的登入視窗自行選帳號、確認權限。請勿把密碼、驗證碼或帳本交給維護者。

## 使用 Pocketa 正式網站

[開啟設定](https://a5029751.github.io/blue-ledger/?release=35#settings)，展開「Google Drive 同步」，按「連動 Google Drive」。請本人在 Google 視窗中選擇已列入測試名單的帳號，核對權限後再決定是否授權。回到 Pocketa，確認顯示的帳號正確，再選擇「立即同步」或「從雲端還原」。

目前 Google 授權處於外部測試階段。若 Google 顯示存取遭拒，請先核對所選帳號是否在測試名單。管理者可在 Google Auth Platform 的「目標對象 → 測試使用者」管理名單。新設定可能需要幾分鐘至幾小時才生效。無論是否連動，都能從「備份與還原」下載完整本機備份。

## 管理者建立連線

以下提供給自行架站或更換專案的管理者。正式網站已完成這項設定，使用者不需要建立 Google Cloud 專案。自行部署請使用自己的用戶端 ID，並把以下網站來源改為自己的主機。

1. 登入 [Google Cloud 控制台](https://console.cloud.google.com/)，點上方的專案選單，選「新增專案」，名稱填入 `Pocketa`。建立後確認上方選到這個專案。
2. 開啟 [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com)，按「啟用」。若已顯示「管理」，可直接進入下一步。
3. 前往 [Google Auth Platform](https://console.cloud.google.com/auth/overview)，若首次使用，按「開始使用」。在「品牌宣傳（Branding）」填入應用程式名稱 `Pocketa`、能接收使用者問題的支援信箱及開發者聯絡信箱。由管理者自行閱讀並確認 Google 的政策。
4. 在「目標對象（Audience）」選「外部（External）」，先維持「測試中（Testing）」。在「測試使用者」新增要試用的 Google 帳號並儲存。若未來要讓多位使用者各自登入，避免選擇僅限建立者、日後不能轉成外部的 Personal 模式。[Google 的使用者與測試限制](https://support.google.com/cloud/answer/15549945?hl=zh-Hant)
5. 在「資料存取權（Data Access）」按「新增或移除範圍」，只加入 `https://www.googleapis.com/auth/drive.file`，更新並儲存。這項權限限於應用程式建立或使用者明確交給它的檔案，無須開放整個雲端硬碟。[Google Drive 權限說明](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
6. 在「用戶端（Clients）」按「建立用戶端」，選「網頁應用程式」，名稱可填 `Pocketa Web`。在「已授權的 JavaScript 來源」加入 `https://a5029751.github.io`。不要加上 `/blue-ledger/`、頁面名稱、網址參數或 `#settings`。此處使用彈出式授權，無須填入重新導向網址。[Google 的網頁用戶端設定](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid)
7. 建立後只複製結尾為 `.apps.googleusercontent.com` 的**用戶端 ID**。本功能不需要 API 金鑰或用戶端密鑰（Client Secret）。切勿把密鑰、授權憑證或備份檔放進公開的 GitHub 儲存庫。

## 將公開用戶端 ID 套用到 Pocketa

- **先在自己的裝置試用**。自行部署且 `GOOGLE_CLIENT_ID` 留空時，進入「設定 → Google Drive 同步 → 連線設定」，貼上用戶端 ID 並儲存。這項設定僅適用於目前瀏覽器，換裝置或清除網站資料後需重新設定。
- **提供給網站使用者**。由維護者將同一個 ID 填入 [src/drive-config.js](src/drive-config.js) 的 `GOOGLE_CLIENT_ID`，重新建置並發布。每位使用者都要各自授權，無須共用管理者的雲端帳戶。

## 先用假資料驗收

1. 使用獨立的瀏覽器使用者設定檔及測試用 Google 帳號。在空白帳本新增一筆名為「同步測試」的 10 元支出，重新整理確認仍存在。不要使用真實帳本或內建範例模式。
2. 到「設定 → Google Drive 同步」連線，核對 Google 帳號及權限，再備份測試帳本。確認 Drive 出現備份檔，檔案維持私人存取。
3. 用另一個空白瀏覽器設定檔，使用同一個用戶端 ID 和測試帳號，從雲端還原，確認只有該筆測試支出。還原前先備份任何需要保留的本機資料。
4. 中斷連線後再記一筆測試收入，確認本機可獨立使用。瀏覽器授權到期時可能需使用者再按一次連線。[Google 的網頁授權有效期說明](https://developers.google.com/identity/oauth2/web/guides/use-token-model)

## 正式開放前

外部測試模式最多可列入 100 位測試者，這項 Drive 授權在測試模式下通常於七天後到期。要開放給其他人使用，管理者需另外在「目標對象」發布應用程式，並依 Google 要求提供公開首頁、隱私權政策及完成必要的驗證。發布 GitHub Pages 不會同步發布 Google 授權設定。

Google 授權來源以整個網域為單位，同一個 GitHub Pages 主機下的其他專案也共用來源。若出現 `origin_mismatch`，先核對網址的通訊協定、主機名、連接埠和用戶端 ID。若無法驗證 GitHub Pages 網域，建議改用可驗證的自有專屬網域，並更新 Google 的來源及品牌設定。**換網域前先從原網站下載完整備份**，新網域無法直接讀取舊網域的本機帳本。[Google 品牌及網域驗證](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification)
