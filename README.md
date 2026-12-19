# InternCheck - Hệ thống Điểm danh Thực tập sinh

Ứng dụng điểm danh dành cho thực tập sinh với **ReactJS + Tailwind CSS** (responsive cho Laptop & Mobile) và **Python FastAPI + MySQL**.

## Tính năng chính

### Thực tập sinh (User)
- **Check-in / Check-out chụp ảnh xác thực** qua webcam (hoặc camera điện thoại).
- **Kiểm tra khu vực IP hợp lệ**: Chỉ cho phép điểm danh khi kết nối từ dải IP/CIDR văn phòng đã cấu hình.
- **Lịch sử điểm danh theo lịch tháng**: Xem trực quan từng ngày trong tháng, nhấn vào ngày để xem giờ, IP và ảnh check-in/out.
- **Dashboard báo cáo tháng**: Thống kê số ngày đã làm, tổng số giờ làm, giờ trung bình/ngày, tỷ lệ chuyên cần và **xuất báo cáo Excel (.xlsx)**.

### Quản trị viên (Admin)
- **Tổng hợp giờ làm tháng**: Xem tổng số ngày và tổng số giờ làm trong tháng của từng thực tập sinh.
- **Xem lịch sử điểm danh**: Lọc theo tháng, theo từng user, xem ảnh chụp check-in/out.
- **Xuất Excel báo cáo**: Xuất lịch sử điểm danh (có sheet tổng hợp giờ làm theo nhân sự).
- **Quản lý User**: Thêm, sửa, khóa/mở khóa, xóa tài khoản.
- **Quản lý khu vực IP**: Thêm/xóa các dải IP hoặc CIDR được phép điểm danh.

## Hướng dẫn cài đặt & chạy dự án

### 1. Tạo Database MySQL
Chạy file `backend/init_mysql.sql` trong MySQL:
```sql
CREATE DATABASE IF NOT EXISTS diemdanh
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

### 2. Chạy Backend (Python FastAPI)
```powershell
cd backend
.\venv\Scripts\activate
# Tạo file .env từ .env.example và cập nhật thông tin kết nối MySQL của bạn
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

### 3. Chạy Frontend (ReactJS + Vite)
```powershell
cd frontend
npm install
npm run dev
```

Truy cập `http://localhost:5173`:
- **Admin mặc định**: `admin` / `admin123`
- **Thực tập sinh mặc định**: `intern01` / `intern123`
