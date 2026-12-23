# Báo cáo đóng gói lô TB-TCHQ / TB-CHQ từ PDF gốc customs.gov.vn → hs-code-api

- Danh sách vào: `data/customs/lo/thieu-so-voi-kho-tien-le-2026-12-23.json` — 291 thông báo có trong sổ đăng ký, kho tiền lệ chưa có (khớp số + năm)
- Nội dung đã trích: `data/customs/processed/tb-noi-dung/<slug>.json` (tools/trich-noi-dung-tb.mjs)
- Danh mục đối chiếu: biểu thuế `2026.04.05` của hs-code-api
- Ra: `data/customs/lo/customs-gov-2026-12-23-goi-001.json` — **132 bản ghi vào lô**
- Cần xử tay: **159**

## Giữ lại theo lý do

| Số | Lý do |
|---:|---|
| 15 | đã có trong kho tiền lệ (trùng số + năm; hoặc trùng số + mã với bản ghi kho không ghi năm) |
| 51 | không phải thông báo phân loại / xác định trước mã số (tiêu đề + sổ không ghi mã kết luận) |
| 48 | chưa có PDF gốc trong kho và chưa trích nội dung (cần tải từ customs.gov.vn) |
| 1 | tệp PDF trong kho hỏng, không đọc được |
| 12 | máy không trích được nội dung từ PDF |
| 17 | chưa chắc PDF đã trích đúng là văn bản này (SHA-256 không khớp sổ, số hiệu/năm trong PDF không khớp) |
| 4 | mã kết luận máy đọc từ PDF khác mã sổ đăng ký ghi |
| 4 | chuỗi kết luận đọc từ PDF không khớp Danh mục hàng hoá XNK |
| 2 | chuỗi kết luận dài hơn 1000 ký tự (bên nhận giới hạn reasonVi) — không cắt bớt |
| 2 | không dựng được mô tả hàng sạch từ sổ đăng ký |
| 3 | bộ lọc riêng tư của hs-code-api (lib/privacy-filter.js) chặn — thường là chặn nhầm tên hoá chất / chữ thường; cần người soát bên nhận xác nhận, không lách |

## Vào lô

- 90/TB-CHQ/2025 → 30049099 — Dung dịch xịt mũi Nasatoin Nasal Spray (mã sản phẩm SNS01; thành phần chính Ecto… (chuỗi kết luận giống Danh mục 0.993)
- 91/TB-CHQ/2025 → 38089199 — Miếng dán chống muỗi MozzieGuard+ (làm bằng vải rayon chứa Cellulose 90-97%, tin… (chuỗi kết luận giống Danh mục 0.989)
- 92/TB-CHQ/2025 → 85176249 — Thiết bị truyền nhận dữ liệu gồm 02 thiết bị SFP+ gắn ở hai đầu sợi cáp truyền d… (chuỗi kết luận giống Danh mục 0.994)
- 93/TB-CHQ/2025 → 85258930 — Mô đun camera / Webcam dùng chụp và gửi hình ảnh hàng hóa trên kệ hàng về máy ch… (chuỗi kết luận giống Danh mục 1)
- 94/TB-CHQ/2025 → 85176259 — Bộ cổng nối truyền dẫn tín hiệu và cấp điện cho bảng giá điện tử ESL dạng thanh … (chuỗi kết luận giống Danh mục 0.994)
- 95/TB-CHQ/2025 → 90318090 — Nhẫn thông minh theo dõi sức khỏe đeo ngón tay, không làm từ kim loại quý, đi kè… (chuỗi kết luận giống Danh mục 0.982)
- 96/TB-CHQ/2025 → 22029950 — Thực phẩm bảo vệ sức khỏe Pharmaton Kiddi Syrup (dạng xi-rô, đóng chai 100ml, bổ… (chuỗi kết luận giống Danh mục 0.996)
- 97/TB-CHQ/2025 → 21069071 — Thực phẩm bảo vệ sức khỏe Pharmaton Energy Fizzi (dạng viên nén sủi 4g ± 5%, mỗi… (chuỗi kết luận giống Danh mục 0.995)
- 98/TB-CHQ/2025 → 39076910 — Hạt nhựa PET tái sinh (mã hiệu SKYPET CR SB, dạng hạt thể rắn ~3mm, tỷ trọng 1,3… (chuỗi kết luận giống Danh mục 0.978)
- 99/TB-CHQ/2025 → 84099179 — Cần liên động / Thanh truyền (tên thương mại CONNECTING ROD, mã hiệu 170FAE F1, … (chuỗi kết luận giống Danh mục 1)
- 123/TB-CHQ/2025 → 84818099 — Họng ga xe máy (Throttle body) kèm cảm biến vị trí bướm ga (TPS) và van không tả… (chuỗi kết luận giống Danh mục 0.979)
- 124/TB-CHQ/2025 → 84818099 — Họng ga xe máy (Throttle body) kèm cảm biến vị trí bướm ga và van không tải, khô… (chuỗi kết luận giống Danh mục 0.99)
- 125/TB-CHQ/2025 → 84818099 — Họng ga xe máy (Throttle body) kèm cảm biến vị trí bướm ga và van không tải, khô… (chuỗi kết luận giống Danh mục 0.99)
- 126/TB-CHQ/2025 → 38089910 — DENSIL 220 (thuốc bảo quản gỗ chứa hoạt chất diệt côn trùng và diệt nấm gồm Tebu… (chuỗi kết luận giống Danh mục 1)
- 139/TB-CHQ/2025 → 74102100 — Đồng lá mỏng bằng đồng tinh luyện ký hiệu NFGF-100 (dạng cuộn, chiều dày lớp đồn… (chuỗi kết luận giống Danh mục 1)
- 1150/TB-CHQ/2025 → 85299053 — Bản mạch in đã lắp ráp Source PCB Assembly của mô-đun màn hình OLED 15.6 inch dù… (chuỗi kết luận giống Danh mục 1)
- 1174/TB-CHQ/2025 → 15211000 — Sáp thực vật Carnauba wax làm bóng bánh kẹo tráng đường (mã hiệu Shellglaze CTP;… (chuỗi kết luận giống Danh mục 1)
- 3528/TB-CHQ/2025 → 85371092 — Bộ điều khiển phân tán OptiFlexTM Advanced Equipment Controller (mã hiệu OF022-E… (chuỗi kết luận giống Danh mục 1)
- 3939/TB-CHQ/2025 → 85011099 — Thiết bị tạo chế độ rung Linear Vibrator (Động cơ điện xoay chiều tuyến tính có … (chuỗi kết luận giống Danh mục 0.978)
- 9933/TB-CHQ/2025 → 84798970 — Thiết bị bù áp thủy lực Hydraulic Accumulator (mã hiệu SBO210-2,8E1/112U-210AK; … (chuỗi kết luận giống Danh mục 1)
- 14313/TB-CHQ/2025 → 84814030 — Van an toàn dạng van lò xo hai chiều gắn kèm ống dẫn bằng cao su lưu hóa (mã hiệ… (chuỗi kết luận giống Danh mục 0.976)
- 15805/TB-CHQ/2025 → 21011299 — Cà phê hòa tan sấy phun Spray Dried Instant Coffee mã hiệu SD9010 (90% cà phê hò… (chuỗi kết luận giống Danh mục 0.989)
- 16460/TB-CHQ/2025 → 85366932 — Đầu cắm MX34024NF1 (đầu nối dạng đầu đực-plug 24 chân hợp kim đồng mạ thiếc gắn … (chuỗi kết luận giống Danh mục 0.987)
- 20554/TB-CHQ/2025 → 85318090 — Đèn báo hiệu tín hiệu hành lang không dây dùng trong hệ thống báo gọi y tá, có t… (chuỗi kết luận giống Danh mục 1)
- 23591/TB-CHQ/2025 → 85176259 — Thiết bị liên lạc trong nhà dùng cho hệ thống liên lạc nội bộ hữu tuyến (mã hiệu… (chuỗi kết luận giống Danh mục 0.949)
- 23592/TB-CHQ/2025 → 85176259 — Thiết bị liên lạc trong nhà dùng cho hệ thống liên lạc nội bộ hữu tuyến (mã hiệu… (chuỗi kết luận giống Danh mục 0.959)
- 24781/TB-CHQ/2025 → 85182990 — Loa chưa lắp vào vỏ loa (Unit speaker) dùng để sản xuất loa thanh/soundbar (mã h… (chuỗi kết luận giống Danh mục 1)
- 33593/TB-CHQ/2025 → 85249900 — Module màn hình giấy điện tử (E-paper) kích thước 4.2 inch (mã hiệu Model DVHG04… (chuỗi kết luận giống Danh mục 0.96)
- 35627/TB-CHQ/2025 → 90318090 — Nhẫn thông minh RingConn Gen 2 Air Smart Ring (mã hiệu RCA-02-8; tích hợp cảm bi… (chuỗi kết luận giống Danh mục 0.964)
- 35802/TB-CHQ/2025 → 85366932 — Đầu cắm kết nối/Connector dạng đầu cái (socket) dùng hàn lên bảng mạch in SMD để… (chuỗi kết luận giống Danh mục 0.997)
- 35952/TB-CHQ/2025 → 27075000 — Dung môi thơm C9+ (Dung môi Naphtha (petroleum), hỗn hợp vòng thơm nhẹ, hydro hó… (chuỗi kết luận giống Danh mục 0.959)
- 37692/TB-CHQ/2025 → 85176259 — Thiết bị đeo tay thông minh Huawei Watch 5 phiên bản đường kính 46mm (mã hiệu RT… (chuỗi kết luận giống Danh mục 0.998)
- 37693/TB-CHQ/2025 → 85176259 — Thiết bị đeo tay thông minh Huawei Watch Fit 4 Pro (mã hiệu SYA-B29; màn hình cả… (chuỗi kết luận giống Danh mục 0.997)
- 37694/TB-CHQ/2025 → 85176259 — Thiết bị đeo tay thông minh Huawei Watch Fit 4 phiên bản dây nylon (mã hiệu SYA-… (chuỗi kết luận giống Danh mục 0.995)
- 37695/TB-CHQ/2025 → 85176259 — Thiết bị đeo tay thông minh Huawei Watch Fit 4 phiên bản dây cao su (mã hiệu SYA… (chuỗi kết luận giống Danh mục 0.997)
- 37698/TB-CHQ/2025 → 85414100 — Thanh đèn LED (LED lighting, mã hiệu CPX LED lighting; gồm 32 gói đi-ốt phát qua… (chuỗi kết luận giống Danh mục 0.979)
- 37700/TB-CHQ/2025 → 85444924 — Cáp tín hiệu có lưới, cách điện bằng silicon, 1PR x 1.5mm2 hiệu Benka (mã hiệu B… (chuỗi kết luận giống Danh mục 0.998)
- 37701/TB-CHQ/2025 → 85444924 — Cáp tín hiệu cách điện bằng PE Benka Data & Signal Cable 1PR x 18 AWG (dạng cuộn… (chuỗi kết luận giống Danh mục 0.995)
- 10280/TB-CHQ/2026 → 84713090 — Máy đọc sách Boox Palma 2 Pro (model Palma2 Pro; màn hình mực điện tử E-Ink 6,13… (chuỗi kết luận giống Danh mục 0.997)
- 14742/TB-CHQ/2026 → 63101010 — Mảnh vải vụn từ sợi PA 66 có phủ silicone model PA66-COATED (vải vụn mới 100% từ… (chuỗi kết luận giống Danh mục 0.965)
- 14743/TB-CHQ/2026 → 63101010 — Mảnh vải vụn từ sợi PA 66 không tráng phủ model PA66-NON-COAT (vải vụn mới 100% … (chuỗi kết luận giống Danh mục 0.98)
- 14825/TB-CHQ/2026 → 38089490 — Chế phẩm diệt khuẩn, khử trùng Nipacide BIT 20 Plus (chứa 1,2-Benzisothiazol-3(2… (chuỗi kết luận giống Danh mục 1)
- 14826/TB-CHQ/2026 → 19059090 — Bột chiên giòn Premium Bake SB 050 NE (sản phẩm từ bánh mì đã nướng chín, nghiền… (chuỗi kết luận giống Danh mục 0.964)
- 15378/TB-CHQ/2026 → 90189039 — Máy tiêm gia cầm tự động 3 chức năng Yiyishenghui Integrated Immunization Machin… (chuỗi kết luận giống Danh mục 0.982)
- 15379/TB-CHQ/2026 → 90189039 — Máy tiêm gia cầm tự động 4 chức năng Yiyishenghui Integrated Immunization Machin… (chuỗi kết luận giống Danh mục 1)
- 15382/TB-CHQ/2026 → 30049099 — Thuốc Hirudoid dạng kem bôi ngoài da (100 g kem chứa hoạt chất Mucopolysaccharid… (chuỗi kết luận giống Danh mục 0.98)
- 15384/TB-CHQ/2026 → 84715010 — Bo mạch chủ dành cho máy tính xách tay có chứa CPU (mã hiệu MTM40, dùng cho máy … (chuỗi kết luận giống Danh mục 0.997)
- 16061/TB-CHQ/2026 → 38249999 — Mặt nạ xông hơi mắt MegRhythm loại có hương (mã hiệu MSEM-LA / MSEM-CH / MSEM-OS… (chuỗi kết luận giống Danh mục 0.993)
- 16062/TB-CHQ/2026 → 38249999 — Mặt nạ xông hơi mắt MegRhythm loại không hương (mã hiệu MSEM-US; gồm vải không d… (chuỗi kết luận giống Danh mục 1)
- 16108/TB-CHQ/2026 → 38249999 — Chất ghép nối Silane cho sản phẩm đá nhân tạo GENIOSIL® CS 2 (chế phẩm silan chứ… (chuỗi kết luận giống Danh mục 1)
- 16109/TB-CHQ/2026 → 35069190 — Keo Glue LG-850 (thành phần gồm Methyl Acetate 20%-25%, Ethyl acetate 20%-25%, N… (chuỗi kết luận giống Danh mục 0.997)
- 16110/TB-CHQ/2026 → 35069190 — Keo Glue LG-T-211 (thành phần gồm Styrene/Butadiene Copolymer 10%-20%, Hydrogena… (chuỗi kết luận giống Danh mục 0.993)
- 16181/TB-CHQ/2026 → 85176249 — Thiết bị chuyển mạch C9200L-24T-4G-E (mã hiệu C9200L-24T-4G-E; 24 cổng dữ liệu 1… (chuỗi kết luận giống Danh mục 0.998)
- 16252/TB-CHQ/2026 → 85044040 — Thiết bị sạc không dây đôi (tên thương mại ACC HHP,CHARGING PAD,E ENG,UNIT; mã h… (chuỗi kết luận giống Danh mục 0.986)
- 16379/TB-CHQ/2026 → 84158197 — Hệ thống điều hòa không khí Inverter đa năng dành cho nhà ở (hệ thống điều hòa k… (chuỗi kết luận giống Danh mục 0.994)
- 16407/TB-CHQ/2026 → 21069099 — Cao cô đặc xương ngựa bạch (Equus ferus caballus; dạng bánh/cao đặc màu nâu; chứ… (chuỗi kết luận giống Danh mục 1)
- 16555/TB-CHQ/2026 → 87141040 — Trục đầu ra từ puly thứ cấp (Driven Pulley shaft, mã hiệu 1A005707; thân trục hì… (chuỗi kết luận giống Danh mục 0.989)
- 16658/TB-CHQ/2026 → 38159000 — chất khơi mào phản ứng (mã hiệu Trigonox 93; thành phần theo trọng lượng gồm Ter… (chuỗi kết luận giống Danh mục 1)
- 16749/TB-CHQ/2026 → 30042079 — Thuốc kê đơn viên đặt âm đạo Canvey (mỗi viên 2000 mg chứa Metronidazole 225 mg,… (chuỗi kết luận giống Danh mục 0.991)
- 16859/TB-CHQ/2026 → 39031990 — Polystyrene ở dạng cục (Polystyrene lumps; dạng khối rắn màu trắng, không xốp, k… (chuỗi kết luận giống Danh mục 1)
- 17344/TB-CHQ/2026 → 35069190 — Băng keo hai mặt DS10A1 (Double-sided Adhesive Tape DS10A1; dạng cuộn jumbo bán … (chuỗi kết luận giống Danh mục 0.997)
- 17345/TB-CHQ/2026 → 35069190 — Băng keo hai mặt DS10G (Double-sided Adhesive Tape DS10G; dạng cuộn jumbo bán th… (chuỗi kết luận giống Danh mục 1)
- 17393/TB-CHQ/2026 → 84368011 — Máy phủ hóa chất bảo vệ thực vật hoặc polymer dạng lỏng lên bề mặt hạt giống (SE… (chuỗi kết luận giống Danh mục 0.993)
- 17459/TB-CHQ/2026 → 85437090 — Thiết bị trộn nhiều loại tần số tín hiệu truyền hình thành một tín hiệu (Combine… (chuỗi kết luận giống Danh mục 0.986)
- 17478/TB-CHQ/2026 → 85176249 — Máy chủ tịch dùng cho hệ thống hội thảo kỹ thuật số (Chairman unit, mã hiệu TS-D… (chuỗi kết luận giống Danh mục 0.997)
- 17479/TB-CHQ/2026 → 85369094 — Đầu nối thử nghiệm điện dạng gắn bề mặt (SMT Test Terminal, mã hiệu S2761-46R; c… (chuỗi kết luận giống Danh mục 0.994)
- 17480/TB-CHQ/2026 → 85365051 — Công tắc nhấn điện cơ bật nhanh loại dán bề mặt (Tact Switch SMD, mã hiệu JTP113… (chuỗi kết luận giống Danh mục 0.983)
- 17494/TB-CHQ/2026 → 74102100 — Đồng lá mỏng bằng đồng tinh luyện đã bồi dùng chắn nhiễu điện từ (mã hiệu HSF-US… (chuỗi kết luận giống Danh mục 0.988)
- 17578/TB-CHQ/2026 → 33021030 — Hương liệu thực phẩm giống tự nhiên (mã hiệu GRILLED SQUID LEG FLAVOR S2601107; … (chuỗi kết luận giống Danh mục 0.996)
- 17694/TB-CHQ/2026 → 84715090 — Máy chủ (server) Dell PowerEdge R770 khung 2U (2 x CPU Intel Xeon 6507P, RAM 64 … (chuỗi kết luận giống Danh mục 1)
- 17719/TB-CHQ/2026 → 74071041 — Thanh dẫn điện hai lớp nhôm bọc đồng chưa cách điện (Copper clad aluminum flat b… (chuỗi kết luận giống Danh mục 0.986)
- 17787/TB-CHQ/2026 → 85045010 — Cuộn cảm đa chức năng dùng cho điện thoại thông minh (ANTENNA COIL-NFC/MST/WPC S… (chuỗi kết luận giống Danh mục 1)
- 17792/TB-CHQ/2026 → 30049099 — Thuốc nhỏ mắt Levo JP Eye Drops 0.5% dạng dung dịch (mỗi lọ 5 mL chứa Levofloxac… (chuỗi kết luận giống Danh mục 0.984)
- 18075/TB-CHQ/2026 → 22029950 — Yến chưng đường phèn (thực phẩm chế biến sẵn dạng nước uống dùng trực tiếp không… (chuỗi kết luận giống Danh mục 1)
- 18100/TB-CHQ/2026 → 22029950 — Nước yến đường phèn (thực phẩm chế biến sẵn dạng lỏng sệt dùng trực tiếp không c… (chuỗi kết luận giống Danh mục 1)
- 18134/TB-CHQ/2026 → 85437030 — Máy đọc sách điện tử Kindle Paperwhite Signature Edition (model SA569P, hàng mới… (chuỗi kết luận giống Danh mục 0.989)
- 18154/TB-CHQ/2026 → 84241090 — Bộ linh kiện đồng bộ dùng để sản xuất bình chữa cháy khí CO2 MT3 (3 kg) ở dạng c… (chuỗi kết luận giống Danh mục 1)
- 18155/TB-CHQ/2026 → 84241090 — Bình chữa cháy bột khô ABC 8kg bán thành phẩm ở dạng chưa lắp ráp, tháo rời (mã … (chuỗi kết luận giống Danh mục 1)
- 18873/TB-CHQ/2026 → 90318090 — Bộ vòng thử cỡ ngón tay dùng với nhẫn thông minh (Galaxy Ring Size Kit For Galax… (chuỗi kết luận giống Danh mục 0.988)
- 19488/TB-CHQ/2026 → 85369094 — Vỏ hộp bộ điều khiển điện tử trong hệ thống phanh ABS của xe máy (Housing, ECU, … (chuỗi kết luận giống Danh mục 0.992)
- 20274/TB-CHQ/2026 → 76169990 — Tấm nhôm hợp kim hình tam giác vuông mạ niken bề mặt, mã hiệu 401028050-GP2 (kíc… (chuỗi kết luận giống Danh mục 0.957)
- 20695/TB-CHQ/2026 → 39074000 — Hạt nhựa tái sinh Polycarbonate mã hiệu MJ-314, dạng nguyên sinh, dạng hạt (100%… (chuỗi kết luận giống Danh mục 0.959)
- 20862/TB-CHQ/2026 → 74102100 — Đồng lá mỏng bằng đồng tinh luyện mạ niken đã được bồi lớp cách điện epoxy + car… (chuỗi kết luận giống Danh mục 1)
- 20863/TB-CHQ/2026 → 74102100 — Đồng lá mỏng bằng đồng tinh luyện mạ niken đã được bồi lớp cách điện epoxy + car… (chuỗi kết luận giống Danh mục 1)
- 20879/TB-CHQ/2026 → 30049059 — thuốc viên nang mềm Sinupan Forte 200mg (hoạt chất chính Cineol 200mg từ tinh dầ… (chuỗi kết luận giống Danh mục 0.987)
- 20996/TB-CHQ/2026 → 95030099 — Bộ thực hành AI nâng cao dùng cho cấp THCS (AI Advanced Kit for Secondary School… (chuỗi kết luận giống Danh mục 0.995)
- 21112/TB-CHQ/2026 → 85444922 — Cáp điện ALVSH035F (cấu tạo 01 lõi nhôm dẫn điện đường kính 0,75~0,79 mm gồm 19 … (chuỗi kết luận giống Danh mục 0.994)
- 21113/TB-CHQ/2026 → 85167990 — Thiết bị thổi khí nóng cầm tay gia dụng (Hot air blower, mã hiệu DS-19, điện áp … (chuỗi kết luận giống Danh mục 0.997)
- 21114/TB-CHQ/2026 → 87089980 — Cụm mô-đun đầu xe hoàn thiện (FRT END MODULE / Cụm FEM, mã hiệu 64100-P6000TC, k… (chuỗi kết luận giống Danh mục 1)
- 21129/TB-CHQ/2026 → 28111100 — Chất làm sạch bề mặt kim loại (BONDERITE C-IC 120WN 1000KG ACID CLEANER, mã hiệu… (chuỗi kết luận giống Danh mục 0.977)
- 21130/TB-CHQ/2026 → 90318090 — Thiết bị trung tâm của hệ thống đo lường và kiểm tra hình ảnh công nghiệp (Visio… (chuỗi kết luận giống Danh mục 0.982)
- 21132/TB-CHQ/2026 → 85044019 — Bộ nguồn chuyển mạch dùng cho máy tính (Power Supply Unit, bản mạch PCB FR-4 4 l… (chuỗi kết luận giống Danh mục 0.991)
- 21133/TB-CHQ/2026 → 85044019 — Module nguồn (Power Module) sử dụng trong hệ thống cung cấp nguồn chuyên dụng ch… (chuỗi kết luận giống Danh mục 0.991)
- 21168/TB-CHQ/2026 → 85044019 — Thiết bị cung cấp nguồn cho máy chủ (Power Supply Unit for Server, công suất tối… (chuỗi kết luận giống Danh mục 0.982)
- 21205/TB-CHQ/2026 → 15179050 — Chất béo bánh kẹo Wilfil 420 (100% phân đoạn dầu hạt cọ đã tinh chế, tẩy trắng, … (chuỗi kết luận giống Danh mục 0.976)
- 21662/TB-CHQ/2026 → 29053900 — 1,4-Butanediol (BDO, Bio-BDO® C4H10O2, CAS 110-63-4, độ tinh khiết > 99%, dạng l… (chuỗi kết luận giống Danh mục 1)
- 21728/TB-CHQ/2026 → 30049099 — Thuốc kê đơn OLESOM T (mỗi 5 ml siro chứa Terbutaline sulfate BP 1,5 mg và Guaif… (chuỗi kết luận giống Danh mục 0.984)
- 21794/TB-CHQ/2026 → 42021990 — Hộp carton bằng bột giấy nén MPP Cushion (mã hiệu GWOVR/HKX7F, kích thước 396x27… (chuỗi kết luận giống Danh mục 0.991)
- 22012/TB-CHQ/2026 → 32089090 — Chất xử lý bề mặt giày Treatment Agent RB-76 (thành phần: N-Heptane 15%-25%, Eth… (chuỗi kết luận giống Danh mục 1)
- 22272/TB-CHQ/2026 → 85044090 — Mô-đun nguồn cho trạm sạc xe điện (EV POWER MODULE, công suất tối đa 30 kW, chuy… (chuỗi kết luận giống Danh mục 0.993)
- 22273/TB-CHQ/2026 → 85176259 — Module truyền nhận tín hiệu vô tuyến không dây (LoRa Module, Model TLT01CSI; bản… (chuỗi kết luận giống Danh mục 0.989)
- 22274/TB-CHQ/2026 → 85176259 — Module truyền nhận tín hiệu Bluetooth/Wi-Fi (Model CM01WTA01M, Product Code CM01… (chuỗi kết luận giống Danh mục 0.998)
- 22294/TB-CHQ/2026 → 38089990 — Chất bảo quản dựa trên benzisothiazolinone và methylisothiazolinone Preventol BM… (chuỗi kết luận giống Danh mục 1)
- 22341/TB-CHQ/2026 → 39069099 — Super Absorbent Polymer (SAP, mã hiệu Super Absorbent Polymer CV30W, thành phần … (chuỗi kết luận giống Danh mục 0.963)
- 22371/TB-CHQ/2026 → 84733090 — Mô-đun đèn nền (Backlight Module) của bàn phím máy tính, mã hiệu D90/D100 Backli… (chuỗi kết luận giống Danh mục 1)
- 22419/TB-CHQ/2026 → 40051090 — Cao su hỗn hợp chưa lưu hóa dạng tấm (Compounding Masterbatch; gồm cao su butadi… (chuỗi kết luận giống Danh mục 0.978)
- 22556/TB-CHQ/2026 → 85176259 — Thiết bị đeo tay thông minh Watch GT 6 phiên bản đường kính 41mm (mã hiệu KSU-B1… (chuỗi kết luận giống Danh mục 0.994)
- 22583/TB-CHQ/2026 → 22029950 — Thực phẩm bổ sung Sữa chua uống Vilac (Vilac yogurt drink, dạng lỏng 110 mL/túi … (chuỗi kết luận giống Danh mục 0.996)
- 22584/TB-CHQ/2026 → 32082090 — Hóa chất COS-540 dạng lỏng (tên thương mại và mã hiệu COS-540, thành phần gồm Ac… (chuỗi kết luận giống Danh mục 0.996)
- 22687/TB-CHQ/2026 → 38249999 — Chế phẩm Energydot (tên thương mại Energydot, không có mã hiệu, dạng dung dịch m… (chuỗi kết luận giống Danh mục 0.99)
- 22772/TB-CHQ/2026 → 85167990 — Máy trị liệu nhiệt cứu Model LJ-001 (thiết bị cơ điện hoạt động bằng pin gồm 02 … (chuỗi kết luận giống Danh mục 0.994)
- 22776/TB-CHQ/2026 → 85167990 — Thiết bị điện tử đặt chân iTera-Bio Foot Massager Model JC-02A (điện áp 220-240V… (chuỗi kết luận giống Danh mục 0.989)
- 22894/TB-CHQ/2026 → 85444922 — Cáp điện CIVUS 0.35 BE (cáp cách điện bằng nhựa plastic PVC không có vỏ bọc chốn… (chuỗi kết luận giống Danh mục 0.972)
- 22930/TB-CHQ/2026 → 68159100 — Cát vệ sinh ít bụi dành cho mèo chứa xơ đậu (thành phần: Dolomite 48%, Pea fiber… (chuỗi kết luận giống Danh mục 0.977)
- 22981/TB-CHQ/2026 → 23099020 — Thức ăn bổ sung dạng hỗn hợp chứa axit hữu cơ dùng bổ sung vào nước uống và thức… (chuỗi kết luận giống Danh mục 0.969)
- 23022/TB-CHQ/2026 → 23099020 — Thức ăn chăn nuôi bổ sung dạng hỗn hợp axit hữu cơ (tên thương mại FORMI STABLE,… (chuỗi kết luận giống Danh mục 0.969)
- 23039/TB-CHQ/2026 → 85444924 — Cáp tín hiệu có chống nhiễu 1PR x 1.5mm2, cách điện bằng nhựa PE (lớp vỏ ngoài b… (chuỗi kết luận giống Danh mục 1)
- 23040/TB-CHQ/2026 → 85444924 — Cáp mạng Lan UTP Cat6 4X2X24 AWG (bên ngoài là lớp vỏ nhựa; bên trong gồm 04 cặp… (chuỗi kết luận giống Danh mục 0.989)
- 23041/TB-CHQ/2026 → 85444924 — Cáp tín hiệu 1PR x 18AWG, cách điện bằng nhựa PE (bên ngoài là lớp vỏ nhựa; bên … (chuỗi kết luận giống Danh mục 1)
- 23042/TB-CHQ/2026 → 85444924 — Cáp tín hiệu có chống nhiễu 1PR x 1.5mm2, cách điện bằng cao su silicon chống ch… (chuỗi kết luận giống Danh mục 0.998)
- 23043/TB-CHQ/2026 → 85444924 — Cáp tín hiệu có chống nhiễu 1PR x 1.0mm2, cách điện bằng cao su silicon chống ch… (chuỗi kết luận giống Danh mục 0.991)
- 23161/TB-CHQ/2026 → 32082090 — Hóa chất JS-12000 dạng lỏng (Adhesion Raw Material, mã hiệu JS-12000, đóng gói 1… (chuỗi kết luận giống Danh mục 0.996)
- 23282/TB-CHQ/2026 → 33021030 — Hương vải (tên thương mại LYCHEE FLAVOR S2313394, mã hiệu S2313394, dạng chất lỏ… (chuỗi kết luận giống Danh mục 0.996)
- 23406/TB-CHQ/2026 → 39076990 — Vảy nhựa PET rửa nóng-trong suốt (Hot washed PET Flake-clear primary form, mã hi… (chuỗi kết luận giống Danh mục 0.991)
- 23407/TB-CHQ/2026 → 29362800 — Thực phẩm bảo vệ sức khỏe BIOCARE VITAMIN E 400 IU (dạng viên nang mềm, khối lượ… (chuỗi kết luận giống Danh mục 0.986)
- 23449/TB-CHQ/2026 → 33021030 — Hương chanh (LEMON FLAVOR FT02171033, dạng chất lỏng không màu đến nâu nhạt, mùi… (chuỗi kết luận giống Danh mục 0.996)
- 23450/TB-CHQ/2026 → 33021030 — Hương bạc hà (COOLING FLAVOR MT 02561001, dạng chất lỏng không màu đến vàng nhạt… (chuỗi kết luận giống Danh mục 0.979)
- 23490/TB-CHQ/2026 → 33021030 — Hương bắp rang caramel (tên thương mại CARAMEL POPCORN FLAVOR S2503913, mã hiệu … (chuỗi kết luận giống Danh mục 1)
- 23491/TB-CHQ/2026 → 85414100 — Mô đun đi-ốt phát quang (tên tiếng Anh Led module, mã sản phẩm TROOPER 5B, cụm đ… (chuỗi kết luận giống Danh mục 0.99)
- 23872/TB-CHQ/2026 → 85176259 — Module giao tiếp kỹ thuật số (Digital Communication Module-DCM, mã hiệu SC8080, … (chuỗi kết luận giống Danh mục 0.995)
- 23941/TB-CHQ/2026 → 33021030 — Hương caramel (tên thương mại CARAMEL FLAVOR S2503915, mã hiệu S2503915, dạng ch… (chuỗi kết luận giống Danh mục 1)
- 24035/TB-CHQ/2026 → 76012000 — Thỏi hợp kim nhôm (Aluminium Alloy Ingot, thỏi nhôm hợp kim chưa gia công, dạng … (chuỗi kết luận giống Danh mục 0.961)

## Cần xử tay

Mỗi mục: mở PDF gốc, đọc toàn văn, sửa ở NGUỒN (sổ đăng ký / tải lại PDF / sửa tool) rồi chạy lại — không sửa tay tệp lô.

### đã có trong kho tiền lệ (trùng số + năm; hoặc trùng số + mã với bản ghi kho không ghi năm) (15)

- 88/TB-CHQ/2025 — kho đã có 88/TB-CHQ → 58063290 (bản ghi kho không ghi năm)
- 89/TB-CHQ/2025 — kho đã có 89/TB-CHQ → 85176243 (bản ghi kho không ghi năm)
- 350/TB-CHQ/2025 — kho đã có 350/TB-CHQ → 84715010 (bản ghi kho không ghi năm)
- 351/TB-CHQ/2025 — kho đã có 351/TB-CHQ → 84715090 (bản ghi kho không ghi năm)
- 354/TB-CHQ/2025 — kho đã có 354/TB-CHQ → 85444299 (bản ghi kho không ghi năm)
- 358/TB-CHQ/2025 — kho đã có 358/TB-CHQ → 90258000 (bản ghi kho không ghi năm)
- 379/TB-CHQ/2025 — kho đã có 379/TB-CHQ → 84818099 (bản ghi kho không ghi năm)
- 381/TB-CHQ/2025 — kho đã có 381/TB-CHQ → 83021000 (bản ghi kho không ghi năm)
- 382/TB-CHQ/2025 — kho đã có 382/TB-CHQ → 94017100 (bản ghi kho không ghi năm)
- 1151/TB-CHQ/2025 — kho đã có 1151/TB-CHQ → 85366992 (bản ghi kho không ghi năm)
- 1152/TB-CHQ/2025 — kho đã có 1152/TB-CHQ → 85366992 (bản ghi kho không ghi năm)
- 3328/TB-CHQ/2025 — kho đã có 3328/TB-CHQ → 85182110 (bản ghi kho không ghi năm)
- 13273/TB-CHQ/2026 — kho đã có 13273/TB-CHQ → 63079090 (bản ghi kho không ghi năm)
- 13274/TB-CHQ/2026 — kho đã có 13274/TB-CHQ → 63079090 (bản ghi kho không ghi năm)
- 13329/TB-CHQ/2026 — kho đã có 13329/TB-CHQ → 85044090 (bản ghi kho không ghi năm)

### không phải thông báo phân loại / xác định trước mã số (tiêu đề + sổ không ghi mã kết luận) (51)

- 315/TB-TCHQ/2023 — V/v Thực hiện Thông tư số 31/2022/TT-BTC ngày 08/06/2022 và các nghị định Biểu thuế
- 596/TB-TCHQ/2023 — V/v Chính sách thuế đối với hàng tái nhập của …
- 3173/TB-TCHQ/2023 — Thực hiện Nghị định số 26/2023/NĐ-CP và Quyết định số 15/2023/QĐ-TTg ngày 31/5/2023 về biể
- 3431/TB-TCHQ/2023 — Thực hiện Nghị định số 44/2023/NĐ-CP
- 5003/TB-TCHQ/2023 — V/v Thuế GTGT thiết bị điện (…
- 5159/TB-TCHQ/2023 — V/v Thuế GTGT phụ tùng và linh kiện phần cứng, điện tử (…
- 5160/TB-TCHQ/2023 — V/v Thuế GTGT thiết bị điện (…
- 5161/TB-TCHQ/2023 — V/v Thuế GTGT sản phẩm hóa chất (…
- 5675/TB-TCHQ/2023 — V/v Vướng mắc mặt hàng đá (…
- 5980/TB-TCHQ/2023 — V/v Hàng nhập khẩu để SXXK (…
- 6027/TB-TCHQ/2023 — V/v Thuế GTGT bộ đầu nối điện (…
- 87/TB-TCHQ/2024 — V/v Thuế TTĐB xe ô tô PHEV (…
- 92/TB-TCHQ/2024 — V/v Thuế GTGT hóa chất cơ bản và sản phẩm hóa chất (…
- 355/TB-TCHQ/2024 — V/v Hàng hóa nhập khẩu tái xuất (…
- 377/TB-TCHQ/2024 — V/v Chính sách thuế đối với hàng hóa nhập khẩu của DNCX (…
- 428/TB-TCHQ/2024 — V/v Chính sách thuế hàng hóa nhập khẩu sau đó tái xuất (…
- 905/TB-TCHQ/2024 — V/v Thuế GTGT mặt hàng thiết bị điện tử chuyên dùng (…
- 918/TB-TCHQ/2024 — V/v Thuế GTGT hàng nhập khẩu (…; …
- 919/TB-TCHQ/2024 — V/v Thuế GTGT theo Nghị định số 94/2023/NĐ-CP (…
- 963/TB-TCHQ/2024 — V/v Hàng hóa nhập khẩu để sản xuất xuất khẩu giao gia công lại (…
- 967/TB-TCHQ/2024 — V/v Thuế GTGT kim loại và sản phẩm từ kim loại đúc sẵn (…
- 1008/TB-TCHQ/2024 — V/v Hàng hóa tạm nhập miễn thuế thay đổi mục đích sử dụng (…
- 1286/TB-TCHQ/2024 — V/v Thuế GTGT theo Nghị định số 94/2023/NĐ-CP (…
- 1542/TB-TCHQ/2024 — V/v Thuế GTGT mặt hàng thiết bị điện tử chuyên dùng (…
- 1664/TB-TCHQ/2024 — V/v Thuế GTGT mặt hàng thiết bị điện tử gia dụng (…
- 1877/TB-TCHQ/2024 — Trao đổi thông tin hàng hóa
- 1879/TB-TCHQ/2024 — V/v Vướng mắc thuế nhập khẩu chà là sấy dẻo (…
- 2255/TB-TCHQ/2024 — V/v Thuế GTGT theo Nghị định số 94/2023/NĐ-CP (…
- 2269/TB-TCHQ/2024 — V/v Thủ tục hải quan, hoàn thuế NK (…
- 3037/TB-TCHQ/2024 — V/v Thuế GTGT hóa chất cơ bản và sản phẩm hóa chất (…
- 3702/TB-TCHQ/2024 — V/v Chính sách thuế hàng hóa xuất khẩu (…
- 3828/TB-TCHQ/2024 — Bổ sung Tuyển tập ý kiến phân loại của WCO tại phiên họp lần thứ 73
- 4151/TB-TCHQ/2024 — V/v Thủ tục hải quan, chính sách thuế (…
- 5262/TB-TCHQ/2024 — V/v Hoàn thuế nhập khẩu (…
- 5639/TB-CHQ/2025 — Thông báo việc phát hành tem điện tử rượu nhập khẩu
- 11801/TB-CHQ/2025 — Thông báo về thông tin tài khoản thu NSNN (mã cơ quan hải quan, tài khoản chuyên thu, tạm
- 12377/TB-CHQ/2025 — Thông báo về thông tin tài khoản thu NSNN (cập nhật sửa đổi, bổ sung thông tin thu một số
- 13961/TB-CHQ/2025 — Thông báo về việc thay đổi địa chỉ Trụ sở làm việc do điều chỉnh địa giới hành chính
- 17501/TB-CHQ/2025 — Thông báo về thông tin tài khoản thu NSNN (cập nhật sửa đổi, bổ sung thông tin thu một số
- 20117/TB-CHQ/2025 — Thông báo việc phát hành Tem điện tử rượu nhập khẩu
- 27091/TB-CHQ/2025 — Thông báo về thông tin tài khoản thu NSNN (cập nhật sửa đổi, bổ sung thông tin thu của Hải
- 35822/TB-CHQ/2025 — Thông báo việc phát hành ấn chỉ nghiệp vụ hải quan
- 13582/TB-CHQ/2026 — Thông báo việc phát hành Tem điện tử rượu nhập khẩu
- 16016/TB-CHQ/2026 — Thông báo về thông tin mã đơn vị quan hệ ngân sách của Đội Thông quan, Chi cục Hải quan kh
- 16496/TB-CHQ/2026 — Thông báo về thông tin tài khoản thu NSNN (Đội Thông quan thuộc Chi cục HQKV III)
- 16753/TB-CHQ/2026 — Thông báo về thông tin tài khoản thu NSNN (Chi cục HQKV XV)
- 17920/TB-CHQ/2026 — Thông báo về thông tin tài khoản thu NSNN (các đơn vị Hải quan thống nhất 1 mã từ 01/07/20
- 18689/TB-CHQ/2026 — Thông báo việc phát hành ấn chỉ bán thu tiền
- 20245/TB-CHQ/2026 — Thông báo việc phát hành ấn chỉ bán thu tiền
- 21582/TB-CHQ/2026 — Thông báo về việc triển khai thực hiện Nghị định số 286/2026/NĐ-CP ngày 17/7/2026 của Chín
- 22660/TB-CHQ/2026 — Thông báo việc phát hành ấn chỉ bán thu tiền

### chưa có PDF gốc trong kho và chưa trích nội dung (cần tải từ customs.gov.vn) (48)

- 8195/TB-TCHQ/2018 — sổ ghi mã 42029190
- 21409/TB-TCHQ/2018 — sổ ghi mã 39269099
- 21902/TB-TCHQ/2018 — sổ ghi mã 38249099
- 36635/TB-TCHQ/2018 — sổ ghi mã 69072110
- 43204/TB-TCHQ/2018 — sổ ghi mã 48026231
- 44918/TB-TCHQ/2018 — sổ ghi mã 38249999
- 94719/TB-TCHQ/2018 — sổ ghi mã 44123900
- 23937/TB-TCHQ/2019 — sổ ghi mã 68118220
- 1754/TB-TCHQ/2020 — sổ ghi mã 72092610
- 1953/TB-TCHQ/2020 — Phân loại mã HS theo tracuuhs.com (7100...)
- 6735/TB-TCHQ — Thông báo kết quả phân loại đối với hàng hoá xuất khẩu, nhập khẩu (màng nhựa phức hợp PP/P
- 149/TB-TCHQ/2023 — Đính chính Thông báo kết quả xác định trước mã số
- 2653/TB-TCHQ/2023 — Kết quả xác định trước mã số
- 2714/TB-TCHQ/2023 — V/v Hướng dẫn mã HS (…
- 4128/TB-TCHQ/2023 — Kết quả xác định trước mã số
- 4539/TB-TCHQ/2023 — Kết quả xác định trước mã số
- 12014/TB-TCHQ/2023 — sổ ghi mã 73261900
- 12015/TB-TCHQ/2023 — sổ ghi mã 73261900
- 22016/TB-TCHQ/2023 — sổ ghi mã 73261900
- 99899/TB-TCHQ/2023 — sổ ghi mã 39269099
- 233/TB-TCHQ/2024 — Đính chính Thông báo kết quả xác định trước mã số
- 1894/TB-TCHQ/2024 — Kết quả xác định trước mã số
- 3825/TB-TCHQ/2024 — V/v Phân loại hàng hóa và áp dụng chính sách thuế VAT (…
- 4079/TB-TCHQ/2024 — V/v Phân loại hàng hóa (…
- 15971/TB-TCHQ/2024 — sổ ghi mã 39269093
- 16011/TB-TCHQ/2024 — sổ ghi mã 39269093
- 122/TB-CHQ/2025 — sổ ghi mã 21069059
- 355/TB-CHQ/2025 — sổ ghi mã 27079990
- 1175/TB-CHQ/2025 — sổ ghi mã 21069072
- 1413/TB-CHQ/2025 — sổ ghi mã 35051010
- 2382/TB-CHQ/2025 — sổ ghi mã 21039019
- 2666/TB-CHQ/2025 — sổ ghi mã 39021040
- 2684/TB-CHQ/2025 — sổ ghi mã 39023090
- 3265/TB-CHQ/2025 — sổ ghi mã 73121099
- 4449/TB-CHQ/2025 — sổ ghi mã 27101989
- 20553/TB-CHQ/2025 — sổ ghi mã 33021030
- 20966/TB-CHQ/2025 — sổ ghi mã 19021100
- 24068/TB-CHQ/2025 — sổ ghi mã 30049099
- 24069/TB-CHQ/2025 — sổ ghi mã 30049099
- 26287/TB-CHQ/2025 — sổ ghi mã 22029950
- 30872/TB-CHQ/2025 — sổ ghi mã 30051010
- 32816/TB-CHQ/2025 — sổ ghi mã 39014000
- 32817/TB-CHQ/2025 — sổ ghi mã 39014000
- 1288/TB-TCHQ/2026 — sổ ghi mã 38249999
- 1633/TB-CHQ/2026 — sổ ghi mã 27101299
- 2840/TB-TCHQ/2026 — sổ ghi mã 15030090
- 2841/TB-TCHQ/2026 — sổ ghi mã 29161900
- 2843/TB-TCHQ/2026 — sổ ghi mã 38249099

### tệp PDF trong kho hỏng, không đọc được (1)

- 15746/TB-CHQ/2026 — không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …"; không tìm thấy tên hàng lẫn đặc tính hàng hóa

### máy không trích được nội dung từ PDF (12)

- 5684/TB-CHQ/2025 — không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …"
- 16776/TB-CHQ/2026 — không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …"
- 16778/TB-CHQ/2026 — không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …"
- 18737/TB-CHQ/2026 — không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …"
- 18772/TB-CHQ/2026 — không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …"
- 19411/TB-CHQ/2026 — không tìm thấy tên hàng lẫn đặc tính hàng hóa
- 19489/TB-CHQ/2026 — không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …"
- 20717/TB-CHQ/2026 — không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …"; không tìm thấy tên hàng lẫn đặc tính hàng hóa
- 21221/TB-CHQ/2026 — không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …"
- 22557/TB-CHQ/2026 — PDF không chứa số hiệu đã yêu cầu (22557; trong PDF đọc được: 22997)
- 23123/TB-CHQ/2026 — PDF không chứa số hiệu đã yêu cầu (23123; trong PDF đọc được: 22584)
- 23454/TB-CHQ/2026 — không tìm thấy mã kết luận 8 số

### chưa chắc PDF đã trích đúng là văn bản này (SHA-256 không khớp sổ, số hiệu/năm trong PDF không khớp) (17)

- 5110/TB-TCHQ/2018 — sha256_khop_so=không có, so_hieu_khop=true, năm trong PDF=2014, năm sổ=2018
- 1507/TB-TCHQ/2023 — sha256_khop_so=không có, so_hieu_khop=không đọc được, năm trong PDF=2014, năm sổ=2023
- 4270/TB-TCHQ/2023 — sha256_khop_so=không có, so_hieu_khop=true, năm trong PDF=2014, năm sổ=2023
- 1138/TB-TCHQ/2024 — sha256_khop_so=không có, so_hieu_khop=không đọc được, năm trong PDF=2014, năm sổ=2024
- 2818/TB-TCHQ/2024 — sha256_khop_so=không có, so_hieu_khop=không đọc được, năm trong PDF=2014, năm sổ=2024
- 2819/TB-TCHQ/2024 — sha256_khop_so=không có, so_hieu_khop=true, năm trong PDF=2014, năm sổ=2024
- 2820/TB-TCHQ/2024 — sha256_khop_so=không có, so_hieu_khop=không đọc được, năm trong PDF=2014, năm sổ=2024
- 2821/TB-TCHQ/2024 — sha256_khop_so=không có, so_hieu_khop=không đọc được, năm trong PDF=2014, năm sổ=2024
- 2822/TB-TCHQ/2024 — sha256_khop_so=không có, so_hieu_khop=không đọc được, năm trong PDF=2014, năm sổ=2024
- 3610/TB-TCHQ/2024 — sha256_khop_so=không có, so_hieu_khop=không đọc được, năm trong PDF=2014, năm sổ=2024
- 3611/TB-TCHQ/2024 — sha256_khop_so=không có, so_hieu_khop=không đọc được, năm trong PDF=2014, năm sổ=2024
- 3612/TB-TCHQ/2024 — sha256_khop_so=không có, so_hieu_khop=không đọc được, năm trong PDF=2014, năm sổ=2024
- 3613/TB-TCHQ/2024 — sha256_khop_so=không có, so_hieu_khop=không đọc được, năm trong PDF=2014, năm sổ=2024
- 3615/TB-TCHQ/2024 — sha256_khop_so=không có, so_hieu_khop=không đọc được, năm trong PDF=2014, năm sổ=2024
- 4131/TB-TCHQ/2024 — sha256_khop_so=không có, so_hieu_khop=không đọc được, năm trong PDF=2014, năm sổ=2024
- 4006/TB-TCHQ/2026 — sha256_khop_so=không có, so_hieu_khop=không đọc được, năm trong PDF=không đọc được, năm sổ=2026
- 12578/TB-CHQ/2026 — sha256_khop_so=không có, so_hieu_khop=không đọc được, năm trong PDF=2026, năm sổ=2026

### mã kết luận máy đọc từ PDF khác mã sổ đăng ký ghi (4)

- 3526/TB-CHQ/2025 — PDF đọc 88371092, sổ ghi 85371092
- 20860/TB-CHQ/2026 — PDF đọc 39205990, sổ ghi 39205900
- 21201/TB-CHQ/2026 — PDF đọc 39190092, sổ ghi 39199092
- 22555/TB-CHQ/2026 — PDF đọc 85116259, sổ ghi 85176259

### chuỗi kết luận đọc từ PDF không khớp Danh mục hàng hoá XNK (4)

- 10235/TB-CHQ/2025 — đoạn mã số 8534.00.20 “- Hai mặt”: chữ đọc được không khớp Danh mục (giống 0.43 < 0.6)
- 12394/TB-CHQ/2025 — đoạn mã số 8480.20.00 “- Đế khuôn”: chữ đọc được không khớp Danh mục (giống -0.13 < 0.6)
- 19307/TB-CHQ/2025 — đoạn mã số 2710.19.89 “- - - Dầu trung khác và các chế phẩm”: chữ đọc được không khớp Danh mục (giống -0.48 < 0.6)
- 23348/TB-CHQ/2026 — chuỗi kết luận đọc được chỉ giống Danh mục 0.84 < 0.85 (đọc: "thuộc nhóm 8539 “Bóng đèn dây tóc hoặc bóng đèn phóng điện, kế cả đèn pha găn kín và bóng …")

### chuỗi kết luận dài hơn 1000 ký tự (bên nhận giới hạn reasonVi) — không cắt bớt (2)

- 155/TB-CHQ/2025 — 1109 ký tự
- 25954/TB-CHQ/2025 — 1041 ký tự

### không dựng được mô tả hàng sạch từ sổ đăng ký (2)

- 3264/TB-CHQ/2025 — mô tả từ sổ còn tên nhà sản xuất ("Miller") ngoài mệnh đề nhà sản xuất
- 11911/TB-CHQ/2025 — mô tả từ sổ còn tên nhà sản xuất ("Panasonic") ngoài mệnh đề nhà sản xuất

### bộ lọc riêng tư của hs-code-api (lib/privacy-filter.js) chặn — thường là chặn nhầm tên hoá chất / chữ thường; cần người soát bên nhận xác nhận, không lách (3)

- 21222/TB-CHQ/2026 — description: số seal container — "chì Lead"
- 22420/TB-CHQ/2026 — description: có thể là tên doanh nghiệp — "cty"
- 22421/TB-CHQ/2026 — description: có thể là tên doanh nghiệp — "cty"

## Bước tiếp

1. Chép tệp lô vào `data/community/tb-tchq/` của hs-code-api → `node scripts/validate-community.mjs` (0 lỗi).
2. `node scripts/merge-community.mjs` → `node scripts/sync-doc-counts.mjs` → `node scripts/test-merge-community.mjs`.
3. Xử dần danh sách trên theo docs/luong-tb-tchq.md.
