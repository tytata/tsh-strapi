# CMS và dịch vụ danh tính Trường Sinh học

Dự án dùng Strapi 5 để quản lý nội dung, API và tài khoản. Trong kiến trúc đã
duyệt, Strapi là nguồn chuẩn duy nhất cho danh tính và vai trò; converter
Python kiểm tra quyền admin qua endpoint nội bộ của Strapi.

## Trạng thái tích hợp

Đã triển khai một phần: đăng ký gán vai trò người dùng phía server, đăng nhập
trả dữ liệu người dùng cho giao diện, endpoint xác minh quyền converter và
thu hồi token khi đăng xuất. Cấu hình định tuyến Compose/Caddy hợp nhất, di
trú dữ liệu và kiểm thử toàn hệ thống chưa hoàn tất. Không coi cấu hình
Compose độc lập hiện có không phải cấu hình triển khai tích hợp cho môi trường
vận hành thực tế.

## Cấu hình

Sao chép `.env.example` thành `.env` và thay toàn bộ giá trị mẫu bằng khóa bí mật
riêng. `DATABASE_URL` phải trỏ tới PostgreSQL mà Strapi sử dụng; trong
Compose hiện có, hostname cơ sở dữ liệu là `postgres`. Phần thông tin đăng
nhập trong `DATABASE_URL` phải khớp `POSTGRES_USER`, `POSTGRES_PASSWORD` và
`POSTGRES_DB`; mã hóa các ký tự đặc biệt theo quy tắc URL.

Các biến quan trọng:

- `APP_KEYS`, `API_TOKEN_SALT`, `ADMIN_JWT_SECRET`, `TRANSFER_TOKEN_SALT` và
  `JWT_SECRET`: khóa bí mật bắt buộc cho Strapi. Không dùng giá trị mẫu hoặc khóa bí mật
  đã chia sẻ.
- `DATABASE_URL`: kết nối PostgreSQL của Strapi.
- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`: cấu hình PostgreSQL
  trong Compose hiện có.
- `CONVERTER_SERVICE_TOKEN`: bí mật trao đổi giữa các dịch vụ; phải khớp ở cấu hình
  converter và chỉ được lưu phía máy chủ.
- `API_KEY`: chỉ dành cho các tích hợp server-side cũ còn sử dụng middleware
  tương ứng. Không nhúng giá trị này vào giao diện hoặc mã JavaScript.

Không đưa `.env` vào Git, không in khóa bí mật vào nhật ký và không dùng lại
các giá trị đã từng được chia sẻ. Các khóa bí mật đã lộ cần được thay trước
khi triển khai.

## Chạy và kiểm tra

Cần Node.js trong khoảng phiên bản được khai báo ở `package.json`. Với môi
trường có PostgreSQL và các biến `.env` hợp lệ:

```bash
yarn install
yarn develop
```

Strapi chạy ở `http://localhost:1337` theo cấu hình mặc định. Để kiểm tra
build:

```bash
yarn build
```

Compose hiện có có thể kiểm tra cú pháp bằng:

```bash
docker compose config --quiet
```

Compose này là cấu hình độc lập cũ, hiện mở cổng Strapi ra máy chủ; không
dùng nó như cấu hình của hệ thống tích hợp hoặc đưa cổng nội bộ ra Internet.
Không chạy launcher cũ để thay đổi định tuyến Caddy đang phục vụ thực tế.

## Hợp đồng với converter

- Đăng ký công khai không cho phép người dùng tự chọn hoặc nâng vai trò.
- Converter gửi token người dùng cùng bí mật trao đổi giữa các dịch vụ tới điểm cuối
  `/api/auth/converter/verify`; Strapi xác minh token, trạng thái tài khoản,
  phiên bản token và vai trò hiện tại.
- Đăng xuất thu hồi token theo cơ chế phiên bản token. Người dùng cần đăng
  nhập lại sau khi thay đổi cơ chế token.
- Kiểm tra quyền ở giao diện không thay thế cho xác thực và phân quyền phía
  server.

## Tài liệu liên quan

- Đặc tả kiến trúc tích hợp: `../web-tsh/SYSTEM_INTEGRATION_SPEC.md`.
- Đặc tả ứng dụng converter: `../web-tsh/ENROLLMENT_WEB_SPEC.md`.
