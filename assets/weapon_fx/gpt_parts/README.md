# GPT 零件放置資料夾（assets/weapon_fx/gpt_parts）

GPT 畫好的靜態零件直接用下列檔名放進這個資料夾，遊戲就會使用。
目前 fist_front、fist_back、claw_upper、claw_lower 已換成 GPT 原圖處理後的版本；六張 fx_* 仍是有標籤的暫代圖，等 GPT 畫好再匯入覆蓋。

| 檔名 | 內容 | 遊戲內目標尺寸 |
|---|---|---|
| fist_front.png | 拳套・握拳正面（側面、拳面朝右） | 高約 18 px |
| fist_back.png | 拳套・拳背（往右揮出） | 高約 18 px |
| claw_upper.png | 鬼頭爪・上片（三爪朝右上，照 GPT 原圖） | 長約 38 px |
| claw_lower.png | 鬼頭爪・下片（三爪朝右下，照 GPT 原圖） | 長約 38 px |
| fx_slash.png | 斬擊特效（劍士、薙刀士、陰陽士） | 約 48 px |
| fx_blunt.png | 鈍擊特效（壞屋、拳法） | 約 48 px |
| fx_claw.png | 爪痕特效（鬼頭） | 約 48 px |
| fx_pierce.png | 穿刺特效（長槍、弓手） | 約 34 px |
| fx_blast.png | 爆炸特效（大筒） | 約 62 px |
| fx_gust.png | 風壓特效（踊屋） | 約 48 px |

規格：PNG、透明背景（或整片白色、純洋紅 #FF00FF）、全部朝右、不要地面、陰影、外發光或文字。

## 匯入 GPT 原圖

    python3 tools/import_gpt_parts.py <GPT 原圖資料夾或檔案...> [--preview 對照圖.png] [--dry-run]

- 原圖可以是任何尺寸，透明、白底或洋紅底都可以（白底、洋紅底從邊緣開始去除，保留深色外框）。
- 依檔名對應（例如 `fist_front.png`、`fist_front_gpt.png`、`3 claw_upper.png`）；檔名沒有零件名時，用開頭編號 1～10 對應上表順序。
- 檔名含 `claw_pair` 的圖是兩片爪子畫在一起：右邊那片（爪朝右上）當 claw_upper，左邊那片（爪朝左上）旋轉 180 度變成爪朝右下，當 claw_lower。
- 拳套如果朝上（圖比寬高），會順時針轉 90 度，讓拳面朝右。
- 會去背、裁掉空白；原圖是放大的像素畫時先還原成原本的像素格，再縮到上表尺寸，最後把顏色收斂到原圖的少量色盤、補成 1 px 深色外框，輸出到本資料夾。
- `--pixel N` 可手動指定原圖每個像素格的大小；`--compare 圖.png` 會輸出「原圖／成品 1×／成品 4×」對照圖。

目前這批的匯入指令：

    python3 tools/import_gpt_parts.py ../weapon_fx_proto/gpt_src --compare /tmp/gpt_parts_compare.png
- 重新產生暫代圖：`python3 tools/make_gpt_part_placeholders.py`

## 程式怎麼用

- 拳法、鬼頭：`js/weaponFx.js` 讀 fist_*、claw_*，在史萊姆本體後面、從前側揮出，由程式做動作。
- 命中特效：`js/battleEngine.js` 讀 fx_*，在敵人身上放大再淡出。
- 其餘八個職業的武器圖不變。
