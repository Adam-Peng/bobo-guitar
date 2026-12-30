# 拨拨吉他 · 网页版

App 的 1:1 网页版：不用安装，刷新页面就是最新内容。普通 JavaScript，没有框架，也不用编译。先做英文版：默认英文，中文在家长页的设置里；桌面上的名字是 Bobo Guitar。

    python3 Tools/serve.py        # 然后打开 http://localhost:5190

正式网址：https://adam-peng.github.io/bobo-guitar/ （GitHub Pages，`main` 分支）。`web/` 本身就是那个仓库；改完后 `git add -A && git commit && git push`，一分钟左右生效，刷新就是新的。`test/` 不上传，只在本机。麦克风只在 `https://` 或 `localhost` 下可用。

| 想改什么 | 改哪里 |
| --- | --- |
| 歌曲、课程 | App 里的 `Core/Songs.swift`、`Core/Course.swift`，再运行 `python3 Tools/web_data.py` |
| 只在网页版的歌 | `js/more-songs.js`（写法和 `Songs.swift` 一样；和弦写在歌里的 `parts`，或 `js/band.js` 的 `PARTS`），封面在 `js/art.js`。只放老歌和自己写的歌；真歌手的歌有版权，靠「加一首歌」由家里自己导入 |
| 四个难度 | `js/levels.js`：从旋律和和弦自动编出入门、中级、高级、专业四档，新歌也自动有。`songOf('rain.3')` 是第三档；和歌本里一样的那一档沿用原来的名字和星星 |
| 加一首歌 | `js/import.js` 读 MIDI、MusicXML、.mxl：挑旋律、移到第一把位、分段、配和弦；页面是 `js/add-page.js`。歌存在 `store.saved.songs`，删掉的记成 0，备份合并时不会复活 |
| 拨拨的录音 | `python3 Tools/voice/import.py <wav 文件夹>`，同时放进 app 和网页 |
| 调音 | `js/tuning.js`（只在网页版；慢而准的测法和「准不准」的判断） |
| 用吉他翻页 | `js/signals.js` 听（空弦、敲两下），`js/remote.js` 找到对应的按钮；按钮上写 `pluck: 1`、`knock: true` 就有小标记，也能被弹到 |
| 听音 | `js/ear.js`（单音和 `GuitarEar.swift` 同一套；和弦、`follow` 跟拍是网页版独有的听法） |
| 弹奏规则 | `js/session.js` |
| 和乐队一起弹 | `js/band.js` 编曲并当场合成伴奏（没有录音文件）；`js/cancel.js` 从麦克风里减掉喇叭放出来的伴奏，`js/ear.js` 的 `against` 再判断剩下的是孩子弹的还是乐队的；画面是 `js/stage.js` 的 `drawNight` |
| 画面 | `js/neck.js` 指板，`js/stage.js` 弹奏，`js/home.js` 地图，`js/art.js` 图画，`style.css` 样式 |
| 拨拨的装扮 | `js/hats.js`（要几颗星、怎么画），衣橱页在 `js/wardrobe.js` |
| 弹完以后 | `js/lesson.js` 的 `results`：最该做的那件事是红色大按钮，弹 1 弦就是它；「难的那段」来自 `session.hardest` |
| 曲库的先后 | `js/songs-page.js`；`js/known.js` 算出孩子学过哪些音 |

## 更新怎样到达装好的 app

- 只要提交并推送，不用做别的：提交时 `stamp.py` 自动写好 `files.json`（每个文件的指纹）。重新克隆仓库后要先运行一次 `python3 stamp.py --hook`。
- 联网打开时直接就是新版。从后台切回来时会去问有没有新版（`js/update.js`）：在地图上马上换；正在弹就等回到地图再换；离开超过十分钟，弹到一半也换，停在「欢迎回来」，进度不丢。
- 新版先整套下载、核对指纹，齐了才换（`sw.js`），不会新旧各一半；没下完或断网就继续用旧版。只下载变了的文件，录音也一样。

## 数据、离线、安装

- 没有后端。进度只在本机，存两份：localStorage（每次改动立刻写）和 IndexedDB（随后写）。读回来时只往多的方向合并，丢一份、旧备份、同时开两个标签页都不会让进度变少；只有「清除进度」会真的清掉。
- `store.place` 记住上次的页面；课程和歌曲连第几步、第几个音都记住。要听琴的页面先出现「欢迎回来」，点一下再继续，因为浏览器要点过才给声音和麦克风。
- 装到桌面后全屏打开，断网能用（`manifest.webmanifest`、`sw.js`）。只有放在自己的 https 网址上才行，Claude artifact 里不行。
- iPad 上桌面图标和 Safari 各存各的进度；Safari 会清掉七天没打开的网站的数据，所以要从桌面图标打开。换设备用「备份进度」。

## 检查

- `test/compare.sh`：同样的声音放给 app 和网页两只耳朵，逐个比较回答。单音要 100 % 一样；和弦不一样是对的（网页版听得更好）。
- `test/chords.sh`：采样吉他扫和弦，十种环境，一分钟内：按对、有根弦没扫到、少按一根手指、弹成别的和弦，扫得快慢不同。「blamed」（按对却被说某根手指没按好）要接近 0。`CHORDS=<文件夹>` 留住声音下次直接用，`GUITARS="synth clean jazz"` 换吉他，`EAR=<另一个 ear.js>` 比较两个版本。`test/chordtalk.js`：只有人说话时，不能当成和弦。
- `test/tuner.sh`：机器人照着调音器的提示拧弦，三种吉他、七种环境、1512 根弦，约一分钟。它只照屏幕上的话做，判准以后也一样。
- `test/rooms.sh`：采样吉他弹完所有歌，放在十种环境里听（噪声、嗡嗡声、回声、说话、离得远……），最重要的是「弹对却判错」要接近 0。可以只跑几种：`rooms.sh quiet talking`。
- `test/speech.js`：只有人说话时，不能当成在弹琴。
- 真页面里调音：在浏览器控制台运行 `(await import('/test/pegs.js')).start([-180, 90, -60, 140, -25, 40])`，约 50 秒后看 `window.pegs`：`over` 要是 true，`cents` 是每根弦真正还差多少，六个都该在 5 以内。离线测试漏掉过的毛病是在这里发现的。第三个数是「先故意拧反几次」，例如 `start([...], .004, 4)`：要说 Other way，转对以后就不能再说。
- 麦克风出各种问题时页面怎么说、怎么恢复：先点一下页面，再在控制台运行 `await (await import('/test/microphone.js')).microphone()`，约 13 秒。
- iPad 的 Safari：在模拟器里打开 `/test/ipad.html?do=ways,play,pegs`，点一下按钮，结果写在页面下方。改过 `js/audio.js` 就要跑：Safari 有自己的规矩（例如开麦克风之前必须先声明 `play-and-record`，否则报 InvalidStateError），Chrome 里测不出来。模拟器里没有真的麦克风声音，`/test/bare.html` 可以对照。
- `test/course.sh`：机器人在虚拟时钟上弹完全部课程和歌曲，约半分钟。
- `test/levels.sh`：四个难度，采样吉他。`SOUNDS=<文件夹>/nylon GRADES=2,3,4 EVERY=5 test/levels.sh take roll rollslips`；声音用 `test/notes.swift` 生成。`test/pairs.sh`：两根弦一起拨，少一根、按错一根。
- `test/import.js`（用 `jsc -m`）和浏览器里的 `/test/imports.html`：把歌本里的每首歌写成 MIDI / MusicXML / .mxl 再读回来，旋律、节奏、弱起要一样。
- `test/roll.sh`：跟着拍子弹、弹错就停（`{tempo, halt: true}`）。一个假想的孩子按自己的拍子弹完所有歌，不看有没有认出来，约半分钟：`roll` 全弹准，`lost`（弹对却停住）和 `blamed`（弹对却说错）要接近 0；`rollslips` 有弹错、拖拍、抢拍，`stuck` 要是 none。弹的时候喇叭不出节拍声：节拍声碰上还在响的弦，会被当成又弹了一次。
- `test/band.sh`：乐队从小喇叭里响，在客厅里绕一圈进麦克风，假想的孩子跟着弹。`band` 全弹对，`bandslips` 有弹错和漏弹，`bandsilent` 只听不弹，`bandknock` 停下来敲琴。`right ones not counted`（弹对没算）最重要，要在 1 % 上下；`imagined`（把鼓声当成敲琴）要是 0。全部歌约三分钟，`EVERY=5` 抽查；`LOUD=0.3,1,3` 是乐队比吉他响多少，`BEND=0.6` 是喇叭破音。改了 `ear.js`、`cancel.js`、`band.js`、`signals.js` 就要跑。
- 用吉他翻页（`js/signals.js` 听，`js/remote.js` 找按钮）：`SONGS=<声音文件夹> ./test/signals.sh`，约一分半：空弦、敲两下要听得出来，弹歌、说话、拨拨自己的录音不能翻页。`VOICE=1` 只测「拨拨说话时弹弦」。
- 浏览器打开 `/test/hands.html`，点一下 Start：十二个孩子只用吉他走完课程、歌曲、跟乐队弹、难的那段、衣橱、游戏、调音，约 80 秒，看 `window.report`，`bad` 要是空的。iPad 的 Safari 用 `/test/ipad.html?do=hands`。
- 浏览器打开 `/test/robots.html`：八个页面同时把课程真的走一遍，约三分钟。`?only=cake&do=tempo` 只跑一首，`do=band` 跟乐队，`do=levels` 每首歌弹一档。
- 浏览器打开 `/test/fits.html`：六种屏幕、中英文、每一页，按钮有没有跑出屏幕或叠在一起，约四十秒；加了页面或按钮就要跑。
- 网址参数：`?robot` 自己弹，`?auto` 不等人，`?open=lesson:buns` 或 `?open=song:star:0.75`、`?open=song:city:band1` 直接打开，`?set=lefty,!voiceOn` 改设置，`?as=2` 不碰真正的进度，`?nosw` 不用离线缓存。
