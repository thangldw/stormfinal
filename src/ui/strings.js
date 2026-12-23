export const ACTIONS = {
  gearDown: ["G", "Thả càng"], flaps3: ["F", "Flaps 3"], flapsFull: ["F", "Flaps FULL"], armSpoiler: ["B", "Đặt spoiler"],
  followBars: ["← ↑ ↓ →", "Bám hai vạch xanh trên PFD"], lookOut: ["", "Nhìn ra đường băng, giữ dốc 3°"],
  slow: ["S", "Nhanh quá, giảm ga"], fast: ["W", "Chậm quá, thêm ga"],
  flareReady: ["", "Chuẩn bị flare"], flareIdle: ["↑ + S", "Kéo nhẹ mũi, giảm hết ga"], flareHold: ["↑", "Giữ mũi, chờ chạm đất"],
  idle: ["S", "Giảm hết ga"], reverse: ["R", "Bung reverse"], brake: ["Space", "Phanh"], keepCentre: ["← →", "Giữ tim đường"],
  goAround: ["T", "Chưa đủ điều kiện hạ cánh, bay lại!"], goAroundPitch: ["↑", "Nâng mũi lên khoảng 12°"],
  setThrust: ["W", "Đẩy hết ga"], rotate: ["↑", "Nâng mũi lên khoảng 12°"], holdPitch: ["↑", "Giữ mũi, leo lên"], gearUp: ["G", "Thu càng"], flapsUp: ["V", "Thu bớt flaps"], climb: ["", "Leo ổn định"],
  climbThrust: ["S", "Giảm ga một chút về mức leo"], reject: ["S + Space", "Hỏng trước V1: hủy cất cánh, giảm hết ga, phanh, R để bung reverse"],
  windshear: ["T", "WINDSHEAR! Bay lại ngay"], escape: ["↑", "Giữ mũi cao, ga tối đa, đừng thu càng hay flaps"],
  engineOutGround: ["← →", "Hỏng động cơ, giữ thẳng hướng và tiếp tục cất cánh"],
};
export const REFUSED = {
  "flap-speed": "Tốc độ còn cao, chưa thả thêm flaps được", "gear-speed": "Tốc độ còn cao, chưa thả càng được",
  "gear-ground": "Không thu càng khi còn trên mặt đất", "reverse-air": "Reverse chỉ dùng trên mặt đất",
};
export const CRASH = {
  short: ["Chạm đất trước đường băng", "Bạn xuống thấp dưới dốc 3°. Khi PAPI hiện nhiều đèn đỏ, hãy giữ mũi cao hơn và thêm ga."],
  "off-runway": ["Ra khỏi đường băng", "Sửa lệch bằng những lần nhấn ngắn, và ngừng sửa trước khi về tới tim đường."],
  overrun: ["Lao khỏi cuối đường băng", "Chạm đất sớm hơn, rồi bung reverse và phanh ngay."],
  "gear-up": ["Chạm đất khi càng chưa thả xong", "Thả càng từ khoảng 1.500 ft. Càng cần 9 giây để khóa."],
  impact: ["Chạm đất quá mạnh", "Bắt đầu kéo mũi ở khoảng 30 ft, kéo từ từ."],
  "wing-strike": ["Cánh chạm đất", "Đưa cánh về thăng bằng trước khi xuống dưới 50 ft."],
  missed: ["Đã bay qua đường băng", "Khi còn cao so với dốc 3°, nhấn T để bay lại sớm hơn."],
  tail: ["Đuôi chạm đường băng", "Giữ mũi dưới 8° lúc flare. Nếu máy bay cứ bay là là, chờ nó tự hạ xuống."],
  "no-sight": ["Hạ cánh khi chưa thấy đường băng", "Nghe MINIMUM mà ngoài kính vẫn trắng xóa thì nhấn T ngay."],
  lost: ["Bay quá xa đường băng", "Bám vạch dọc trên PFD để quay lại trục đường băng."],
};

export const PART_NAMES = { soft: "Độ êm", zone: "Điểm chạm", centre: "Tim đường", speed: "Tốc độ", stable: "Tiếp cận ổn định", procedure: "Quy trình" };
export const TAKEOFF_NAMES = { centre: "Tim đường", rotate: "Nâng mũi", climb: "Tốc độ leo", reaction: "Phản ứng", margin: "Đường băng còn lại", steps: "Quy trình", decision: "Quyết định" };
