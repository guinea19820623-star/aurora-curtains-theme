# Claude Desktop 極光外觀 · Aurora Curtains Theme

<img src="docs/preview.gif" alt="滿天星斗裡的極光光簾：七彩極光爆發舞動，接著換成紫藍、綠、深紅，再回到七彩" width="800">

替 Claude Desktop 的 Code 分頁鋪上一片極光夜空。光簾從高空垂下，下緣最亮，裡面一條條光柱高低不一，整片慢慢漂移、摺疊；每隔幾分鐘來一次「爆發」，極光變亮、舞得更快，下緣浮出粉紫色的邊。滑鼠劃過天空會輕輕撥動它，按一下會有一圈光沿著光簾擴散。輸入框上方的按鈕可以換四種極光，介面的顏色也會跟著換。極光的顏色會透過對話區的毛玻璃滲出來，被擋住的地方也看得到它在舞動。

A night of aurora for the Claude Desktop Code tab. Curtains of light hang from high in the sky, brightest at their lower edge and split into rays of different heights; they drift and fold, and every few minutes a substorm makes them flare up, dance faster and show a pink fringe. The pointer stirs them as it passes, and a press sends a ring of light out through them. Buttons above the prompt switch between four kinds of aurora, and the app's own colors follow. The aurora's color shows through the frosted panels, so it keeps dancing even behind the conversation.

這是社群作品，與 Anthropic 無關。This is a community project, not affiliated with Anthropic.

<img src="docs/palettes.png" alt="四種極光：左上紫藍、右上綠、左下深紅、右下七彩" width="800">

| 極光 Aurora | 樣子 What it looks like |
| --- | --- |
| Green | 最常見的綠色極光，上緣淡成暗紅。The common green aurora (oxygen), fading to dark red at the top. |
| Violet | 夢幻的青藍、紫、粉紅。Dreamy cyan, blue, violet and pink. |
| Crimson | 罕見的深紅色極光。The rare deep-red aurora. |
| Rainbow | 強烈磁暴時才看得到的七彩極光：低處綠黃、高處粉紅，顏色會隨天空的位置和時間慢慢流轉。The rainbow aurora of great storms: green and yellow low, pink high, its colors turning slowly across the sky and over time. |

## 安裝 Install

在終端機的 Claude Code 提示列輸入 (at the prompt of a Claude Code terminal session):

```
/plugin marketplace add guinea19820623-star/aurora-curtains-theme
/plugin install aurora-curtains-theme@aurora-curtains-theme
```

從一般的命令列 (from a shell):

```
claude plugin install aurora-curtains-theme --marketplace guinea19820623-star/aurora-curtains-theme
```

在 Claude Desktop 裡 (in the desktop app): 點提示框旁的 **+** → **Plugins** → **Add marketplace**，輸入 `guinea19820623-star/aurora-curtains-theme`，再按 **Add plugin**。

這個外觀只有深色版。同一個對話一次只會有一個主題，最後套用的那個為準；要換成別的主題，請到 **+ → Plugins** 把不用的主題外掛關掉，再開新對話。The theme is dark only. One theme stands per session, the last one set; to switch, turn the other theme plugin off and open a new session.

## 按鈕 Buttons

| 按鈕 Button | 作用 What it does | 指令 Command |
| --- | --- | --- |
| Green / Violet / Crimson / Rainbow | 換成那種極光，顏色慢慢交融過去，介面顏色跟著換；選過的會記住，下次開啟還是它。Fades to that aurora; the app's colors follow, and the choice is remembered for the next session. | `/aurora-green` `/aurora-violet` `/aurora-crimson` `/aurora-rainbow` |
| Dance（最右邊 far right） | 讓極光立刻爆發、舞動一陣子。Starts a substorm now. | `/aurora-dance` |

按鈕只在這個外觀是目前的主題時出現，換成別的主題就收起來；外掛不會清除或改動別人的主題，也不連網路。The buttons show only while this theme stands; the plugin never clears or changes another theme and makes no network calls.

## 怎麼畫的 How it is drawn

- 極光在 GPU 上即時算出來（`hooks/aurora.ts`，用 Claude Code 的 shader 語言寫）。從地面往上看，每個像素是一條視線；天上有三片光簾，各是一片薄薄的光幕，下緣銳利、隨著緩慢的摺痕在地面上方蜿蜒。視線往上穿過光簾的每一層高度，穿過光幕的地方就把光加上去，所以側面對著你的摺痕自然比較亮，近的光簾高大、遠的低低地貼著地平線。光幕再切成一條條高低不同的光柱；顏色照真實極光由下緣往上變化（綠色是氧原子的 557.7 nm，高處的暗紅是 630 nm，爆發時下緣的粉紫來自氮）。The aurora is computed live on the GPU (`hooks/aurora.ts`, in Claude Code's shader language). Each pixel is a sight line going up from the ground; three curtains stand in the sky, each a thin sheet with a sharp lower edge that wanders in slow folds. The sight line is followed up through the curtains' heights and gathers light wherever it passes through a sheet, so folds seen edge on glow brighter, and a near curtain stands tall while a far one sits low on the horizon. The light is split into rays of different heights, and its color runs from the lower edge up as real aurora does (oxygen's green at 557.7 nm, its dark red at 630 nm higher up, and nitrogen's pink fringe in a substorm).
- 極光只流動、不閃爍，符合 app 對閃爍的限制。弱的顯示卡也跑得動（`claude plugin validate` 報告「runs on any GPU」）。The aurora flows and never flashes, within the app's limit on flashing, and it runs on any GPU (`claude plugin validate` reports "runs on any GPU").
- 手機、開了「減少動態效果」、或顯示卡跑不動的時候，會顯示同一片極光的靜態圖（`hooks/still.js`，由 shader 的第一格算出，純向量）。On phones, with reduced motion on, or where the GPU cannot keep up, a still of the same sky shows instead (`hooks/still.js`, computed from the shader's first frame, pure vector).
- 產生靜態圖、預覽圖的程式在 `tools/`，說明在 [tools/README.md](tools/README.md)。The scripts that make the stills and the preview are in `tools/`; see [tools/README.md](tools/README.md).

## 授權 License

MIT，詳見 [LICENSE](LICENSE)。畫面全部由程式算出，沒有使用任何照片、字型或音樂。MIT; see [LICENSE](LICENSE). Every picture is computed by the code; no photo, font or music is used.
