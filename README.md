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

A current version of Chrome, Edge, Firefox or Safari with WebGL 2. The graphics adjust to your computer ([how](#performance)). After the first visit the browser stores the whole game (about 40 MB), so it also works offline.

### Privacy

Your progress stays on your device. The published game sends anonymous counts to [Umami](https://umami.is): visits, which flights start, how they end, and clicks on the support links. There are no cookies and no player id. Umami also sees the browser, screen size, language and country, as any web server does. Nothing is sent if your browser asks not to be tracked, or if you turn off *Send anonymous play counts* under *Controls*. The code is in [`src/metrics.js`](src/metrics.js).

### Performance

An airport here has about 70,000 buildings, ground photos up to 4096 px wide and a working flight deck, and it all has to run in a browser tab. Three rules shape the work:

- **The flight never changes, only the picture.** The flight model runs at a fixed 120 steps per second, apart from the drawing. A slow computer gets a simpler picture, not an easier or harder flight.
- **Smooth comes before sharp.** Detail that is hard to notice in flight goes first, and resolution goes last.
- **No picture waits for a long job.** Loading is cut into small pieces, or done outside the main thread.

#### The graphics adjust themselves

1. **First guess.** On the first visit the game picks a level from the graphics chip, memory and CPU cores. After that it starts from the level that worked last time.
2. **Measuring.** It averages frame times over 1.5-second windows and leaves out the slowest 10%, so one hitch from another program does not count as a slow computer.
3. **Stepping down.** Below about 49 frames per second it goes down one of eight steps, or two at once below 35.
4. **Stepping up.** It goes back up only after about four smooth seconds on the menu or result screen, never in flight, and never to a step that was already too slow. This stops it from flickering between two levels.
5. **Knowing when to stop.** If simpler pictures bring no gain, the limit is somewhere else, such as a 30 Hz power saver. The game then gives the better picture back.

You can also fix the level under *Controls* in the menu.

| | High | Medium | Light |
|---|---|---|---|
| Sharpness (pixel ratio, at most) | 2 to 1.5 | 1.25 to 1 | 1 to 0.6 |
| Buildings away from the airport | 100% | 55% | 25%, bulkiest first |
| Building shadows (not on phones) | Yes | Yes | No |
| Trees | 100% | 100% | 60% |
| Ground photos, at most | Full size | Full size | 2048 px |
| Aircraft shadow map | 2048 px | 1024 px | Off |
| Noise layers in the shaders | 5 | 4 | 3 |
| Cockpit screens | Normal rate | Normal rate | At most every second frame |

Phones also get their own limits: at most about 24,000 buildings, a third of the trees, fewer parked aircraft and ground photos of 2048 px.

#### Less to draw

- **Instancing.** Buildings, trees, parked aircraft and the cables of the bridges share a few shapes and are drawn in batches, not one by one. Each building is only a position, a size and an angle.
- **Culling by block.** Buildings are sorted into blocks of 9 km and trees into blocks of 2.5 km. Blocks outside the view are skipped whole.
- **Bulkiest first.** Inside each block the buildings are sorted by bulk. A lower level just draws a shorter part of the list, so it can change between two frames without rebuilding anything, and the skyline keeps its shape.
- **Building shadows without a shadow map.** The vertex shader flattens each building along the sunlight onto the ground, and the stencil buffer keeps overlapping shadows from getting darker. Shadows are skipped beyond 7 km. Only the aircraft uses a real shadow map, in a tight box around it.
- **Simple trees far away**, where the difference is a pixel or two.

#### No hitches while loading

- **Small photos first.** Each airport opens with about 1 MB of ground photos. The sharp ones replace them afterwards, nearest to the runway first.
- **Photos decoded in a Web Worker**, so unpacking a large picture never blocks the game.
- **Photos sent in strips.** Uploading a 4096 × 4096 photo in one go would freeze the picture for about a tenth of a second. It goes to the graphics card half a million pixels at a time instead.
- **Scenery built in slices.** The builder is a generator that stops after about 4 ms of each frame and carries on in the next. While the picture is faded out it takes longer slices.
- **Shaders compiled ahead**, in the background where the browser supports it. The cockpit and the aircraft are prepared while the menu is open.
- **The first frames are drawn unseen**, behind a short fade, because they are the slow ones.
- **One airport at a time in graphics memory.** The old one is freed before the new one is built.

#### Later visits

A service worker keeps the game and all three airports in the browser, about 40 MB, one file at a time once the first airport is on screen. Later visits read them from the device and work offline. A new release downloads only what changed: the scenery has its own version and stays when only the code is new.

#### Measured

The longest frame a player can see, in version 1.5.0 (before the loading work) and in 3.0.7. At 60 Hz a smooth frame takes about 17 ms.

| | 1.5.0 | 3.0.7 | 1.5.0, CPU slowed 4× | 3.0.7, CPU slowed 4× |
|---|---|---|---|---|
| Switch to Haneda | 530 ms | 36 ms | 752 ms | 23 ms |
| Switch to Đà Nẵng | 263 ms | 40 ms | 382 ms | 52 ms |
| Switch to Nội Bài | 262 ms | 32 ms | 381 ms | 25 ms |
| Start a flight | 171 ms | 20 ms | 182 ms | 36 ms |

In flight both versions held 60 frames per second, with no frame longer than 21 ms.

- **How it was measured:** both versions on the same Apple M3 Pro on 25 December 2026, in Chrome at 1440 × 860 on the High level. Each number is the median of five runs, each in a fresh browser. Frames drawn while the picture is faded out are not counted, because nobody sees them.
- **What it does not show:** Chrome's CPU throttling does not slow the graphics chip, so the slowed columns do not stand for a real low-end computer.
- **Weakest spot:** the first switch after opening the game, here Đà Nẵng, has one frame of about 50 ms on a slowed CPU, whichever airport it is. Later switches stay under 30 ms.

If the game stutters on your computer, please [report it](https://github.com/thangldw/stormfinal/issues) with the name of your graphics chip.

#### Where to look in the code

| File | What it does |
|---|---|
| [`quality.js`](src/render/quality.js) | Levels, the first guess and the frame-time governor |
| [`gradual.js`](src/render/gradual.js) | Long jobs in slices, photos in strips |
| [`photos.js`](src/render/photos.js) | The photo worker and early requests |
| [`scenery.js`](src/render/scenery.js) | Blocks, instancing, building shadows, small photos then sharp ones |
| [`world.js`](src/render/world.js) | Switching airports, compiling shaders ahead |
| [`sw.js`](src/sw.js) | Offline storage |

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

Có ba mức trợ giúp, từ nhắc từng bước đến tự bay hoàn toàn. Chơi bằng bàn phím, tay cầm hoặc điện thoại xoay ngang. Đồ họa [tự chỉnh theo máy](#tối-ưu-hiệu-năng). Sau lần mở đầu tiên, game chơi được cả khi mất mạng.

**Riêng tư:** tiến trình chơi chỉ lưu trên máy bạn. Game gửi số liệu ẩn danh qua Umami: lượt mở, chuyến nào được bay, kết thúc ra sao và lượt bấm ủng hộ. Không dùng cookie, không định danh người chơi. Bạn có thể tắt trong mục *Cách điều khiển* ở menu.

**Ủng hộ:** nếu bạn thấy vui, hãy [mời tôi ly cà phê qua Ko-fi](https://ko-fi.com/thangldw), hoặc bấm hình ly cà phê trong game để lấy mã QR ngân hàng. Gặp lỗi thì [báo ở đây](https://github.com/thangldw/stormfinal/issues).

### Tối ưu hiệu năng

Mỗi sân bay có khoảng 70.000 tòa nhà, ảnh mặt đất rộng tới 4096 px và một buồng lái hoạt động, tất cả chạy trong một tab trình duyệt. Có ba nguyên tắc:

- **Chuyến bay không đổi, chỉ hình ảnh thay đổi.** Mô hình bay luôn chạy 120 bước mỗi giây, tách khỏi phần vẽ. Máy yếu thấy hình đơn giản hơn, còn độ khó vẫn như nhau.
- **Mượt trước, nét sau.** Chi tiết khó nhận ra khi đang bay bị bớt trước, độ phân giải giảm sau cùng.
- **Không khung hình nào phải chờ việc nặng.** Việc tải cảnh được chia nhỏ hoặc làm ngoài luồng chính.

#### Đồ họa tự điều chỉnh

1. **Đoán ban đầu.** Lần đầu mở, game chọn mức theo card đồ họa, bộ nhớ và số nhân CPU. Các lần sau bắt đầu từ mức đã chạy ổn.
2. **Đo.** Game lấy trung bình thời gian khung hình trong từng cửa sổ 1,5 giây và bỏ 10% khung chậm nhất, nên một lần khựng do chương trình khác không bị coi là máy yếu.
3. **Giảm.** Dưới khoảng 49 hình/giây thì giảm một trong tám nấc, dưới 35 thì giảm hai nấc một lúc.
4. **Tăng.** Chỉ tăng lại sau khoảng bốn giây chạy mượt ở menu hoặc màn kết quả, không bao giờ giữa chuyến bay, và không quay về nấc đã từng quá chậm. Nhờ vậy hình không nhảy qua lại giữa hai mức.
5. **Biết dừng.** Nếu giảm hình mà không nhanh hơn thì nguyên nhân nằm ở chỗ khác, ví dụ chế độ tiết kiệm pin khóa 30 Hz. Khi đó game trả lại hình đẹp hơn.

Bạn cũng có thể tự chọn mức trong mục *Cách điều khiển* ở menu.

| | Cao | Vừa | Nhẹ |
|---|---|---|---|
| Độ nét (tỉ lệ điểm ảnh, tối đa) | 2 đến 1,5 | 1,25 đến 1 | 1 đến 0,6 |
| Nhà ở xa sân bay | 100% | 55% | 25%, giữ khối lớn trước |
| Bóng nhà (không có trên điện thoại) | Có | Có | Không |
| Cây | 100% | 100% | 60% |
| Ảnh mặt đất, tối đa | Cỡ đầy đủ | Cỡ đầy đủ | 2048 px |
| Shadow map của máy bay | 2048 px | 1024 px | Tắt |
| Số lớp nhiễu trong shader | 5 | 4 | 3 |
| Màn hình buồng lái | Bình thường | Bình thường | Nhiều nhất hai khung hình một lần |

Điện thoại có thêm giới hạn riêng: tối đa khoảng 24.000 tòa nhà, một phần ba số cây, ít máy bay đỗ hơn và ảnh mặt đất 2048 px.

#### Vẽ ít hơn

- **Vẽ theo lô (instancing).** Nhà, cây, máy bay đỗ và dây cáp cầu dùng chung vài hình khối và được vẽ cả lô, không vẽ từng cái. Mỗi tòa nhà chỉ gồm vị trí, kích thước và góc xoay.
- **Bỏ qua theo khu.** Nhà được chia thành khu 9 km, cây thành khu 2,5 km. Khu nằm ngoài tầm nhìn bị bỏ qua cả khu.
- **Khối lớn trước.** Trong mỗi khu, nhà được xếp theo độ lớn. Mức thấp chỉ vẽ phần đầu danh sách, nên đổi mức được ngay giữa hai khung hình mà không phải dựng lại, và đường chân trời thành phố vẫn giữ dáng.
- **Bóng nhà không cần shadow map.** Vertex shader ép từng tòa nhà xuống mặt đất theo hướng nắng, còn stencil buffer giữ cho bóng chồng nhau không bị đậm thêm. Quá 7 km thì không vẽ bóng. Chỉ máy bay dùng shadow map thật, trong một khung nhỏ quanh nó.
- **Cây ở xa dùng hình đơn giản**, vì chỉ khác nhau một hai điểm ảnh.

#### Không khựng khi tải cảnh

- **Ảnh nhẹ trước.** Mỗi sân bay mở ra với khoảng 1 MB ảnh mặt đất. Ảnh nét thay vào sau, bắt đầu từ gần đường băng.
- **Giải nén ảnh trong Web Worker**, nên mở ảnh lớn không chặn game.
- **Gửi ảnh theo dải.** Đẩy một ảnh 4096 × 4096 lên card đồ họa trong một lần sẽ làm hình đứng khoảng một phần mười giây. Game gửi mỗi lần nửa triệu điểm ảnh.
- **Dựng cảnh từng lát.** Phần dựng cảnh là một generator, dừng sau khoảng 4 ms mỗi khung hình rồi làm tiếp ở khung sau. Lúc màn hình đang mờ đi thì lát dài hơn.
- **Biên dịch shader từ trước**, chạy nền nếu trình duyệt hỗ trợ. Buồng lái và máy bay được chuẩn bị ngay khi menu đang mở.
- **Vài khung hình đầu được vẽ kín** sau một lần mờ ngắn, vì đó là những khung chậm nhất.
- **Mỗi lúc chỉ một sân bay trong bộ nhớ đồ họa.** Sân bay cũ được giải phóng trước khi dựng sân bay mới.

#### Các lần mở sau

Service worker lưu game và cả ba sân bay vào trình duyệt, khoảng 40 MB, tải từng file một sau khi sân bay đầu tiên đã hiện. Các lần sau đọc thẳng từ máy và chơi được khi mất mạng. Cảnh có phiên bản riêng, nên khi bản mới chỉ đổi mã thì không phải tải lại cảnh.

#### Kết quả đo

Khung hình lâu nhất người chơi có thể thấy, ở bản 1.5.0 (trước khi tối ưu phần tải) và bản 3.0.7. Ở 60 Hz, một khung hình mượt mất khoảng 17 ms.

| | 1.5.0 | 3.0.7 | 1.5.0, CPU chậm 4 lần | 3.0.7, CPU chậm 4 lần |
|---|---|---|---|---|
| Chuyển sang Haneda | 530 ms | 36 ms | 752 ms | 23 ms |
| Chuyển sang Đà Nẵng | 263 ms | 40 ms | 382 ms | 52 ms |
| Chuyển sang Nội Bài | 262 ms | 32 ms | 381 ms | 25 ms |
| Bắt đầu bay | 171 ms | 20 ms | 182 ms | 36 ms |

Trong lúc bay, cả hai bản đều giữ 60 hình/giây và không có khung hình nào quá 21 ms.

- **Cách đo:** hai bản chạy trên cùng một máy Apple M3 Pro ngày 25/12/2026, dùng Chrome, cửa sổ 1440 × 860, mức Cao. Mỗi số là trung vị của năm lần chạy, mỗi lần mở trình duyệt mới. Khung hình vẽ lúc màn hình đang mờ đi không được tính, vì người chơi không thấy.
- **Điều bảng này không cho biết:** Chrome chỉ làm chậm CPU, không làm chậm card đồ họa, nên hai cột chậm không thay được phép đo trên máy yếu thật.
- **Chỗ còn yếu nhất:** lần đổi sân bay đầu tiên sau khi mở game, ở đây là Đà Nẵng, có một khung hình khoảng 50 ms khi CPU chậm, dù chọn sân bay nào. Các lần sau dưới 30 ms.

Bảng các file liên quan nằm ở [phần tiếng Anh](#where-to-look-in-the-code).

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

補助は3段階。キーボード、ゲームパッド、横向きのスマートフォンで遊べます。画質は機器に合わせて[自動で調整](#パフォーマンスの最適化)され、一度開けばオフラインでも遊べます。

**プライバシー**：進行状況は端末内にのみ保存されます。匿名の利用回数（訪問、始めた便とその結果、応援リンクのクリック）を Umami に送ります。Cookie やプレイヤーの識別子は使いません。メニューの「操作方法」でオフにできます。

**応援**：楽しんでいただけたら、[Ko-fi でコーヒー1杯の応援](https://ko-fi.com/thangldw)をお願いします。不具合は[こちら](https://github.com/thangldw/stormfinal/issues)へお知らせください。

### パフォーマンスの最適化

空港ごとに約7万棟の建物、最大4096 pxの地上写真、動作する操縦席があり、そのすべてをブラウザのタブ一つで動かします。方針は三つです。

- **変わるのは画質だけで、飛行は変わりません。** 飛行モデルは描画とは別に、常に毎秒120ステップで動きます。遅い機器では絵が簡単になりますが、難しさは同じです。
- **鮮明さより滑らかさを優先します。** 飛行中に気づきにくい細部から減らし、解像度は最後に下げます。
- **重い処理で描画を待たせません。** 読み込みは細かく分けるか、メインスレッドの外で行います。

#### 画質の自動調整

1. **最初の推定**：初回は GPU、メモリ、CPU のコア数から画質を選びます。次回からは、前回うまく動いた段階で始めます。
2. **測定**：1.5秒ごとにフレーム時間を平均します。遅いほうの10%は除くため、ほかのソフトによる一瞬の引っかかりでは画質を下げません。
3. **下げる**：毎秒約49フレームを下回ると8段階のうち1段階、35を下回ると一度に2段階下げます。
4. **上げる**：メニューか結果画面で約4秒滑らかに動いたときだけ上げ（飛行中は上げません）、遅すぎた段階には戻しません。二つの段階を行き来するのを防ぐためです。
5. **見切り**：画質を下げても速くならなければ、原因は別にあります（省電力の30 Hz制限など）。その場合は元の画質に戻します。

メニューの「操作方法」で画質を固定することもできます。

| | 高 | 中 | 軽い |
|---|---|---|---|
| 解像度（ピクセル比の上限） | 2～1.5 | 1.25～1 | 1～0.6 |
| 空港から離れた建物 | 100% | 55% | 25%（大きい順） |
| 建物の影（スマートフォンではなし） | あり | あり | なし |
| 木 | 100% | 100% | 60% |
| 地上写真の上限 | 原寸 | 原寸 | 2048 px |
| 機体のシャドウマップ | 2048 px | 1024 px | なし |
| シェーダーのノイズの層 | 5 | 4 | 3 |
| 操縦席の画面 | 通常 | 通常 | 多くても2フレームに1回 |

スマートフォンには別の上限もあります。建物は約24,000棟まで、木は3分の1、駐機中の機体は少なめ、地上写真は2048 pxです。

#### 描画量を減らす

- **インスタンシング**：建物、木、駐機中の機体、橋のケーブルは少数の形を共有し、まとめて描画します。建物1棟のデータは位置、大きさ、角度だけです。
- **区画ごとの省略**：建物は9 km、木は2.5 kmの区画に分け、視界の外の区画は丸ごと省きます。
- **大きい建物から**：区画の中は大きい順に並べます。低い段階では先頭の一部だけを描くので、作り直さずにフレームの合間で切り替えられ、街並みの輪郭も保たれます。
- **シャドウマップを使わない建物の影**：頂点シェーダーが建物を日差しの方向に地面へ押しつぶします。重なった影が濃くならないようステンシルバッファを使い、7 kmより先の影は省きます。本物のシャドウマップを使うのは機体だけです。
- **遠くの木は簡単な形**にします。違いは1～2ピクセルです。

#### 読み込み中に引っかからない工夫

- **軽い写真を先に**：空港は約1 MBの地上写真で表示を始め、滑走路に近いものから高精細な写真に置き換えます。
- **写真の展開は Web Worker で**行い、ゲームを止めません。
- **写真は帯状に分けて転送**：4096 × 4096の写真を一度に GPU へ送ると、画面が約0.1秒止まります。そこで50万ピクセルずつ送ります。
- **風景は少しずつ組み立てる**：処理はジェネレーターで書かれ、1フレームにつき約4 msで中断し、次のフレームで続けます。画面が暗転している間は長めに進めます。
- **シェーダーは事前にコンパイル**：対応ブラウザではバックグラウンドで行います。操縦席と機体はメニューの表示中に準備します。
- **最初の数フレームは見せない**：いちばん遅いフレームなので、短い暗転の間に描きます。
- **GPU メモリに置く空港は一つだけ**：次の空港を組み立てる前に、前の空港を解放します。

#### 2回目以降

最初の空港が表示された後、Service Worker がゲームと三つの空港（約40 MB）を1ファイルずつブラウザに保存します。次回からは端末から読み込み、オフラインでも遊べます。風景は独立したバージョンを持つので、コードだけの更新では再ダウンロードしません。

#### 測定結果

プレイヤーの目に入る最長のフレーム時間です。読み込みを改善する前の1.5.0と、3.0.7を比べました。60 Hzで滑らかなフレームは約17 msです。

| | 1.5.0 | 3.0.7 | 1.5.0（CPU 4倍低速） | 3.0.7（CPU 4倍低速） |
|---|---|---|---|---|
| 羽田へ切り替え | 530 ms | 36 ms | 752 ms | 23 ms |
| ダナンへ切り替え | 263 ms | 40 ms | 382 ms | 52 ms |
| ノイバイへ切り替え | 262 ms | 32 ms | 381 ms | 25 ms |
| フライト開始 | 171 ms | 20 ms | 182 ms | 36 ms |

飛行中はどちらも毎秒60フレームを保ち、21 msを超えるフレームはありませんでした。

- **測定方法**：2026年12月25日、同じ Apple M3 Pro で二つのバージョンを測りました。Chrome、1440 × 860、画質「高」。数値は5回の中央値で、毎回新しいブラウザで測りました。暗転中のフレームは見えないため除いています。
- **この表で分からないこと**：Chrome の制限で遅くなるのは CPU だけで、GPU は遅くなりません。実際の低性能機の測定に代わるものではありません。
- **いちばん弱い点**：CPU が遅いとき、ゲームを開いて最初の空港切り替え（この表ではダナン）で、どの空港でも約50 msのフレームが1回出ます。2回目以降は30 ms未満です。

関連ファイルの一覧は[英語版](#where-to-look-in-the-code)にあります。

娯楽用のゲームです。飛行訓練には使用できません。Airbus および航空会社とは関係ありません。
