# my-monitor

Web xem phim cá nhân, giao diện theo mockup "Phòng chiếu riêng". Dữ liệu từ API công khai [vsmov.com](https://vsmov.com/api-document).

Vite + React + TypeScript, chạy hoàn toàn trên trình duyệt (API có CORS mở, không cần backend). Có chuyển ngôn ngữ VI / EN.

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # Vitest
npm run build   # tsc + vite build → dist/
```

## Màn hình
`/` Trang chủ · `/tim-kiem` Tìm + bộ lọc · `/phim/:slug/:tap` Xem phim · `/cua-toi` Đã coi / để coi sau

## Cần biết
- **Tiến độ xem là ước lượng.** Player là iframe của `streamvsmov.com` (khác origin) nên không đọc được vị trí video. App đếm số giây trang xem đang hiển thị và lưu vào `localStorage` khi mở / mỗi 10s / ẩn tab / rời trang / đổi tập. "Coi tiếp" mở đúng tập nhưng không tua tới mốc.
- Dữ liệu "Của tôi" nằm ở `localStorage` (`my-monitor:v1`), không đồng bộ giữa các máy.
- API chỉ có tiếng Việt: giao diện EN dịch chữ giao diện, tiêu đề phim lấy tên gốc, thể loại/quốc gia giữ tiếng Việt. Tìm kiếm cần gõ có dấu.
- `danh-sach/*` bỏ qua tham số lọc; lọc theo loại phim chỉ có server-side ở `the-loai/*` và `quoc-gia/*` (`?type=series|single`).
