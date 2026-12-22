# Đọc lại TB-TCHQ bằng Google Cloud Vision — 22/12/2026

Tổng TB đọc lại: **939**. Đã chép vào `data/customs/processed/tb-noi-dung`: **842**.

| Loại | Số TB | Nghĩa |
|---|---:|---|
| `giong` | 803 | cùng mã với bản Tesseract |
| `moi_trich_duoc` | 43 | bản cũ không trích được → nay đọc được |
| `doi_ma` | 58 | hai bản khác mã — giữ bản cũ, chờ soát theo luật |
| `mat` | 23 | bản cũ đọc được → bản mới không |
| `van_loi` | 12 | cả hai không trích được |

## Không chép vì chưa chứng minh được

- 14 TB: giữ bản cũ, cần soát
- 5 TB: chưa đọc được số hiệu trong PDF để đối chiếu
- 4 TB: PDF dùng chung với 1 TB khác, năm trong PDF (2014) không khớp năm yêu cầu
- 2 TB: PDF dùng chung với 1 TB khác, năm trong PDF (2024) không khớp năm yêu cầu
- 1 TB: PDF dùng chung với 1 TB khác, năm trong PDF (2023) không khớp năm yêu cầu
- 1 TB: PDF dùng chung với 1 TB khác, năm trong PDF (2022) không khớp năm yêu cầu

## `doi_ma` — chờ soát theo luật

Cột "trong biểu" = mã có trong biểu thuế hiện hành (`nhu-cau/bieu-thue.json`, bản EN2022). TB trước 2023 có thể dùng mã AHTN 2017, nên "không" chưa chắc là sai.

| TB | nhóm | mã Tesseract | trong biểu | mã Vision | trong biểu |
|---|---|---|---|---|---|
| 1293/TB-TCHQ/2023 | 3824 | 38249099 | không | 38249999 | có |
| 143/TB-TCHQ/2020 | 2835 | 30040099 | không | 30049099 | có |
| 143/TB-TCHQ/2024 | 3004 | 30040099 | không | 30049099 | có |
| 1448/TB-TCHQ/2018 | 3304 | 33049000 | không | 33049990 | có |
| 146/TB-TCHQ/2024 | 2007 | 20079900 | không | 20079990 | có |
| 1663/TB-TCHQ/2023 | 3304 | 33049900 | không | 33049990 | có |
| 1709/TB-TCHQ/2022 | 8544 | 85444200 | không | 85444299 | có |
| 1710/TB-TCHQ/2022 | 8544 | 85444290 | không | 85444299 | có |
| 1713/TB-TCHQ/2020 | 5603 | 20089700 | không | 20089790 | có |
| 1713/TB-TCHQ/2022 | 2008 | 20089700 | không | 20089790 | có |
| 1767/TB-TCHQ/2018 | 2832 | 38249990 | không | 38249999 | có |
| 1767/TB-TCHQ/2020 | 3824 | 38249990 | không | 38249999 | có |
| 211/TB-TCHQ/2024 | 3824 | 38249909 | không | 38249999 | có |
| 236/TB-TCHQ/2019 | 3824 | 38249990 | không | 38249999 | có |
| 2373/TB-TCHQ/2024 | 3402 | 34029009 | không | 34029099 | có |
| 244/TB-TCHQ/2019 | 3824 | 38249990 | không | 38249999 | có |
| 246/TB-TCHQ/2019 | 3824 | 38240990 | không | 38249999 | có |
| 2470/TB-TCHQ/2022 | 8479 | 39211391 | có | 84798939 | không |
| 26/TB-TCHQ/2020 | 3824 | 84090139 | không | 84099139 | có |
| 2711/TB-TCHQ/2022 | 3208 | 32080090 | không | 32089090 | có |
| 2711/TB-TCHQ/2023 | 7106 | 32080090 | không | 32089090 | có |
| 2720/TB-TCHQ/2022 | 3208 | 32089000 | không | 32089090 | có |
| 318/TB-TCHQ/2018 | 7604 | 29330990 | không | 29339990 | có |
| 329/TB-TCHQ/2018 | 5603 | 85366032 | không | 85366932 | có |
| 329/TB-TCHQ/2024 | 8536 | 85366032 | không | 85366932 | có |
| 3345/TB-TCHQ/2023 | 3919 | 39190092 | không | 39199092 | có |
| 3593/TB-TCHQ/2023 | 1515 | 15159001 | không | 15159091 | có |
| 3664/TB-TCHQ/2024 | 3004 | 30049009 | không | 30049099 | có |
| 3800/TB-TCHQ/2019 | 3003 | 72139900 | không | 72139990 | có |
| 3820/TB-TCHQ/2022 | 3824 | 38240909 | không | 38249999 | có |
| 3863/TB-TCHQ/2019 | 3004 | 30049009 | không | 30049099 | có |
| 3929/TB-TCHQ/2024 | 8207 | 15159091 | có | 82073000 | có |
| 3965/TB-TCHQ/2018 | 6307 | 83024100 | không | 83024190 | có |
| 3965/TB-TCHQ/2024 | 8302 | 83024100 | không | 83024190 | có |
| 3994/TB-TCHQ/2021 | 2922 | 29225000 | không | 29225090 | có |
| 4056/TB-TCHQ/2022 | 8543 | 85437000 | không | 85437090 | có |
| 4084/TB-TCHQ/2019 | 2202 | 22020950 | không | 22029950 | có |
| 4142/TB-TCHQ/2018 | 9603 | 73269000 | không | 73269099 | có |
| 4142/TB-TCHQ/2023 | 7326 | 73269000 | không | 73269099 | có |
| 4170/TB-TCHQ/2019 | 3824 | 38249909 | không | 38249999 | có |
| 4193/TB-TCHQ/2018 | 3824 | 38240909 | không | 38249999 | có |
| 4375/TB-TCHQ/2022 | 3304 | 33049030 | không | 33049930 | có |
| 4588/TB-TCHQ/2023 | 3206 | 23099020 | có | 32061190 | có |
| 4589/TB-TCHQ/2023 | 8704 | 87042360 | không | 87042369 | có |
| 465/TB-TCHQ/2019 | 3824 | 38240990 | không | 38249999 | có |
| 469/TB-TCHQ/2019 | 1211 | 12119000 | không | 12119099 | có |
| 4796/TB-TCHQ/2022 | 3004 | 30049009 | không | 30049099 | có |
| 5293/TB-TCHQ/2023 | 3919 | 39191992 | không | 39191092 | có |
| 5295/TB-TCHQ/2023 | 3919 | 39199002 | không | 39199092 | có |
| 6853/TB-TCHQ/2018 | 7226 | 29153900 | không | 29153990 | có |
| 7626/TB-TCHQ/2018 | 8504 | 39046120 | có | 39046190 | có |
| 7627/TB-TCHQ/2018 | 8504 | 39046120 | có | 39046190 | có |
| 7628/TB-TCHQ/2018 | 3902 | 39046120 | có | 39046190 | có |
| 7646/TB-TCHQ/2018 | 3824 | 39046120 | có | 39046190 | có |
| 7647/TB-TCHQ/2018 | 3824 | 39046120 | có | 39046190 | có |
| 7649/TB-TCHQ/2018 | 3824 | 39046120 | có | 39046190 | có |
| 7650/TB-TCHQ/2018 | 5603 | 39046120 | có | 39046190 | có |
| 7651/TB-TCHQ/2018 | 2904 | 39046120 | có | 39046190 | có |

## `mat` — bản mới không trích được

| TB | mã cũ | lý do bản mới | đã chép |
|---|---|---|---|
| 1133/TB-TCHQ/2022 | 98110010 | PDF không chứa số hiệu đã yêu cầu (1133; trong PDF đọc được: 133, 1629) | có |
| 1159/TB-TCHQ/2022 | 85371019 | không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …" | không |
| 241/TB-TCHQ/2019 | 29053900 | không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …" | không |
| 2472/TB-TCHQ/2018 | 60053900 | không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …" | không |
| 2698/TB-TCHQ/2022 | 55039090 | không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …" | không |
| 2817/TB-TCHQ/2024 | 20081999 | không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …" | không |
| 3001/TB-TCHQ/2019 | 60053790 | không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …" | không |
| 3167/TB-TCHQ/2022 | 33079010 | không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …" | không |
| 4238/TB-TCHQ/2021 | 33079090 | PDF không chứa số hiệu đã yêu cầu (4238; trong PDF đọc được: 4240) | có |
| 4614/TB-TCHQ/2024 | 38249999 | không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …" | không |
| 5062/TB-TCHQ/2022 | 30049059 | không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …" | không |
| 5828/TB-TCHQ/2018 | 21069099 | không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …" | không |
| 613/TB-TCHQ/2018 | 12122119 | không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …" | không |
| 613/TB-TCHQ/2022 | 12122119 | không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …" | không |
| 6309/TB-TCHQ/2020 | 85098090 | PDF không chứa số hiệu đã yêu cầu (6309; trong PDF đọc được: 6312) | có |
| 6499/TB-TCHQ/2018 | 28092092 | không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …" | không |
| 7566/TB-TCHQ/2018 | 39046120 | PDF không chứa số hiệu đã yêu cầu (7566; trong PDF đọc được: 7656, 7657, 7658, 7659) | có |
| 7567/TB-TCHQ/2018 | 39046120 | PDF không chứa số hiệu đã yêu cầu (7567; trong PDF đọc được: 7656, 7657, 7658, 7659) | có |
| 7568/TB-TCHQ/2018 | 39046120 | PDF không chứa số hiệu đã yêu cầu (7568; trong PDF đọc được: 7656, 7657, 7658, 7659) | có |
| 7569/TB-TCHQ/2018 | 39046120 | PDF không chứa số hiệu đã yêu cầu (7569; trong PDF đọc được: 7656, 7657, 7658, 7659) | có |
| 7571/TB-TCHQ/2018 | 39046120 | PDF không chứa số hiệu đã yêu cầu (7571; trong PDF đọc được: 7656, 7657, 7658, 7659) | có |
| 7645/TB-TCHQ/2018 | 39046120 | PDF không chứa số hiệu đã yêu cầu (7645; trong PDF đọc được: 7656, 7657, 7658, 7659) | có |
| 974/TB-TCHQ/2019 | 85371019 | không tìm thấy mã kết luận 8 số; không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …" | không |

## Nghi PDF gắn nhầm TB (số in trong PDF không có số yêu cầu, chưa chép)

Bản cũ của các TB này có thể mang mã của văn bản khác. Cần sửa đường dẫn PDF trong danh mục rồi đọc lại.

| TB | loại | mã bản cũ | số đọc được trong PDF |
|---|---|---|---|
| 2470/TB-TCHQ/2022 | doi_ma | 39211391 | 240 |
| 2712/TB-TCHQ/2022 | moi_trich_duoc | None | 712 |
| 6257/TB-TCHQ/2018 | van_loi | 22029950 | 6260 |
| 6257/TB-TCHQ/2020 | van_loi | 22029950 | 6260 |
| 7626/TB-TCHQ/2018 | doi_ma | 39046120 | 7656, 7657, 7658, 7659 |
| 7627/TB-TCHQ/2018 | doi_ma | 39046120 | 7656, 7657, 7658, 7659 |
| 7628/TB-TCHQ/2018 | doi_ma | 39046120 | 7656, 7657, 7658, 7659 |
| 7646/TB-TCHQ/2018 | doi_ma | 39046120 | 7656, 7657, 7658, 7659 |
| 7647/TB-TCHQ/2018 | doi_ma | 39046120 | 7656, 7657, 7658, 7659 |
| 7649/TB-TCHQ/2018 | doi_ma | 39046120 | 7656, 7657, 7658, 7659 |
| 7650/TB-TCHQ/2018 | doi_ma | 39046120 | 7656, 7657, 7658, 7659 |
| 7651/TB-TCHQ/2018 | doi_ma | 39046120 | 7656, 7657, 7658, 7659 |

Tổng: 12 TB.
