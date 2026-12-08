import { useEffect, useState } from 'react'

/**
 * true trong `ms` đầu sau khi vào trang: skeleton chạy trọn một lượt rồi nội dung mới hiện, kể cả khi dữ liệu có sẵn ngay (localStorage).
 * `hold`: còn đang chờ dữ liệu thật thì giữ skeleton thêm.
 */
export function useBoot(ms: number, hold = false) {
  const [min, setMin] = useState(true)
  useEffect(() => {
    const id = setTimeout(() => setMin(false), ms)
    return () => clearTimeout(id)
  }, [ms])
  return min || hold
}
