# Stormfinal

[English](#english) · [Tiếng Việt](#tiếng-việt) · [日本語](#日本語) · [Donate](#support-the-game)

**[Play in your browser](https://thangldw.github.io/stormfinal/)**. Free, nothing to install, no account.

![Final approach to Haneda at sunset, seen from the captain's seat](docs/images/cockpit.jpg)

## English

Stormfinal is a browser simulation of the hardest minutes of an airline flight: takeoff and landing. You fly an A350-1000 by hand at Tokyo Haneda, Hanoi Nội Bài and Đà Nẵng, over scenery built from satellite images, aerial photos and map data.

### What you can fly

- **21 scored missions**, from a calm first landing to a night storm with no ILS. Stars raise your rank and open harder flights.
- **Crosswind, windshear, low cloud, wet runways and engine failures.** Some flights end best with a go-around or a rejected takeoff.
- **Storm ladder**: land again and again while the weather gets worse.
- **Daily challenge**: the same flight for everyone, every day.
- **Challenge links**: send a friend your exact flight, with your ghost to beat.
- **Free flight** at any of the three airports, by day or night, in clear skies or rain.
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

The published game sends anonymous counts to [Umami](https://umami.is): visits, which flights start, how they end, and clicks on the support links. It uses no cookies and no player id. Umami also sees the browser, screen size, language and country, as any web server does. Nothing is sent if your browser asks not to be tracked, or if you turn off *Send anonymous play counts* under *Controls*. The code is in [`src/metrics.js`](src/metrics.js).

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

- **21 nhiệm vụ chấm điểm**, từ lần hạ cánh đầu tiên lúc lặng gió đến đêm bão không có ILS.
- **Gió ngang, windshear, mây thấp, đường ướt, hỏng động cơ.** Có chuyến phải biết bay lại hoặc dừng cất cánh đúng lúc.
- **Leo bão, thử thách hằng ngày**, và link thách đấu để bạn bè bay lại đúng chuyến của bạn.
- **Bay tự do, xem lại chuyến bay**, lưu ảnh và clip lúc chạm đất.

Có ba mức trợ giúp cho người mới đến người đã quen. Chơi bằng bàn phím, tay cầm hoặc điện thoại xoay ngang. Đồ họa tự điều chỉnh theo máy. Sau lần mở đầu tiên, game chơi được cả khi mất mạng.

Game gửi số liệu ẩn danh qua Umami: lượt mở, chuyến nào được bay, kết thúc ra sao và lượt bấm ủng hộ. Không dùng cookie, không định danh người chơi. Bạn có thể tắt trong mục *Cách điều khiển* ở menu.

### Ủng hộ Stormfinal

Game miễn phí, không quảng cáo và không có gì phải trả tiền để mở. Nếu bạn thấy vui, một khoản ủng hộ sẽ giúp tôi làm tiếp, chẳng hạn thêm sân bay mới.

- [Ủng hộ qua Ko-fi](https://ko-fi.com/thangldw), một lần hoặc hằng tháng.
- [Tài trợ trên GitHub](https://github.com/sponsors/thangldw).

Game giải trí, không dùng để huấn luyện bay và không liên kết với Airbus hay hãng bay nào.

## 日本語

**[ブラウザですぐに遊ぶ](https://thangldw.github.io/stormfinal/)**。無料で、インストールもアカウントも不要です。

Stormfinal は、旅客機の離陸と着陸のシミュレーションゲームです。衛星写真、空中写真、地図データから作った羽田、ノイバイ、ダナンの風景の中で、A350-1000 を自分の手で操縦します。

- **採点付きの21ミッション**：無風の初着陸から、ILS が使えない嵐の夜まで。
- **横風、ウインドシア、低い雲、濡れた滑走路、エンジン故障**：復行や離陸中止の判断も試されます。
- **嵐のはしご、デイリーチャレンジ**、同じ便を友だちに送れるチャレンジリンク。
- **自由飛行、リプレイ**、接地の瞬間の写真と動画。

補助は3段階。キーボード、ゲームパッド、横向きのスマートフォンで遊べます。画質は機器に合わせて自動で調整され、一度開けばオフラインでも遊べます。

ゲームは匿名の利用回数（訪問、始めた便とその結果、応援リンクのクリック）を Umami に送ります。Cookie やプレイヤーの識別子は使いません。メニューの「操作方法」でオフにできます。

### 開発を支援する

ゲームは無料で、広告も有料要素もありません。気に入っていただけたら、ご支援は新しい空港の追加など今後の開発に役立ちます。

- [Ko-fi で支援する](https://ko-fi.com/thangldw)（1回または毎月）
- [GitHub Sponsors で支援する](https://github.com/sponsors/thangldw)

娯楽用のゲームです。飛行訓練には使用できません。Airbus および航空会社とは関係ありません。
