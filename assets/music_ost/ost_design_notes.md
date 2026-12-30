# 《帶著我的DNA前進吧》原創主題配樂設計書（OST Design Notes）

## 一、總體音樂美學與融合定位
本作配樂為 **100% 原創譜寫與編曲**，無取樣、無翻奏、無任何版權疑慮，專為《帶著我的DNA前進吧》的「和風水墨・唯美凋零・世代傳承」世界觀量身打造。整體音樂語言融合三大核心靈魂：

1. **《俺の屍を越えてゆけ》和風宿命氣息**：運用日本傳統**都節音階（Miyako-bushi: 1-b2-4-5-b6）**與陰旋法色彩，搭配古箏（Koto）、尺八（Shakuhachi）、太鼓（Taiko）與神道鈴聲（Triangle），營造「短命卻絢爛、櫻花盛放即凋零」的哀美宿命感。
2. **《熱血進行曲》遊戲推進張力**：在戰鬥曲中導入高記憶度主旋律動機（Hook）、俐落切分八度貝斯、行進小鼓（Marching Snare）與管樂切分重音，讓玩家一進戰鬥就熱血沸騰、節奏停不下來。
3. **周杰倫中國風編曲靈魂**：將五聲音階（Pentatonic）淒美轉折、流暢鋼琴分解和弦（Arpeggio）及古箏／二胡（Fiddle + 滑音彎音）／竹笛，與現代 R&B 慢拍（Rimshot 邊擊）、搖滾電吉他及宏大管弦弦樂群無縫交織。

---

## 二、製作規格與母帶處理流程
- **編曲工具**：Python `mido` 多軌 MIDI 編曲（480 TPB），全曲具備力度動態（Velocity）、延音踏板（CC64）、表情漸強漸弱（CC11）、左右聲道擺位（CC10）、殘響與合唱（CC91/CC93）、微幅人性化時值偏移，以及尺八／二胡專屬**音高滑音（Pitch Bend）與抖音（CC1 Vibrato）**。
- **音源渲染**：FluidSynth 2.4.4 + `FluidR3_GM.sf2` 高品質多層取樣音色庫（44.1 kHz Stereo，內建空間殘響與合唱）。
- **母帶處理**：FFmpeg 管線——低頻雜訊高通濾波（28 Hz）→ 各曲專屬溫暖等化器（EQ，修飾高頻數位感並增厚低頻溫暖度）→ 微幅立體聲寬度擴展（`extrastereo=1.10`）→ EBU R128 響度標準化（`-14 LUFS` / True Peak `-1.5 dB`）→ 192 kbps 立體聲 MP3。
- **循環設計**：5 首曲目皆具備完整「前奏 Intro → 主歌 A → 副歌／高潮 B(C) → 循環過門 Turnaround」結構，尾奏和聲自然導回第 1 小節主和弦，可直接於遊戲引擎無縫循環。

---

## 三、五大原創主題配樂詳解

### 1. 《不由分說的悲涼》（`01_unquestionable_melancholy.mp3`）
- **調式與音階**：D 小調（D Minor），融合日本都節音階（`D - Eb - G - A - Bb`）與 D 小調五聲音階（`D - F - G - A - C`）
- **速度與長度**：BPM 78｜18 小節｜約 62.96 秒
- **和弦進行**：
  - Intro：`Dm9 → Bbmaj7`
  - 主歌 A：`Dm → C → Bb → A7 → Dm(b9) → Gm → Bbmaj7 → A7`（第 7 小節置入都節色彩音 `Eb` 製造宿命寒意）
  - 副歌 B：`Bbmaj7 → C → Dm → Am → Gm7 → A7`
  - 循環尾奏：`Bbmaj7 → A7sus4 → A7`
- **配器清單**：演奏鋼琴（Grand Piano）、古箏（Koto）、尺八（Shakuhachi）、二胡（Fiddle + 滑音）、溫暖弦樂（Warm Strings）、大提琴（Cello）、太鼓（Taiko）、現代 R&B 慢拍鼓組（Kick / Rimshot / Hi-Hat / 神道三角鐵）
- **遊戲觸發場景**：主選單標題畫面、序章史萊姆一族受詛咒獨白、家族年表總覽。

### 2. 《輪迴・時砂之環》（`02_reincarnation_hourglass.mp3`）
- **調式與音階**：A 小調五聲音階（`A - C - D - E - G`）與自然小調卡農循環
- **速度與長度**：BPM 92｜22 小節｜約 68.57 秒
- **和弦進行**：
  - 輪迴卡農循環：`Am9 → Fmaj7 → Cadd9 → G6` 與 `Dm9 → Am → Fmaj7 → E7sus4`
  - 循環過門：`Fmaj7 → E7sus4`
- **配器清單**：管弦豎琴（Orchestral Harp）、古箏（Koto，與豎琴形成 16 分音符錯位卡農）、鋼片琴（Celesta，「時砂動機」）、鐘琴（Glockenspiel）、長笛（Flute）、弦樂群（Strings）、大提琴（Cello）、聖詠人聲（Choir Aahs）、儀式太鼓（Taiko）、鈴鼓與三角鐵
- **遊戲觸發場景**：DNA 融魂交神儀式、新世代史萊姆誕生、祖靈祠堂傳承畫面。

### 3. 《墨櫻進行曲》（`03_ink_sakura_march.mp3`）
- **調式與音階**：E 小調五聲音階（`E - G - A - B - D`）搭配和風陽／陰旋法經過音（`F# / C`）
- **速度與長度**：BPM 144｜34 小節｜約 63.90 秒
- **和弦進行**：
  - Intro：行進小鼓滾奏＋三味線單音引子
  - 主歌 A：`Em → G → C → D｜Em → G → Am → B7`
  - 對決 B：`C → D → Em → Bm｜C → D → B7 → Em`
  - 熱血副歌 C：`Em → C → G → D｜Em → C → Am → B7`
  - Breakdown 與循環過門：三味線獨奏切分＋小鼓漸強 `Em → C → D → B7｜Em → B7`
- **配器清單**：篠笛感長笛（Flute）、三味線（Shamisen）、古箏（Koto）、過載電吉他（Overdrive Guitar）、彈撥八度電貝斯（Pick Bass）、弦樂群（Strings）、管樂組（Brass Section 切分重音）、太鼓（Taiko）、熱血行進鼓組（Marching Snare / Kick / Crash）
- **遊戲觸發場景**：迷宮探索一般戰鬥、中頭目遭遇戰、史萊姆一族疾走進軍。

### 4. 《神曲・萬靈共鳴》（`04_divine_anthem_resonance.mp3`）
- **調式與音階**：D 小調（和聲小調 `C#` ＋都節 `Eb` ＋史詩五聲英雄音型）
- **速度與長度**：BPM 136｜34 小節｜約 64.42 秒
- **和弦進行**：
  - Intro（大將降臨）：`Dm → Bb → Gm → A7`
  - 主歌 A：`Dm → C → Bb → A7｜Dm → F → Gm → A7`
  - 橋段 B（宿命對峙）：`Bb → C → Am → Dm｜Gm → Dm → E7 → A7`
  - 神曲副歌 C：`Dm → Bb → C → F｜Gm → Dm → Bb → A7｜Dm → A7`
  - 循環尾奏：全體齊奏下行樂句 `Bb → C → A7 → Dm`
- **配器清單**：二胡領奏（Fiddle + 滑音抖音）、尺八（Shakuhachi）、古箏高速輪指（Koto Tremolo）、破音電吉他（Distortion Guitar）、史詩八度鋼琴（Grand Piano）、滿編弦樂（Strings）、交響銅管（Brass Section）、史詩合唱（Choir Aahs）、搖滾貝斯、重型搖滾鼓組、大太鼓（Grand Taiko）、定音鼓（Timpani）
- **遊戲觸發場景**：枯櫻咒王・夜冥最終決戰、各神話迷宮守護神獸 Boss 戰、宿命高潮過場。

### 5. 《花落猶存》（`05_petals_still_remain.mp3`）
- **調式與音階**：G 大調五聲暖色（`G - A - B - D - E`）溫柔轉調至關係小調 E 小調，再回歸 G 大調釋懷作結
- **速度與長度**：BPM 68｜16 小節｜約 64.03 秒
- **和弦進行**：
  - Intro：`Gmaj9 → Em9`
  - 主歌 A（G 大調）：`Gadd9 → D → Em → Bm → Cadd9 → Dsus4 → D`
  - 副歌 B（E 小調催淚轉折）：`Cmaj7 → D6 → Bm7 → Em7 → Am7 → D7sus4 → D7`
  - 循環尾奏：`Cmaj9 → Gmaj9`
- **配器清單**：柔和鋼琴（Grand Piano）、八音盒（Music Box）、鋼片琴（Celesta）、獨奏長笛（Solo Flute）、獨奏小提琴（Solo Violin 雙聲部和聲）、慢板弦樂（Slow Strings）、溫暖大提琴（Cello）
- **遊戲觸發場景**：史萊姆族人臨終遺言、歷代族譜回顧、原初櫻神・萬華真結局跑馬燈。

---

## 四、檔案清單與原創聲明
- 編曲與渲染腳本：`compose_ost.py`
- 5 首多軌 MIDI 原檔：`01_unquestionable_melancholy.mid` ～ `05_petals_still_remain.mid`
- 5 首母帶完成 MP3：`01_unquestionable_melancholy.mp3` ～ `05_petals_still_remain.mp3`
- **原創聲明**：本專輯所有旋律、和聲、對位與編曲結構皆為專案內部原創生成，未使用任何受版權保護之旋律片段或商業錄音取樣，可安心用於《帶著我的DNA前進吧》開發、展示與發行。
