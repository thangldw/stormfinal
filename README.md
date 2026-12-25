# Stormfinal

[English](#english) · [Tiếng Việt](#tiếng-việt) · [日本語](#日本語)

**[Play in your browser](https://thangldw.github.io/stormfinal/)**. Free, nothing to install, no account.

![Final approach to Haneda at sunset, seen from the captain's seat](docs/images/cockpit.jpg)

## English

Fly the hardest minutes of an airline flight by hand: takeoff and landing. You are in an A350-1000 at Tokyo Haneda, Hanoi Nội Bài or Đà Nẵng, over scenery built from satellite images, aerial photos and map data.

- **30 scored missions**, from a calm first landing to a night storm with no ILS. Crosswind, windshear, snow and engine failures come on the way.
- **A tower with its own plans.** Each flight gets different headings to final, and other traffic may send you around.
- **Full circuits and city-to-city trips.** Trips skip the cruise and end in other weather.
- **Free flight in any weather.** Pick a sky with one press or mix your own.
- **A daily challenge, a storm ladder and challenge links.** A friend can fly your exact flight against your ghost.
- **A look back at every landing**: your path against the ideal one, one thing to fix next, and pictures or clips to keep.

Three levels of help take you from every step prompted to flying alone. The game speaks English, Vietnamese and Japanese.

| | |
|---|---|
| ![The airliner climbing over Da Nang at dawn](docs/images/aircraft.jpg) | ![Night approach to Da Nang, with the Dragon Bridge lit on the right](docs/images/night.jpg) |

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

A current version of Chrome, Edge, Firefox or Safari with WebGL 2. The graphics adjust to your computer, and the flight itself is equally hard on every machine. After the first visit the browser stores the whole game (about 40 MB), so it also works offline.

### Privacy

Your progress stays on your device. The published game sends anonymous counts to [Umami](https://umami.is): visits, which flights start, how they end, and clicks on the support links. There are no cookies and no player id. Umami also sees the browser, screen size, language and country, as any web server does. Nothing is sent if your browser asks not to be tracked, or if you turn off *Send anonymous play counts* under *Controls*. The code is in [`src/metrics.js`](src/metrics.js).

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
| `src/data` | Aircraft, runways, missions, weather. Aircraft numbers are marked as sourced or game value |
| `src/render` | The 3D world, aircraft and flight deck |
| `src/ui` | Menus and texts; a test keeps the three languages complete |
| `scripts/scenery` | Python scripts that download the open data and build `public/scenery` |

How it stays smooth: [`quality.js`](src/render/quality.js) measures frame times and moves between eight levels of detail, [`gradual.js`](src/render/gradual.js) builds scenery in slices of about 4 ms, and [`photos.js`](src/render/photos.js) decodes photos in a Web Worker.

### Support and feedback

[Report a problem](https://github.com/thangldw/stormfinal/issues); if the game stutters, add the name of your graphics chip. If you enjoy the game, you can [buy me a coffee on Ko-fi](https://ko-fi.com/thangldw) or [sponsor me on GitHub](https://github.com/sponsors/thangldw). Nothing in the game is locked behind paying.

### License

The code is under the [Apache License 2.0](LICENSE). The scenery has other terms: it contains modified Copernicus Sentinel data, aerial photos from the Geospatial Information Authority of Japan, and data from OpenStreetMap contributors and the Overture Maps Foundation. The full list is in [NOTICE](NOTICE).

For entertainment only: not for flight training or navigation, and not affiliated with Airbus or any airline.

## Tiếng Việt

**[Chơi ngay trên trình duyệt](https://thangldw.github.io/stormfinal/)**. Miễn phí, không cần cài đặt hay tài khoản.

Bạn tự tay lái những phút khó nhất của một chuyến bay: cất cánh và hạ cánh. Máy bay là chiếc A350-1000, ở Haneda, Nội Bài hoặc Đà Nẵng, trên cảnh dựng từ ảnh vệ tinh, ảnh hàng không và dữ liệu bản đồ.

- **30 nhiệm vụ chấm điểm**, từ lần hạ cánh đầu tiên lúc lặng gió đến đêm bão không có ILS. Dọc đường có gió ngang, windshear, tuyết và hỏng động cơ.
- **Đài kiểm soát có kế hoạch riêng.** Mỗi chuyến được dẫn vào theo hướng khác nhau, và có lúc phải bay lại vì máy bay khác.
- **Bay trọn vòng và bay giữa các thành phố.** Chuyến liên thành phố bỏ qua đoạn bay bằng và hạ cánh trong thời tiết khác.
- **Bay tự do trong mọi thời tiết.** Chọn nhanh bằng một nút hoặc tự ghép.
- **Thử thách hằng ngày, leo bão và link thách đấu**, để bạn bè bay lại đúng chuyến của bạn.
- **Xem lại từng lần hạ cánh**: đường bay so với đường chuẩn, một điều nên sửa, và ảnh hoặc clip để lưu.

Có ba mức trợ giúp, từ nhắc từng bước đến tự bay hoàn toàn. Chơi bằng bàn phím, tay cầm hoặc điện thoại xoay ngang. Đồ họa tự chỉnh theo máy. Sau lần mở đầu tiên, game chơi được cả khi mất mạng.

**Riêng tư:** tiến trình chơi chỉ lưu trên máy bạn. Game gửi số liệu ẩn danh qua Umami: lượt mở, chuyến nào được bay, kết thúc ra sao và lượt bấm ủng hộ. Không dùng cookie, không định danh người chơi. Bạn có thể tắt trong mục *Cách điều khiển* ở menu.

**Ủng hộ:** nếu bạn thấy vui, hãy [mời tôi ly cà phê qua Ko-fi](https://ko-fi.com/thangldw), hoặc bấm hình ly cà phê trong game để lấy mã QR ngân hàng. Gặp lỗi thì [báo ở đây](https://github.com/thangldw/stormfinal/issues).

Game giải trí, không dùng để huấn luyện bay và không liên kết với Airbus hay hãng bay nào.

## 日本語

**[ブラウザですぐに遊ぶ](https://thangldw.github.io/stormfinal/)**。無料で、インストールもアカウントも不要です。

旅客機のフライトでいちばん難しい離陸と着陸を、自分の手で操縦するゲームです。機体は A350-1000。衛星写真、空中写真、地図データから作った羽田、ノイバイ、ダナンの風景の中を飛びます。

- **採点付きの30ミッション**：無風の初着陸から、ILS が使えない嵐の夜まで。横風、ウインドシア、雪、エンジン故障もあります。
- **状況で変わる管制**：最終進入までの針路は毎回変わり、ほかの飛行機のために復行を指示されることもあります。
- **場周飛行と都市間の飛行**：都市間の便は巡航を省略し、天気の違う空港に着陸します。
- **自由飛行**：天気はボタン一つで選ぶことも、自分で組み合わせることもできます。
- **デイリーチャレンジ、嵐のはしご、チャレンジリンク**：友だちに同じ便を送り、記録に挑んでもらえます。
- **着陸の振り返り**：理想の経路との差と次の課題を示します。写真や動画も保存できます。

補助は3段階。キーボード、ゲームパッド、横向きのスマートフォンで遊べます。画質は機器に合わせて自動で調整され、一度開けばオフラインでも遊べます。

**プライバシー**：進行状況は端末内にのみ保存されます。匿名の利用回数（訪問、始めた便とその結果、応援リンクのクリック）を Umami に送ります。Cookie やプレイヤーの識別子は使いません。メニューの「操作方法」でオフにできます。

**応援**：楽しんでいただけたら、[Ko-fi でコーヒー1杯の応援](https://ko-fi.com/thangldw)をお願いします。不具合は[こちら](https://github.com/thangldw/stormfinal/issues)へお知らせください。

娯楽用のゲームです。飛行訓練には使用できません。Airbus および航空会社とは関係ありません。
