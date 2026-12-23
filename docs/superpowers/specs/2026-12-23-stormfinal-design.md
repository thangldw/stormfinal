# Stormfinal: thiết kế game mô phỏng cất hạ cánh

Ngày 2026-12-23. Trạng thái: đã duyệt.

Ký hiệu: **[Bạn]** là điều bạn đã quyết định, **[Tôi]** là đề xuất của tôi và bạn có thể đổi.

## 1. Mục đích

- **[Bạn]** Một game mô phỏng cất hạ cánh máy bay thương mại, chạy frontend tại thangldw.github.io, lấy ý tưởng từ "Hạ cánh Tokyo".
- **[Bạn]** Người chơi có cảm giác làm phi công thật, và thấy dễ nghiện.
- **[Tôi]** Hai điều này gặp nhau ở một vòng lặp: máy bay phản ứng đúng như thật, mỗi lượt ngắn, cuối lượt biết chính xác mình sai ở đâu và bay lại được ngay.

**Bản đầu thành công khi**
1. Người mới, bật trợ giúp, hạ cánh an toàn trong 3 lượt đầu.
2. Đáp êm và đúng điểm khi tắt trợ giúp vẫn khó sau nhiều lượt.
3. Từ màn kết quả tới lúc cầm lái lại không quá 2 giây.
4. Mỗi điểm bị trừ đều có lý do bằng con số.

**Coi là thất bại nếu**
- Cảm giác như đẩy con trỏ lên xuống, không có quán tính và năng lượng.
- Phải đọc hướng dẫn dài mới bay được.
- Thắng nhờ may mắn, hoặc thua mà không hiểu vì sao.

## 2. Phạm vi bản đầu

| Có | Chưa có |
|---|---|
| A350-1000 | Máy bay khác |
| Haneda 34L, Nội Bài 11R | Narita, Kansai |
| Hạ cánh, cất cánh, bay lại (go-around) | Bay đường dài, bay trọn vòng, lăn bánh ra bến |
| 12 nhiệm vụ, 5 cấp bậc, thử thách mỗi ngày | Bảng xếp hạng online, tài khoản |
| Mất động cơ, hủy cất cánh, windshear, tầm nhìn thấp | Bảng overhead đầy đủ, FMS, lái tự động đầy đủ |
| Tiếng Việt, Anh, Nhật | Tiếng Trung |

Overhead của bản gốc có nhiều công tắc nhưng phần lớn ít ảnh hưởng tới việc bay. Bản đầu chỉ giữ các cần phi công thật sự chạm tới khi cất hạ cánh.

## 3. Cách xây

| Cách | Đánh đổi |
|---|---|
| A. Sửa tiếp file gốc | Có bản chơi sớm nhất, nhưng vật lý và giao diện dính nhau trong hơn 6.500 dòng, khó kiểm thử |
| **B. Repo mới, viết lại lõi bay [Bạn chọn]** | Lâu hơn A và phải tự tinh chỉnh, đổi lại lõi bay kiểm thử được và dễ mở rộng |
| C. JSBSim qua WebAssembly | Sát thực tế nhất, nhưng tải nặng, cần dữ liệu máy bay chi tiết và khó chỉnh cảm giác |

**[Tôi]** React, Vite và Three.js, giống Blue Strait. Không có backend. Lưu trên trình duyệt.

## 4. Trải nghiệm

### Một lượt hạ cánh
Thời gian thật 1:1, không nén như bản gốc.

1. Bắt đầu cách ngưỡng đường băng khoảng 5 NM, cao 1.500 ft, flaps 2, càng chưa thả. Mất khoảng 2 phút để tới đường băng.
2. Thả càng, flaps 3 rồi FULL, đặt spoiler và autobrake, đưa tốc độ về Vapp.
3. Kiểm tra ổn định tại 500 ft. Không đạt thì nên bay lại.
4. Tại minimum, thấy đường băng thì đáp, không thấy thì bay lại.
5. Flare khoảng 30 ft, kéo ga về idle, chạm đất, bung reverse, phanh tới 60 kt. Kết thúc.

### Một lượt cất cánh
1. Đứng ở đầu đường băng, flaps và tốc độ V1/VR/V2 đã tính sẵn.
2. Đẩy ga, giữ tim đường, nghe "one hundred", "V1", "rotate".
3. Nâng mũi khoảng 3°/giây, có tốc độ lên thì thu càng.
4. Leo tới 1.500 ft, giảm ga và thu flaps theo tốc độ. Kết thúc.

### Bay lại là quyết định đúng
Bay lại khi chưa ổn định hoặc không thấy đường băng sẽ hoàn thành phần "quyết định" và cho lượt tiếp cận mới ngay. Cố đáp khi chưa ổn định bị trừ điểm dù chạm đất êm.

### Màn hình khi bay
```
┌──────────────────────────────────────────────────────┐
│ HND 34L   gió 290/15G22   mưa        [II] tạm dừng   │
│                                                      │
│                  cảnh ngoài cửa kính                 │
│                 ─ ─ đường băng ─ ─        PAPI ○○●●  │
│                                                      │
│            "FLAPS FULL: dưới tốc độ giới hạn"        │
├──────────────┬──────────────────┬────────────────────┤
│ tốc độ │ PFD │ độ cao │ V/S     │ N1  FLAPS  GEAR    │
│ + Vapp │chân trời + ILS │ radio │ SPLR  A/BRK  cảnh báo│
└──────────────┴──────────────────┴────────────────────┘
```
Điện thoại để ngang: PFD ở giữa, cần lái ảo bên trái, ga bên phải, flaps và càng là nút lớn cạnh ga. Để dọc thì hiện lời nhắc xoay máy.

### Điều khiển

| Việc | Bàn phím | Cảm ứng | Tay cầm |
|---|---|---|---|
| Cần lái | Phím mũi tên | Cần ảo | Cần trái |
| Rudder | Q / E | Thanh trượt nhỏ | LB / RB |
| Ga | W / S | Thanh trượt | RT / LT |
| Flaps ra / vào | F / V | Nút | D-pad phải / trái |
| Càng | G | Nút | Y |
| Spoiler (đặt / thu) | B | Nút | X |
| Reverse | R | Nút | A |
| Phanh | Space | Nút | B |
| Bay lại (TOGA) | T | Nút | Nhấn cần phải |

Mặc định mũi tên lên là nâng mũi như bản gốc, có tùy chọn đảo. Cần lái bằng phím tăng dần theo thời gian giữ, không nhảy thẳng tới tối đa.

### Trợ giúp

| Mức | Nội dung | Hệ số điểm |
|---|---|---|
| Học viên | Tự giữ tốc độ, nhắc từng bước, vạch dẫn đường, báo lúc flare | 0,7 |
| Cơ phó | Tự giữ tốc độ, chỉ nhắc khi sai | 0,85 |
| Cơ trưởng | Tự chỉnh ga, không nhắc | 1,0 |

## 5. Mô hình bay

Đây là phần quyết định chất lượng game và được làm trước tiên.

### Cấu trúc
- Mô hình vật rắn: vị trí 3 chiều, vận tốc, ba góc tư thế, tốc độ góc.
- Bước cố định 1/120 giây, tách khỏi tốc độ khung hình. Cùng seed và cùng chuỗi điều khiển thì ra cùng kết quả trên cùng trình duyệt.
- Đơn vị bên trong là SI. Màn hình dùng kt, ft, ft/phút.

### Lực
- **Lực nâng và lực cản:** `L = ½ρV²·S·CL(α, flaps)`, `D = ½ρV²·S·(CD0 + CDflaps + CDcàng + CDspoiler + k·CL²)`. V là tốc độ so với không khí, nên gió giật tác động trực tiếp lên lực nâng.
- **Thất tốc:** CL giảm sau góc tấn tới hạn.
- **Hiệu ứng mặt đất:** giảm lực cản cảm ứng và tăng nhẹ lực nâng khi độ cao nhỏ hơn sải cánh.
- **Động cơ:** hai động cơ độc lập, N1 đuổi theo cần ga với độ trễ. Tăng từ idle chậm hơn từ mức trung bình. Lệch lực đẩy tạo mô-men xoay.
- **Mặt đất:** lò xo và giảm chấn cho từng cụm càng, ma sát theo đường khô hoặc ướt, autobrake, reverse, spoiler làm mất lực nâng. Có thể nảy lên nếu đáp mạnh, chạm đuôi nếu nâng mũi quá cao.
- **Gió:** gió nền, gió giật, nhiễu động liên tục tạo từ seed, windshear là vùng gió ngược chuyển thành gió xuôi kèm luồng xuống.

### Luật điều khiển
A350 là máy bay fly-by-wire. Cần lái ra lệnh thay đổi quỹ đạo và tốc độ nghiêng, thả cần thì máy bay giữ nguyên hướng bay. Cách này vừa đúng thực tế vừa hợp với bàn phím.

- Giới hạn góc tấn, góc nghiêng và độ chúi ngẩng.
- Chế độ flare: dưới 50 ft mũi có xu hướng hạ nhẹ, người chơi phải chủ động kéo.
- Bản đầu không mô phỏng việc suy giảm luật điều khiển.

### Số liệu

| Thông số | Giá trị | Nguồn |
|---|---|---|
| Khối lượng cất cánh tối đa | 322 t | EASA TCDS A.151, bản 01.07.2026 |
| Khối lượng hạ cánh tối đa | 236 t | Như trên |
| Khối lượng không nhiên liệu tối đa | 223 t | Như trên |
| Lực đẩy cất cánh | 2 × 431,5 kN | TADS Trent XWB-97 (JCAB) |
| Diện tích cánh | khoảng 464 m² | Chưa xác minh |
| Vapp ở 236 t, FULL | khoảng 145–150 kt | Mục tiêu tinh chỉnh, chưa xác minh |
| Giới hạn tốc độ theo flaps và càng | Giá trị game | EASA không công bố trong TCDS |
| Hệ số khí động, độ trễ động cơ | Giá trị game | Tinh chỉnh theo bảng kiểm bên dưới |

Tất cả nằm trong một file dữ liệu máy bay, kèm nhãn "có nguồn" hoặc "giá trị game". Trong game ghi rõ không dùng cho huấn luyện bay và không liên kết với Airbus.

### Bảng kiểm tự động
Các dải dưới đây là tiêu chí thiết kế, không phải số liệu của Airbus.

| Tình huống | Phải đạt |
|---|---|
| Giữ dốc 3° ở 145 kt, lặng gió | Tốc độ xuống 740–800 ft/phút, ga ổn định |
| Vapp | Bằng 1,23 lần tốc độ thất tốc, cộng 5 kt và hiệu chỉnh gió |
| Tăng 20 t khối lượng | Vapp tăng, đúng tỉ lệ căn bậc hai của khối lượng |
| Không flare từ dốc 3° | Chạm đất trên 600 ft/phút, tính là đáp cứng |
| Flare chuẩn | Chạm đất 100–250 ft/phút |
| Ga idle ở dốc 3°, FULL, càng thả | Tốc độ giảm |
| Mất một động cơ sau V1 | Vẫn leo được, cần rudder để giữ hướng |
| Hủy cất cánh trước V1 | Dừng trong đường băng |
| Đường ướt so với khô | Quãng dừng dài hơn |
| Chạy 60 fps và 30 fps | Cùng kết quả |

Khối lượng cất cánh ở mỗi nhiệm vụ được chọn để mô hình có biên an toàn trên đường băng đó, không mặc định dùng 322 t.

## 6. Sân bay

| | Haneda 34L | Nội Bài 11R |
|---|---|---|
| Dài × rộng | 3.000 × 60 m | 3.800 × 45 m |
| Hướng thật | 330° | 107° |
| Độ cao ngưỡng | 18 ft | 38 ft |
| Cảnh | Vịnh Tokyo, đảo sân bay, Phú Sĩ | Đồng lúa sông Hồng, làng quê, Ba Vì |

Nguồn: OurAirports. Bản gốc ghi Nội Bài 11R dài 3.200 m, nhưng đó là chiều dài của 11L, nên bản mới sửa lại. Hướng từ hiển thị trên đồng hồ được tính từ hướng thật và độ lệch từ, chốt lại khi làm.

ILS dốc 3°, PAPI và đèn tiếp cận mô phỏng dạng chung cho cả hai sân bay, không sao chép biểu đồ chính thức.

**[Bạn]** Cảnh được dựng mới hoàn toàn, không dùng lại mã của file gốc. **[Tôi]** Dựng bằng mã, không dùng ảnh hay mô hình tải về. Đường băng, đèn và địa hình dùng cùng tọa độ với lõi bay. Mã cảnh chia theo phần: trời và nước, đường băng và đèn, từng sân bay, máy bay.

## 7. Điểm, nhiệm vụ và lý do chơi tiếp

### Chấm điểm hạ cánh (1.000)

| Phần | Điểm | Trọn điểm | Mất hết |
|---|---|---|---|
| Độ êm | 300 | 60–180 ft/phút | từ 600 ft/phút |
| Điểm chạm | 200 | 300–600 m sau ngưỡng | trước ngưỡng hoặc quá 900 m |
| Tim đường | 150 | lệch tối đa 2 m | từ 12 m |
| Tốc độ | 150 | Vapp −5 đến +5 kt tại 50 ft | lệch 20 kt |
| Tiếp cận ổn định | 150 | đạt mọi tiêu chí từ 500 ft | không đạt tiêu chí nào |
| Quy trình | 50 | đủ càng, flaps, spoiler, reverse | thiếu |

Giữa hai mốc giảm đều. Dưới 60 ft/phút trừ nhẹ, vì đáp quá êm thường làm dài quãng chạm đất. Rơi, lệch khỏi đường băng, chạm đuôi hoặc chạm đất khi chưa thả càng thì không đạt.

"Ổn định" là: càng và flaps đã xong, tốc độ trong Vapp −5 đến +10 kt, tốc độ xuống dưới 1.000 ft/phút, lệch ILS không quá một chấm.

**Bay lại đúng lúc:** nhận trọn phần ổn định và lượt tiếp cận mới, không bị trừ. Bay lại khi đang ổn định và nhìn rõ đường băng thì không cộng, không trừ.

**Cất cánh (1.000):** giữ tim đường 250, nâng mũi đúng VR và đúng nhịp 250, giữ tốc độ leo 200, quy trình 150, quyết định 150. Phần quyết định chấm việc dừng trước V1 hoặc bay tiếp sau V1; lượt không có sự cố thì được trọn.

Sao: 1 sao khi an toàn, 2 sao từ 700, 3 sao từ 880, tính sau hệ số trợ giúp. Mức Cơ phó trở xuống vẫn qua được mọi nhiệm vụ, còn 3 sao cần mức Cơ trưởng.

### Nhiệm vụ

| # | Nhiệm vụ | Sân bay |
|---|---|---|
| 1 | Hạ cánh, trời đẹp | HND |
| 2 | Cất cánh, trời đẹp | HND |
| 3 | Hạ cánh, máy bay nặng | HAN |
| 4 | Hạ cánh, gió ngang 12 kt | HND |
| 5 | Hạ cánh đêm | HAN |
| 6 | Cất cánh, mưa và gió ngang | HAN |
| 7 | Mây thấp, quyết định tại minimum | HND |
| 8 | Hạ cánh, gió giật, đường ướt | HND |
| 9 | Hủy cất cánh trước V1 | HAN |
| 10 | Mất động cơ sau V1 | HND |
| 11 | Windshear gần mặt đất | HAN |
| 12 | Hạ cánh một động cơ, đêm mưa | HND |

Ở nhiệm vụ 9 và 10, tên nhiệm vụ không tiết lộ sự cố, và lượt chơi lại đổi ngẫu nhiên giữa sự cố trước V1, sau V1 hoặc không có. Nhiệm vụ 7 có lúc thấy đường băng, có lúc không.

### Lý do chơi tiếp
- **Cấp bậc:** Học viên → Cơ phó → Cơ phó chính → Cơ trưởng → Huấn luyện viên. Cứ đủ sao thì mở ba nhiệm vụ tiếp theo: 0, 4, 9, 15 sao. Cấp cuối cần 30 trên 36 sao.
- **Thử thách mỗi ngày:** sinh từ ngày UTC, mọi người cùng điều kiện, giữ điểm cao nhất và chuỗi ngày bay. Đứt chuỗi không bị phạt gì.
- **Kết quả có lời khuyên:** đúng một điều nên sửa, ví dụ "Flare ở 12 ft, trễ khoảng 1 giây".
- **Replay:** lượt tốt nhất của mỗi nhiệm vụ, xem từ buồng lái, ngoài máy bay hoặc đài chỉ huy, kèm đồ thị độ cao và tốc độ xuống.
- **Sổ bay:** số lần đáp, độ êm trung bình, kỷ lục.

## 8. Kiến trúc

| Phần | Nhiệm vụ | Phụ thuộc |
|---|---|---|
| `sim/` | Lõi bay, gió, động cơ, càng, sự cố | Không dùng DOM hay Three.js |
| `data/` | Máy bay, sân bay, nhiệm vụ | Không |
| `rules/` | Chấm điểm, ổn định, cấp bậc, thử thách ngày | `data/` |
| `render/` | Cảnh Three.js, buồng lái, đồng hồ, camera | Chỉ đọc trạng thái |
| `input/` | Bàn phím, cảm ứng, tay cầm → một kiểu lệnh chung | Không |
| `audio/` | Động cơ, gió, tiếng đọc, cảnh báo | Sự kiện từ `sim/` |
| `ui/` | Menu, kết quả, cài đặt, ngôn ngữ | React |

Mỗi bước: `step(state, controls, dt)` trả về trạng thái mới và danh sách sự kiện (chạm đất, qua 50 ft, V1, hỏng động cơ). Điểm, âm thanh và giao diện đều dựa vào sự kiện này.

**Lưu trữ:** tiến trình và cài đặt trong `localStorage`, replay trong IndexedDB, có số phiên bản, có xuất và nhập file. Nếu trình duyệt chặn lưu trữ, game vẫn chơi được và báo rằng tiến trình không được lưu.

**Âm thanh:** động cơ, gió và cảnh báo tổng hợp bằng WebAudio. Tiếng đọc độ cao dùng giọng tiếng Anh có sẵn của trình duyệt, luôn kèm chữ. Giọng này có thể trễ hoặc thiếu trên một số máy, nên phải thử sớm. Nếu không đạt thì dùng âm báo và chữ.

**Khi có vấn đề:** không có WebGL thì hiện trang giải thích. Chuyển tab thì tự tạm dừng. Khung hình chậm thì tự hạ chất lượng cảnh, không đổi vật lý.

**Hiệu năng:** 60 fps trên laptop phổ thông, từ 30 fps trên điện thoại tầm trung. Lần tải đầu dưới 1,5 MB sau nén. Chơi offline sau lần đầu.

**Tiếp cận:** tôn trọng "giảm chuyển động" (tắt rung hình, giữ nguyên vật lý), cảnh báo không chỉ dựa vào màu, menu dùng được bằng bàn phím.

## 9. Kiểm thử

- Bảng kiểm mục 5 và quy tắc điểm chạy tự động trong Node.
- Một "phi công tự động" trong bộ kiểm thử bay cả 12 nhiệm vụ để chứng minh nhiệm vụ nào cũng hoàn thành được.
- Kiểm tra trên trình duyệt: bay hết một lượt, đổi ngôn ngữ, tải lại còn tiến trình, không lỗi console, kích thước điện thoại.
- Cảm giác bay do bạn chơi thử và duyệt. Không thay được bằng kiểm thử tự động.

## 10. Các chặng

1. **Bay thử:** lõi bay, đường băng đơn giản, PFD và điều khiển bàn phím. Bạn chơi và duyệt cảm giác trước khi làm tiếp.
2. **Hạ cánh hoàn chỉnh:** Haneda, chấm điểm, kết quả, âm thanh, nhiệm vụ 1, 4, 7, 8.
3. **Đủ nội dung:** cất cánh, Nội Bài, sự cố, toàn bộ 12 nhiệm vụ.
4. **Dễ nghiện:** cấp bậc, thử thách ngày, replay, sổ bay, điện thoại, tay cầm, ba ngôn ngữ.
5. **Phát hành:** đưa lên web và thêm thẻ vào trang Apps.

## 11. Xuất bản

- Repo riêng `thangldw/stormfinal`, `main` chứa mã nguồn, `gh-pages` chứa bản build, địa chỉ `https://thangldw.github.io/stormfinal/`.
- Chính sách bảo mật nội dung chặt như Blue Strait: không CDN, không Google Fonts, font tự lưu.
- Giấy phép Apache 2.0 như các repo khác của bạn.
- Thẻ trong trang Apps: thêm vào `js/projects-data.json`, `js/project-translations.mjs` (Việt, Nhật, Trung) và danh sách đường dẫn của trang 404, rồi chạy `npm test`.
- Tạo repo công khai, đẩy mã và sửa trang chính chỉ làm khi bạn đồng ý ở từng bước.

## 12. Đã chốt về bản quyền

**[Bạn]** Dựng cảnh mới. File gốc chỉ là nguồn ý tưởng: không chép mã, hình hay lời văn của nó sang repo mới.

## 13. Để người làm tự quyết

Hệ số khí động cụ thể, cách chia file bên trong từng phần, màu sắc và font của buồng lái, bố cục menu, lời văn gợi ý, mức nhiễu động từng nhiệm vụ.
