# Stormfinal

[English](#english) · [Tiếng Việt](#tiếng-việt) · [日本語](#日本語) · [Donate](#support-the-game)

**[Play in your browser](https://thangldw.github.io/stormfinal/)**. Free, nothing to install, no account.

![Final approach to Haneda at sunset, seen from the captain's seat](docs/images/cockpit.jpg)

## English

Stormfinal is a browser simulation of the hardest minutes of an airline flight: takeoff and landing. You fly an A350-1000 by hand at Tokyo Haneda, Hanoi Nội Bài and Đà Nẵng, over scenery built from satellite images, aerial photos and map data.

### What you can fly

- **City to city**: take off from Hanoi, Đà Nẵng or Tokyo, skip the cruise and land at another airport in other weather.
- **A tower with its own plans**: other aircraft land and depart around you, so you may be sent around at 500 ft or asked to keep your speed up.
- **Full circuits**: take off, fly once around the airport at 1,500 ft and land again, about seven minutes in one flight.
- **Landings that turn in**: the tower leads you to final with different headings in every flight: a slight turn, a wide one, two turns, or straight in.
- **30 scored missions**, from a calm first landing to a night storm with no ILS, with snow and thunder on the way. Stars raise your rank and open harder flights.
- **Crosswind, windshear, low cloud, wet runways and engine failures.** Some flights end best with a go-around or a rejected takeoff.
- **Storm ladder**: land again and again while the weather gets worse.
- **Daily challenge**: the same flight for everyone, every day, with a leaderboard you can choose to join.
- **A look back at every landing**: your path against the ideal one, and the one thing to work on next.
- **Challenge links**: send a friend your exact flight, with your ghost to beat.
- **Free flight** at any of the three airports, at any time of day, with weather you mix yourself: sun, cloud or fog, rain or snow, wind up to a storm, and lightning.
- **Replays, pictures and clips** of your touchdown, plus a logbook you can export.

Three levels of help let you start with every step prompted and finish with nobody helping you. The game speaks English, Vietnamese and Japanese.

| | |
|---|---|
| ![The airliner climbing over Da Nang at dawn](docs/images/aircraft.jpg) | ![Night approach to Da Nang, with the Dragon Bridge lit on the right](docs/images/night.jpg) |
| Over Đà Nẵng at dawn | Night approach, with the Dragon Bridge on the right |

![The mission menu, with the aircraft lined up at Da Nang at dusk](docs/images/menu.jpg)

### Controls

| Action | Keyboard | Gamepad |
|---|---|---|
| Nose up / down, bank | Arrow keys | Left stick |
| Rudder | `Q` `E` | `LB` `RB` |
| Thrust up / down | `W` `S` | `RT` `LT` |
| Flaps out / in | `F` `V` | D-pad right / left |
| Gear | `G` | `Y` |
| Arm spoilers | `B` | `X` |
| Reverse | `R` | `A` |
| Brake | `Space` | `B` |
| Go around (TOGA) | `T` | `R3` |
| Look around | Drag the mouse | Right stick |
| Pause | `Esc` | `Start` |

On a phone, hold it sideways and use the on-screen controls.

### What you need

A current version of Chrome, Edge, Firefox or Safari with WebGL 2. The graphics adjust to your computer; you can also choose High, Medium or Light under *Controls* in the menu. After the first visit the browser stores the whole game (about 35 MB), so it also works without a network. Your progress stays on your device.

The published game sends anonymous counts to [Umami](https://umami.is): visits, which flights start, how they end, and clicks on the support links. It uses no cookies and no player id. The daily leaderboard sends nothing until you press *Send my score*; then it stores your display name, score, help level and touchdown rate for 30 days, and you can remove them at any time. Umami also sees the browser, screen size, language and country, as any web server does. Nothing is sent if your browser asks not to be tracked, or if you turn off *Send anonymous play counts* under *Controls*. The code is in [`src/metrics.js`](src/metrics.js).

### Smooth on modest computers

The flight model always runs at 120 steps per second. Only the picture changes with the computer, so a flight is equally hard on every machine.

**The graphics adjust themselves**

- **A first guess, then measurements.** The game guesses a level from the graphics chip, memory and CPU cores, then watches frame times in 1.5-second windows. It ignores the slowest 10% of frames, so one hitch does not count as a slow computer.
- **Eight steps, detail before sharpness.** Below about 49 frames per second it steps down, two steps at once below 35. It steps up only in a calm moment, and never back to a step that was too slow. The next visit starts from what worked.

| | High | Medium | Light |
|---|---|---|---|
| Sharpness (pixel ratio, at most) | 2 to 1.5 | 1.25 to 1 | 1 to 0.6 |
| Buildings away from the airport | 100% | 55% | 25%, bulkiest first |
| Building shadows (not on phones) | Yes | Yes | No |
| Aircraft shadow map | 2048 px | 1024 px | Off |
| Noise layers in the shaders | 5 | 4 | 3 |
| Cockpit screens | Normal rate | Normal rate | At most every second frame |

**Less to draw**

- **Instancing:** the buildings (up to about 70,000 at one airport), trees and parked aircraft are drawn in batches instead of one by one.
- **Culling by block:** buildings and trees are sorted into square blocks, and blocks outside the view are skipped. Distant trees use a simpler shape.
- **Cheap building shadows:** each building is flattened along the sunlight in the vertex shader, so the city needs no shadow map.

**No hitches while loading**

- **Small photos first:** each airport appears with about 1 MB of ground photos, and the sharp ones replace them later.
- **Work off the main thread:** a Web Worker downloads and decodes the photos. Shaders compile in the background where the browser supports it.
- **Work in small slices:** scenery is built in slices of about 4 ms per frame while you can see it, and photos go to the graphics card in strips of half a million pixels.
- **Ready before you fly:** the cockpit and sound are prepared while the menu is open, and the flight waits until the airport is in place.

The longest frame a player could see, before and after this loading work (1.6.0), measured on an Apple M3 Pro:

| | Before | After | Before, CPU slowed 4× | After, CPU slowed 4× |
|---|---|---|---|---|
| Switch to Haneda | 505 ms | 34 ms | 925 ms | 76 ms |
| Switch to Đà Nẵng | 262 ms | 36 ms | 913 ms | under 25 ms |
| Switch to Nội Bài | 250 ms | under 25 ms | 528 ms | 32 ms |
| Start a flight | 179 ms | under 25 ms | 374 ms | 38 ms |

The slowed columns use Chrome's CPU throttling, which does not slow the graphics chip. If the game stutters on your computer, please [report it](https://github.com/thangldw/stormfinal/issues) with the name of your graphics chip.

The code is in [`quality.js`](src/render/quality.js), [`gradual.js`](src/render/gradual.js), [`photos.js`](src/render/photos.js) and [`scenery.js`](src/render/scenery.js).

### Support the game

Stormfinal is free, with no ads and nothing to unlock by paying. If you enjoy it, a donation supports further work, such as new airports.

- [Donate on Ko-fi](https://ko-fi.com/thangldw), once or monthly.
- [Sponsor on GitHub](https://github.com/sponsors/thangldw).

Starring the repository, sharing a challenge link or [reporting a problem](https://github.com/thangldw/stormfinal/issues) helps too.

### For developers

Built with React, Three.js and Vite.

```sh
npm ci
npm run dev                    # play locally
npm test                       # flight model, controls, scoring, languages
npm run build && npm run smoke # fly the built game in Chrome, screenshots in work/
npm run smoke -- phone career  # only some of the browser checks
npm run release                # commit the build to the local gh-pages branch; pushing it publishes
```

| Folder | What it holds |
|---|---|
| `src/sim` | The flight model: plain JavaScript, 120 fixed steps per second, no DOM or Three.js |
| `src/rules` | Scoring, ranks and unlocks |
| `src/data` | Aircraft, runways, missions. Aircraft numbers are marked as sourced or game value |
| `src/render` | The 3D world, aircraft and flight deck |
| `src/ui` | Menus and texts; a test keeps the three languages complete |
| `scripts/scenery` | Python scripts that download the open data and build `public/scenery` |

### Credits and license

The code is under the [Apache License 2.0](LICENSE). The scenery has other terms: it contains modified Copernicus Sentinel data, aerial photos from the Geospatial Information Authority of Japan, and data from OpenStreetMap contributors and the Overture Maps Foundation. The full list is in [NOTICE](NOTICE).

For entertainment only: not for flight training or navigation, and not affiliated with Airbus or any airline.

## Tiếng Việt

**[Chơi ngay trên trình duyệt](https://thangldw.github.io/stormfinal/)**. Miễn phí, không cần cài đặt hay tài khoản.

Stormfinal mô phỏng những phút khó nhất của một chuyến bay: cất cánh và hạ cánh. Bạn tự tay lái chiếc A350-1000 ở Haneda, Nội Bài và Đà Nẵng, trên cảnh dựng từ ảnh vệ tinh, ảnh hàng không và dữ liệu bản đồ.

- **Bay trọn vòng**: cất cánh, bay một vòng quanh sân bay ở 1.500 ft rồi hạ cánh lại, khoảng bảy phút trong một chuyến.
- **Lượn vào hạ cánh**: đài đưa hướng bay khác nhau ở mỗi chuyến: lượn nhẹ, lượn rộng, lượn hai lần hoặc vào thẳng.
- **30 nhiệm vụ chấm điểm**, từ lần hạ cánh đầu tiên lúc lặng gió đến đêm bão không có ILS, có cả tuyết và giông.
- **Bay giữa các thành phố**: cất cánh ở Hà Nội, Đà Nẵng hoặc Tokyo, tua nhanh đoạn bay bằng rồi hạ cánh ở sân bay khác, thời tiết khác.
- **Đài có kế hoạch riêng**: quanh bạn có máy bay khác lên xuống, nên có lúc bạn phải bay lại ở 500 ft hoặc giữ tốc độ theo yêu cầu.
- **Phân tích sau khi hạ cánh**: đường bay của bạn so với đường chuẩn, và một điều nên sửa ở lần sau.
- **Bảng xếp hạng hằng ngày**, chỉ gửi điểm khi bạn bấm nút.
- **Gió ngang, windshear, mây thấp, đường ướt, hỏng động cơ.** Có chuyến phải biết bay lại hoặc dừng cất cánh đúng lúc.
- **Leo bão, thử thách hằng ngày**, và link thách đấu để bạn bè bay lại đúng chuyến của bạn.
- **Bay tự do với thời tiết tự ghép**: nắng, mây hoặc sương mù, mưa hoặc tuyết, gió đến cấp bão, kèm sấm chớp.
- **Xem lại chuyến bay**, lưu ảnh và clip lúc chạm đất.

Có ba mức trợ giúp cho người mới đến người đã quen. Chơi bằng bàn phím, tay cầm hoặc điện thoại xoay ngang. Đồ họa tự điều chỉnh theo máy. Sau lần mở đầu tiên, game chơi được cả khi mất mạng.

Game gửi số liệu ẩn danh qua Umami: lượt mở, chuyến nào được bay, kết thúc ra sao và lượt bấm ủng hộ. Không dùng cookie, không định danh người chơi. Bảng xếp hạng chỉ nhận tên hiển thị và điểm khi bạn bấm *Gửi điểm*, giữ 30 ngày, và bạn xóa được bất cứ lúc nào. Bạn có thể tắt trong mục *Cách điều khiển* ở menu.

### Chạy mượt trên máy yếu

Mô hình bay luôn chạy 120 bước mỗi giây. Máy yếu chỉ giảm phần hình, nên độ khó ở máy nào cũng như nhau.

- **Tự chỉnh đồ họa:** game đoán mức ban đầu theo card đồ họa, bộ nhớ và số nhân CPU, rồi đo thời gian khung hình. Dưới khoảng 49 hình/giây thì giảm một nấc: bớt chi tiết trước, giảm độ nét sau. Có tám nấc, và lần mở sau dùng lại nấc đã chạy ổn.
- **Vẽ ít hơn:** nhà (khoảng 70.000 khối mỗi sân bay), cây và máy bay đỗ được vẽ theo lô. Khu nhà và rừng cây nằm ngoài tầm nhìn thì bỏ qua. Bóng nhà được tính ngay trong shader, không cần shadow map cho cả thành phố.
- **Không khựng khi tải cảnh:** ảnh nhẹ (khoảng 1 MB mỗi sân bay) hiện trước, ảnh nét thay vào sau. Ảnh được giải nén trong Web Worker. Phần dựng cảnh chia thành từng lát khoảng 4 ms mỗi khung hình.

Trên Apple M3 Pro với CPU bị làm chậm 4 lần, khung hình trễ nhất khi sang Haneda giảm từ 925 ms còn 76 ms. Chi tiết và bảng số đo nằm ở [phần tiếng Anh](#smooth-on-modest-computers).

### Ủng hộ Stormfinal

Game miễn phí, không quảng cáo và không có gì phải trả tiền để mở. Nếu bạn thấy vui, một khoản ủng hộ sẽ giúp tôi làm tiếp, chẳng hạn thêm sân bay mới.

- [Ủng hộ qua Ko-fi](https://ko-fi.com/thangldw), một lần hoặc hằng tháng.
- [Tài trợ trên GitHub](https://github.com/sponsors/thangldw).

Game giải trí, không dùng để huấn luyện bay và không liên kết với Airbus hay hãng bay nào.

## 日本語

**[ブラウザですぐに遊ぶ](https://thangldw.github.io/stormfinal/)**。無料で、インストールもアカウントも不要です。

Stormfinal は、旅客機の離陸と着陸のシミュレーションゲームです。衛星写真、空中写真、地図データから作った羽田、ノイバイ、ダナンの風景の中で、A350-1000 を自分の手で操縦します。

- **場周飛行**：離陸して1,500 ftで空港を一周し、同じ滑走路へ着陸。約7分のフライトです。
- **旋回して最終進入へ**：管制の指示する針路は毎回変わります。浅い旋回、大きな旋回、2回の旋回、または直線進入です。
- **採点付きの24ミッション**：無風の初着陸から、ILS が使えない嵐の夜まで。
- **横風、ウインドシア、低い雲、濡れた滑走路、エンジン故障**：復行や離陸中止の判断も試されます。
- **嵐のはしご、デイリーチャレンジ**、同じ便を友だちに送れるチャレンジリンク。
- **都市間の飛行**：ハノイ、ダナン、東京を離陸し、巡航を省略して、天気の違う別の空港に着陸します。
- **状況で変わる管制**：ほかの飛行機も離着陸するため、復行や速度維持を指示されることがあります。
- **着陸の振り返り**：理想の経路との差と、次の課題を一つ示します。
- **今日のランキング**：ボタンを押したときだけスコアを送ります。
- **天気を自由に組み合わせる自由飛行**：晴れ、くもり、霧、雨、雪、嵐の風、雷。
- **リプレイ**、接地の瞬間の写真と動画。

補助は3段階。キーボード、ゲームパッド、横向きのスマートフォンで遊べます。画質は機器に合わせて自動で調整され、一度開けばオフラインでも遊べます。

ゲームは匿名の利用回数（訪問、始めた便とその結果、応援リンクのクリック）を Umami に送ります。Cookie やプレイヤーの識別子は使いません。メニューの「操作方法」でオフにできます。

### 性能の低いパソコンでも滑らかに

飛行モデルは常に毎秒120ステップで動きます。機器に合わせて変わるのは画質だけなので、難しさは同じです。

- **画質の自動調整**：GPU、メモリ、CPU から最初の画質を推定し、その後はフレーム時間を測って8段階で調整します。細部を先に減らし、解像度は最後に下げます。
- **描画量の削減**：建物（空港ごとに約7万棟）、木、駐機中の機体はまとめて描画し、視界の外の区画は描きません。
- **読み込み中の引っかかりを防止**：軽い写真（空港ごとに約1 MB）を先に表示し、後から高精細な写真に置き換えます。写真の展開は Web Worker で行い、風景は1フレームに約4 ms ずつ組み立てます。

詳しい説明と測定結果は[英語版](#smooth-on-modest-computers)にあります。

### 開発を支援する

ゲームは無料で、広告も有料要素もありません。気に入っていただけたら、ご支援は新しい空港の追加など今後の開発に役立ちます。

- [Ko-fi で支援する](https://ko-fi.com/thangldw)（1回または毎月）
- [GitHub Sponsors で支援する](https://github.com/sponsors/thangldw)

娯楽用のゲームです。飛行訓練には使用できません。Airbus および航空会社とは関係ありません。
