from __future__ import annotations

from copy import deepcopy
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from PIL import Image, ImageDraw, ImageFont


ROOT = Path(r"D:\hoc_ky_7\Kien_truc_huong_dv\XD_Manager")
INPUT = Path(r"D:\Downloads\BÁO CÁO SOA (1).docx")
OUT = ROOT / "BÁO CÁO SOA - cập nhật theo mã nguồn.docx"
WORK = ROOT / "var" / "docx-review"


def font(size: int, bold: bool = False):
    path = Path(r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf")
    return ImageFont.truetype(str(path), size)


def rounded(draw, box, fill, outline="#B8C6D8", radius=20, width=2):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def arrow(draw, start, end, color="#64748B", width=4, head=13):
    import math
    draw.line([start, end], fill=color, width=width)
    angle = math.atan2(end[1] - start[1], end[0] - start[0])
    p1 = (end[0] - head * math.cos(angle - .48), end[1] - head * math.sin(angle - .48))
    p2 = (end[0] - head * math.cos(angle + .48), end[1] - head * math.sin(angle + .48))
    draw.polygon([end, p1, p2], fill=color)


def make_function_diagram(path: Path):
    im = Image.new("RGB", (1800, 1000), "white")
    d = ImageDraw.Draw(im)
    title = font(42, True)
    head = font(25, True)
    body = font(21)
    d.text((900, 42), "CÁC NHÓM CHỨC NĂNG XD MANAGER", font=title, fill="#14243A", anchor="mm")
    center = (650, 410, 1150, 560)
    rounded(d, center, "#183B65", "#183B65", 24, 3)
    d.multiline_text((900, 485), "HỆ THỐNG BÁN VẬT LIỆU\nXÂY DỰNG TRỰC TUYẾN", font=head, fill="white", anchor="mm", align="center", spacing=8)
    blocks = [
        ((70, 150, 500, 340), "BÁN HÀNG TRỰC TUYẾN", "Danh mục và chi tiết sản phẩm\nĐánh giá, giỏ hàng, checkout\nĐặt hàng, theo dõi đơn"),
        ((685, 125, 1115, 315), "TÀI KHOẢN VÀ PHÂN QUYỀN", "Đăng ký, đăng nhập, phiên\nHồ sơ và địa chỉ khách hàng\nADMIN, OWNER, WAREHOUSE, CUSTOMER"),
        ((1300, 150, 1730, 340), "QUẢN LÝ CỬA HÀNG", "Sản phẩm, danh mục, người dùng\nĐơn hàng và vận chuyển\nNhà cung cấp, phiếu nhập"),
        ((70, 640, 500, 830), "KHO VÀ KIỂM KÊ", "Tồn, biến động và ngưỡng tồn\nGiữ hàng cho đơn\nPhiếu kiểm kê và điều chỉnh"),
        ((685, 680, 1115, 870), "THANH TOÁN", "MoMo sandbox và COD\nTheo dõi lần thử thanh toán\nHoàn tiền và đối soát COD"),
        ((1300, 640, 1730, 830), "CHĂM SÓC VÀ BÁO CÁO", "Chat realtime, ảnh đính kèm\nBáo cáo tổng hợp đơn bán\nTra cứu hành trình GHN"),
    ]
    for box, h, b in blocks:
        rounded(d, box, "#F1F6FC", "#8AA4C2", 20, 2)
        x1, y1, x2, y2 = box
        d.text(((x1+x2)//2, y1+38), h, font=head, fill="#183B65", anchor="mm")
        d.multiline_text(((x1+x2)//2, y1+115), b, font=body, fill="#25364A", anchor="mm", align="center", spacing=10)
    arrow(d, (500, 280), (650, 430))
    arrow(d, (900, 315), (900, 410))
    arrow(d, (1300, 280), (1150, 430))
    arrow(d, (500, 730), (650, 520))
    arrow(d, (900, 680), (900, 560))
    arrow(d, (1300, 730), (1150, 520))
    im.save(path)


def make_dataflow_diagram(path: Path):
    im = Image.new("RGB", (1900, 1260), "white")
    d = ImageDraw.Draw(im)
    title = font(40, True)
    head = font(22, True)
    body = font(18)
    small = font(16)
    d.text((950, 42), "LUỒNG DỮ LIỆU VÀ KIẾN TRÚC TRIỂN KHAI", font=title, fill="#14243A", anchor="mm")
    rounded(d, (100, 130, 430, 275), "#F4F7FB")
    d.multiline_text((265, 202), "Người dùng\nKhách hàng / Nhân viên", font=head, fill="#183B65", anchor="mm", align="center", spacing=8)
    rounded(d, (540, 130, 930, 275), "#EAF2FF")
    d.multiline_text((735, 202), "Angular Web\nStorefront :4200\nAdmin portal :4201", font=head, fill="#183B65", anchor="mm", align="center", spacing=7)
    rounded(d, (1040, 130, 1430, 275), "#183B65", "#183B65")
    d.multiline_text((1235, 202), "API Gateway\nHTTP :3000\nSocket.IO /chat", font=head, fill="white", anchor="mm", align="center", spacing=7)
    arrow(d, (430, 202), (540, 202))
    arrow(d, (930, 202), (1040, 202))
    arrow(d, (1235, 275), (1235, 340), color="#64748B", width=4, head=13)
    rounded(d, (390, 340, 1510, 405), "#F1F5F9", "#B8C6D8", 16, 2)
    d.text((950, 372), "9 dịch vụ nghiệp vụ; mỗi dịch vụ chạy riêng và sở hữu schema dữ liệu riêng", font=head, fill="#334155", anchor="mm")

    services = [
        (60, "Identity", "3001", "xd_identity", "users, roles, sessions"),
        (420, "Catalog", "3002", "xd_catalog", "products, categories, reviews"),
        (780, "Inventory", "3003", "xd_inventory", "balances, movements, counts"),
        (1140, "Sales", "3004", "xd_sales", "orders, items, cart"),
        (1500, "Shipping", "3005", "xd_shipping", "shipments, status history"),
        (60, "Supply", "3006", "xd_supply", "suppliers, receipts"),
        (420, "Reporting", "3007", "xd_reporting", "sales report facts"),
        (780, "Customer", "3008", "xd_customer", "profiles, addresses, chat"),
        (1140, "Payment", "3009", "xd_payment", "payments, refunds, COD"),
    ]
    w = 500
    for i, (x, name, port, db, tables) in enumerate(services):
        row = i // 3
        col = i % 3
        x = 120 + col * 580
        y = 435 + row * 180
        rounded(d, (x, y, x+w, y+145), "#EDF5F1", "#87B5A2", 18, 2)
        d.text((x+w/2, y+32), f"{name} Service :{port}  |  DB: {db}", font=head, fill="#1F5B48", anchor="mm")
        d.text((x+w/2, y+92), tables, font=small, fill="#25364A", anchor="mm")
    d.text((950, 1025), "Giao tiếp liên dịch vụ: Sales ↔ Catalog / Inventory / Payment / Shipping; Supply → Inventory; Reporting đọc Sales.", font=body, fill="#334155", anchor="mm")
    d.text((950, 1080), "Gateway xác thực người dùng, kiểm tra vai trò và chuyển tiếp API công khai đến service tương ứng.", font=body, fill="#334155", anchor="mm")
    d.text((950, 1150), "Ghi chú: reporting-service.sql khai báo sales_order_facts; endpoint hiện tổng hợp trực tiếp dữ liệu đơn từ Sales.", font=small, fill="#64748B", anchor="mm")
    im.save(path)


def set_para(p, text: str, bold: bool | None = None):
    runs = p.runs
    if runs:
        runs[0].text = text
        if bold is not None:
            runs[0].bold = bold
        for r in runs[1:]:
            r.text = ""
    else:
        r = p.add_run(text)
        if bold is not None:
            r.bold = bold


def set_cell(cell, text: str, bold: bool | None = None):
    p = cell.paragraphs[0]
    set_para(p, text, bold)
    for extra in cell.paragraphs[1:]:
        set_para(extra, "")
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER


def add_table_after(doc, anchor, headers, rows, source_table):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = source_table.style
    table.autofit = False
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element = OxmlElement(f"w:{edge}")
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), "4")
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), "808080")
        borders.append(element)
    table._tbl.tblPr.append(borders)
    if len(headers) == 4:
        widths = [Cm(2.7), Cm(4.3), Cm(4.3), Cm(5.0)]
    else:
        widths = [Cm(4.0), Cm(5.2), Cm(6.7)]

    def style_cell(cell):
        tc_pr = cell._tc.get_or_add_tcPr()
        margins = OxmlElement("w:tcMar")
        for side, value in (("top", "70"), ("bottom", "70"), ("start", "90"), ("end", "90")):
            item = OxmlElement(f"w:{side}")
            item.set(qn("w:w"), value)
            item.set(qn("w:type"), "dxa")
            margins.append(item)
        tc_pr.append(margins)
        for para in cell.paragraphs:
            para.paragraph_format.space_after = Pt(2)
            for run in para.runs:
                run.font.name = "Times New Roman"
                run._element.get_or_add_rPr().get_or_add_rFonts().set(qn("w:eastAsia"), "Times New Roman")
                run.font.size = Pt(9)

    for i, text in enumerate(headers):
        set_cell(table.rows[0].cells[i], text, True)
        table.rows[0].cells[i].width = widths[i]
        style_cell(table.rows[0].cells[i])
    for row in rows:
        cells = table.add_row().cells
        for i, text in enumerate(row):
            set_cell(cells[i], text)
            cells[i].width = widths[i]
            style_cell(cells[i])
    tr_pr = table.rows[0]._tr.get_or_add_trPr()
    repeat = OxmlElement("w:tblHeader")
    repeat.set(qn("w:val"), "true")
    tr_pr.append(repeat)
    anchor._p.addnext(table._tbl)
    return table


def replace_media(docx_path: Path, name: str, replacement: Path):
    temp = docx_path.with_suffix(".tmp.docx")
    target = f"word/media/{name}"
    with ZipFile(docx_path) as src, ZipFile(temp, "w", ZIP_DEFLATED) as dst:
        for item in src.infolist():
            data = replacement.read_bytes() if item.filename == target else src.read(item.filename)
            dst.writestr(item, data)
    temp.replace(docx_path)


WORK.mkdir(parents=True, exist_ok=True)
function_img = WORK / "function-map.png"
dataflow_img = WORK / "dataflow.png"
make_function_diagram(function_img)
make_dataflow_diagram(dataflow_img)

doc = Document(INPUT)
p = doc.paragraphs
team_table = doc.tables[3]

set_para(p[0], "BÁO CÁO PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG XD MANAGER", True)
set_para(p[3], "XD Manager là website bán vật liệu xây dựng cho một cửa hàng. Khách hàng xem sản phẩm, đơn vị tính và giá, quản lý giỏ hàng, đặt đơn, thanh toán và theo dõi giao hàng. Chủ cửa hàng và nhân viên được phân quyền quản lý danh mục, đơn hàng, kho, nhập hàng, vận chuyển và hỗ trợ khách hàng.")
set_para(p[7], "Quản lý sản phẩm, danh mục, đơn vị tính, giá bán và đánh giá sản phẩm.")
set_para(p[8], "Quản lý đơn từ lúc tạo, thanh toán, giao hàng đến hoàn tất hoặc hủy; yêu cầu hủy MoMo đã thanh toán được chuyển sang trạng thái chờ xử lý.")
set_para(p[11], "Hỗ trợ thanh toán MoMo sandbox và COD, ghi nhận thu hộ và đối soát.")
set_para(p[13], "Cung cấp báo cáo tổng hợp số đơn và tổng giá trị đơn bán.")
set_para(p[14], "Chức năng hiện có và phạm vi triển khai")
set_para(p[16], "Yêu cầu phi chức năng và tiêu chí cần kiểm chứng")

functional_rows = [
    ("F01", "Tài khoản và phân quyền", "Đăng ký, đăng nhập, quản lý phiên, đổi mật khẩu, quản lý tài khoản theo vai trò. Đã có trong Identity."),
    ("F02", "Danh mục sản phẩm", "Tra cứu và quản lý sản phẩm, danh mục, đơn vị, giá; có đánh giá sản phẩm. Chưa thấy chức năng khuyến mãi."),
    ("F03", "Giỏ hàng và đặt hàng", "Giỏ hàng, checkout, chọn địa chỉ và phương thức thanh toán; coupon chưa có trong code hiện tại."),
    ("F04", "Quản lý đơn hàng", "Tra cứu, xem chi tiết, khách hủy khi còn PREPARING; OWNER chuyển sang SHIPPING. Trả hàng chưa có luồng API."),
    ("F05", "Quản lý tồn kho", "Xem tồn, đặt ngưỡng, xem biến động và ghi nhận tồn đầu kỳ."),
    ("F06", "Kiểm kê", "Tạo, cập nhật, gửi duyệt, phê duyệt, áp dụng hoặc hủy phiên kiểm kê."),
    ("F07", "Nhà cung cấp và nhập hàng", "Quản lý nhà cung cấp/sản phẩm cung ứng; tạo, sửa, xác nhận hoặc hủy phiếu nhập và đồng bộ Inventory."),
    ("F08", "Thanh toán và hoàn tiền", "MoMo sandbox, COD, lần thử thanh toán, yêu cầu/duyệt/thực hiện hoàn tiền và đối soát COD."),
    ("F09", "Vận chuyển", "Tạo vận đơn nội bộ, cập nhật trạng thái, tra cứu vận đơn; GHN được dùng để tra cứu hành trình. Chưa có API đặt giao hàng với hãng."),
    ("F10", "Hồ sơ và địa chỉ khách hàng", "Xem/cập nhật hồ sơ; thêm, sửa, xóa và chọn địa chỉ mặc định."),
    ("F11", "Chat hỗ trợ", "Hội thoại, tin nhắn, đã đọc, trạng thái hội thoại, tệp ảnh và thông báo realtime."),
    ("F12", "Báo cáo", "Hiện có báo cáo số đơn và tổng giá trị đơn bán; chưa có báo cáo riêng cho thanh toán hoặc tồn kho."),
    ("F13", "Nhật ký và sự kiện nội bộ", "Một số dịch vụ có audit, idempotency, inbox/outbox; cách triển khai khác nhau theo từng service."),
]
for row, data in zip(doc.tables[0].rows[1:], functional_rows):
    for cell, value in zip(row.cells, data):
        set_cell(cell, value)

# Make explicit that quality items are requirements, not claims of measured compliance.
note = p[16].insert_paragraph_before("Các tiêu chí dưới đây là định hướng thiết kế. Chưa được xem là kết quả kiểm thử hoặc chứng nhận; khả năng sao lưu, phục hồi, tải và tương thích cần được kiểm chứng riêng.")
note.paragraph_format.space_after = Pt(4)

set_para(p[18], "Sơ đồ chức năng hệ thống")
set_para(p[20], "Hình 2.4. Các nhóm chức năng hiện có trong XD Manager")

set_para(p[21], "Phân rã chức năng theo các dịch vụ đang có trong mã nguồn")
set_para(p[22], "Các dịch vụ và phạm vi hiện thực")
service_rows = [
    ("API Gateway", "Định tuyến HTTP, xác thực token qua Identity, kiểm soát vai trò, ký danh tính nội bộ và chuyển tiếp Socket.IO /chat.", "Cổng 3000; frontend chạy riêng tại 4200 và 4201."),
    ("Identity", "Tài khoản, vai trò ADMIN/OWNER/WAREHOUSE/CUSTOMER, đăng nhập, phiên, đổi mật khẩu, khóa tài khoản và introspection.", "ADMIN tạo OWNER; OWNER tạo nhân viên kho."),
    ("Catalog", "Sản phẩm, danh mục, đơn vị, giá, ảnh và đánh giá sản phẩm.", "Chưa thấy module coupon/khuyến mãi trong code hiện tại."),
    ("Sales", "Giỏ hàng, checkout, đơn hàng, lưu ảnh chụp địa chỉ, giữ tồn, hủy đơn và đồng bộ trạng thái giao hàng.", "Không có coupon hoặc quy trình trả hàng; đơn hoàn tất khi Shipping báo DELIVERED."),
    ("Inventory", "Số dư, biến động, ngưỡng tồn, tồn đầu kỳ, reservation, kiểm kê và nhận phiếu nhập.", "Các thao tác quan trọng có khóa/transaction, operation ID và lưu vết."),
    ("Supply", "Nhà cung cấp, liên kết sản phẩm, phiếu nhập và xác nhận/hủy phiếu.", "Sự kiện nhận hàng được gửi để Inventory cập nhật tồn."),
    ("Payment", "Thanh toán MoMo sandbox/COD, lần thử, khoản thu, hoàn tiền, quyết toán COD và đối soát.", "Không khẳng định thanh toán MoMo production; cấu hình hiện hướng tới sandbox."),
    ("Shipping", "Vận đơn nội bộ, lịch sử trạng thái và tra cứu hành trình GHN.", "Mã vận đơn nội bộ được sinh trong hệ thống; tích hợp GHN hiện dùng tra cứu, không đặt vận đơn."),
    ("Customer", "Hồ sơ, địa chỉ, hội thoại, tin nhắn, ảnh đính kèm và đánh dấu đã đọc.", "Gateway phát sự kiện realtime sau khi REST lưu thành công."),
    ("Reporting", "Tổng hợp số đơn và tổng giá trị đơn bán bằng cách đọc danh sách đơn từ Sales.", "Chưa có endpoint báo cáo thanh toán/kho; bảng facts có trong SQL chưa được endpoint này sử dụng."),
]
for row, data in zip(doc.tables[2].rows[1:], service_rows):
    for cell, value in zip(row.cells, data):
        set_cell(cell, value)

set_para(p[26], "Gateway tiếp nhận API tại cổng 3000. Storefront chạy cổng 4200 và admin portal chạy cổng 4201; hai giao diện gọi Gateway thay vì gọi trực tiếp service.")
set_para(p[27], "Gateway định tuyến các API công khai đến Identity, Catalog, Sales, Inventory, Supply, Payment, Shipping, Customer và Reporting theo các route được khai báo.")
set_para(p[28], "Gateway xác thực phiên và áp dụng vai trò theo từng tuyến. Các vai trò trong code gồm ADMIN, OWNER, WAREHOUSE và CUSTOMER.")
set_para(p[29], "Gateway chuyển tiếp danh tính đã xác thực cho service nội bộ bằng assertion ký.")
set_para(p[30], "Các endpoint /internal/v1 dùng giữa dịch vụ không được khai báo như tuyến HTTP công khai ở Gateway.")
set_para(p[31], "Chat dùng Socket.IO namespace /chat; Gateway xác thực kết nối, phân phòng theo người dùng/hội thoại và phát sự kiện sau khi Customer lưu thành công.")

set_para(p[45], "Dữ liệu sản phẩm gồm đơn vị tính, giá, ảnh và đánh giá; chưa thấy mô hình khuyến mãi trong phiên bản code hiện tại.")
set_para(p[50], "Giỏ hàng và checkout đã có trong Sales; chưa thấy chức năng coupon/mã giảm giá trong mã nguồn hiện tại.")
set_para(p[51], "Khách hàng được hủy đơn khi còn PREPARING. Đơn MoMo đã trả tiền chuyển sang CANCELLATION_REQUESTED để cửa hàng xử lý hoàn tiền; quy trình trả hàng chưa được triển khai.")
set_para(p[60], "Inventory nhận yêu cầu nhập hàng từ Supply để cộng tồn; chưa thấy luồng tiếp nhận hàng trả từ khách hàng.")
set_para(p[73], "Thanh toán trực tuyến hỗ trợ MoMo sandbox và chế độ mô phỏng; webhook/IPN được tiếp nhận và kiểm tra chữ ký theo cấu hình.")
set_para(p[74], "COD ghi nhận khoản thu hộ và hỗ trợ lập quyết toán COD.")
set_para(p[75], "Payment lưu tài khoản và yêu cầu hoàn; OWNER duyệt hoặc từ chối, sau đó thực hiện hoàn tiền MoMo hoặc nhánh giả lập tùy loại giao dịch. Có trạng thái lỗi để xử lý lại theo luồng hỗ trợ.")
set_para(p[80], "API hiện có trả danh sách hãng vận chuyển; chưa thấy chức năng báo giá hoặc tạo vận đơn qua API hãng.")
set_para(p[81], "Shipping lưu vận đơn nội bộ và trạng thái giao hàng. Adapter GHN dùng để tra cứu tracking; mã vận đơn nội bộ không đồng nghĩa với mã vận đơn do GHN phát hành.")
set_para(p[82], "Kết quả tracking được chuẩn hóa; thông tin nhạy cảm từ phản hồi đối tác không được đưa vào dữ liệu công khai.")
set_para(p[93], "Endpoint báo cáo hiện gọi Sales để lấy danh sách đơn và tính số đơn/tổng giá trị khi được yêu cầu; chưa có consumer sự kiện tự động cập nhật báo cáo.")
set_para(p[94], "Trong giao diện hiện có báo cáo doanh số cơ bản; báo cáo thanh toán và tồn kho chưa được triển khai.")
set_para(p[95], "Sơ đồ luồng dữ liệu ở mức triển khai hiện tại", True)
set_para(p[96], "Phân tích và thiết kế dữ liệu")
set_para(p[97], "Mô hình thực thể và quan hệ chính")
set_para(p[98], "Các service sở hữu cơ sở dữ liệu riêng. Các liên kết qua service khác dùng mã định danh nghiệp vụ; không tạo khóa ngoại xuyên cơ sở dữ liệu.")
set_para(p[99], "Lược đồ dữ liệu theo từng service")
set_para(p[100], "Các bảng dưới đây là bảng nghiệp vụ chính trong migrations/SQL; một số service còn có bảng audit, inbox/outbox và idempotency để phục vụ vận hành.")
set_para(p[101], "Danh mục cơ sở dữ liệu và bảng chính")
set_para(p[102], "Cấu trúc được đối chiếu từ migration và file SQL trong repository, không phải ảnh chụp một cơ sở dữ liệu đang chạy.")

db_rows = [
    ("Identity / xd_identity", "users, roles, user_roles, sessions", "audit_logs"),
    ("Catalog / xd_catalog", "categories, products, product_reviews", "Đánh giá gắn với sản phẩm và người dùng."),
    ("Sales / xd_sales", "orders, order_items, cart_items", "Đơn lưu tổng tiền và ảnh chụp địa chỉ giao hàng."),
    ("Inventory / xd_inventory", "stock_balances, stock_movements, reservations, reservation_items, stock_counts, stock_count_items, stock_adjustments", "Kèm operation, lock, inbox/outbox, idempotency và audit."),
    ("Supply / xd_supply", "suppliers, supplier_products, receipts, receipt_items", "Kèm inbox/outbox, idempotency và audit."),
    ("Payment / xd_payment", "payments, payment_attempts, collections, refund_accounts, refunds, momo_refunds, cod_collections, cod_settlements", "Kèm payment_events, payment_audit và payment_write_lock."),
    ("Shipping / xd_shipping", "carriers, shipments, shipment_status_history", "Lưu lịch sử mỗi lần đổi trạng thái vận chuyển."),
    ("Customer / xd_customer", "customers, customer_addresses, conversations, conversation_reads, messages, message_attachments", "Tệp đính kèm được truy cập qua API riêng tư."),
    ("Reporting / xd_reporting", "sales_order_facts", "Bảng facts có trong SQL; endpoint hiện tại vẫn tổng hợp trực tiếp dữ liệu từ Sales."),
]
add_table_after(doc, p[102], ["Service / schema", "Bảng nghiệp vụ chính", "Ghi chú"], db_rows, doc.tables[0])

set_para(p[113], "Các API tiêu biểu qua Gateway", True)
set_para(p[114], "Các tuyến dưới đây được khai báo trong Gateway. Tiền tố công khai là /api; tuyến nội bộ không được mở cho trình duyệt. Health check của Gateway là GET /api/health.", False)
api_rows = [
    ("Gateway", "GET /api/health", "Health check; Gateway chạy cổng 3000."),
    ("Identity", "POST /api/v1/auth/register, /login, /refresh; GET/PATCH /api/v1/me", "Đăng ký, đăng nhập, làm mới phiên, xem/cập nhật tài khoản."),
    ("Catalog", "GET /api/products, /api/products/:id, /api/categories; POST/PATCH/DELETE sản phẩm và danh mục", "Tra cứu catalog; OWNER quản lý dữ liệu."),
    ("Sales", "GET/PUT/DELETE /api/cart; POST /api/orders; GET /api/orders, /api/orders/me, /api/orders/:id; POST /api/orders/:id/cancel; PATCH /api/orders/:id/status", "Giỏ hàng, đặt/tra cứu đơn, hủy và kích hoạt giao hàng."),
    ("Inventory", "GET /api/v1/inventory/balances, /movements, /counts; POST /api/v1/inventory/openings", "Tồn kho, biến động, kiểm kê và tồn đầu kỳ."),
    ("Supply", "GET/POST /api/v1/suppliers, /api/v1/receipts; POST /api/v1/receipts/:id/confirm, /cancel", "Quản lý nhà cung cấp và phiếu nhập."),
    ("Payment", "POST /api/payments/:id/attempts; POST /api/webhooks/momo; GET/POST /api/refunds; GET /api/payment-reconciliation; POST /api/cod-settlements", "Thanh toán, callback, hoàn tiền và đối soát."),
    ("Shipping", "GET /api/carriers, /api/shipments, /api/shipments/by-order/:id, /api/shipments/tracking/:code; PATCH /api/shipments/:id/status", "Hãng, tra cứu vận đơn và cập nhật trạng thái."),
    ("Customer", "GET/PATCH /api/v1/customers/me; CRUD /api/v1/customers/me/addresses; /api/v1/chat/...", "Hồ sơ, địa chỉ và chat."),
    ("Reporting", "GET /api/sales-reports", "Trả số đơn và tổng giá trị đơn bán."),
]
add_table_after(doc, p[124], ["Service", "API tiêu biểu qua Gateway", "Tác dụng"], api_rows, doc.tables[0])

set_para(p[125], "Các giao diện web", True)
set_para(p[126], "Đăng ký và đăng nhập khách hàng; đăng nhập cổng quản trị; đổi mật khẩu khi được yêu cầu.")
set_para(p[127], "Trang danh mục, chi tiết sản phẩm và đánh giá; hồ sơ khách hàng, địa chỉ, chat, đơn mua và theo dõi giao hàng.")
set_para(p[128], "Trang giỏ hàng hỗ trợ thay đổi/xóa mặt hàng và chuyển sang checkout.")
set_para(p[129], "Checkout chọn địa chỉ, COD hoặc MoMo; trang kết quả hiển thị trạng thái thanh toán.")
set_para(p[130], "Admin portal có trang đăng nhập riêng; chức năng hiển thị theo vai trò.")
set_para(p[131], "ADMIN: dashboard, quản lý tài khoản theo quyền, catalog và báo cáo doanh số.")
set_para(p[132], "OWNER: quản lý sản phẩm, đơn hàng, vận chuyển, nhà cung cấp/phiếu nhập, kho, tài khoản nhân viên, chat và báo cáo.")
set_para(p[133], "WAREHOUSE: xem catalog, tồn kho, biến động, kiểm kê, đơn hàng, vận chuyển, nhà cung cấp và phiếu nhập theo quyền được cấp.")
ui_rows = [
    ("Storefront", "/, /product/:id", "Khách hàng và khách vãng lai: danh mục, chi tiết, đánh giá sản phẩm."),
    ("Tài khoản", "/login, /register, /change-password", "Đăng nhập và tạo tài khoản khách hàng."),
    ("Mua hàng", "/cart, /checkout, /payment-result", "Giỏ hàng, xác nhận đơn và kết quả thanh toán."),
    ("Đơn hàng", "/my-orders, /tracking, /tracking/:id", "Tra cứu đơn và hành trình giao hàng của khách hàng."),
    ("Hồ sơ/chat", "/account, /addresses, /chat", "Hồ sơ, địa chỉ nhận hàng và hỗ trợ."),
    ("Admin portal", "/dashboard, /accounts, /catalog, /orders, /inventory, /movements, /counts, /shipping, /purchasing, /receipts, /reports", "Màn hình quản trị; quyền truy cập phụ thuộc vai trò."),
]
add_table_after(doc, p[133], ["Giao diện", "Đường dẫn", "Người dùng / chức năng"], ui_rows, doc.tables[0])

# Correct spelling and scope in the existing team table without guessing missing student IDs.
set_cell(team_table.rows[2].cells[3], "Catalog: sản phẩm, danh mục, đơn vị, ảnh, giá, đánh giá; Gateway. Khuyến mãi chưa có trong code hiện tại.")
set_cell(team_table.rows[3].cells[3], "Inventory/Supply: tồn, biến động, giữ hàng, kiểm kê, nhà cung cấp và phiếu nhập. Luồng hàng trả chưa có trong code hiện tại.")
set_cell(team_table.rows[4].cells[3], "Sales/Reporting: giỏ, checkout, đơn, hủy và đồng bộ giao hàng; báo cáo tổng hợp. Coupon, trả hàng và projection tự động chưa có.")
set_cell(team_table.rows[5].cells[3], "Payment/Shipping: MoMo sandbox, COD, hoàn tiền, đối soát; vận đơn nội bộ, cập nhật trạng thái và tra cứu GHN. Chưa có API đặt giao hãng.")

set_para(p[135], "Kết luận", True)
set_para(p[136], "Mã nguồn hiện triển khai hệ thống theo kiến trúc nhiều service với Gateway, hai giao diện Angular và cơ sở dữ liệu tách theo nghiệp vụ. Các luồng chính đã có gồm catalog, tài khoản, giỏ hàng/đặt đơn, kho và nhập hàng, thanh toán MoMo sandbox/COD, vận chuyển, chat và báo cáo doanh số cơ bản.")
set_para(p[137], "Các nội dung chưa có hoặc chưa hoàn chỉnh theo code hiện tại gồm khuyến mãi/coupon, quy trình trả hàng, đặt vận đơn qua API hãng vận chuyển, báo cáo thanh toán/tồn kho và projection sự kiện tự động cho Reporting. Số liệu vận hành, kiểm thử tải, sao lưu/phục hồi và ảnh giao diện thực tế cần được bổ sung từ môi trường chạy khi hoàn thiện bản nộp.")
p[134].paragraph_format.keep_with_next = True
p[135].paragraph_format.page_break_before = True
p[135].paragraph_format.keep_with_next = True
p[136].paragraph_format.keep_with_next = True

# The source file had an obsolete DFD image embedded in this paragraph. Replace it
# with a diagram based on the current services and remove the now-obsolete headings.
image_paragraph = doc.add_paragraph()
image_paragraph.add_run().add_picture(str(dataflow_img), width=Cm(16.0))
image_element = image_paragraph._p
image_element.getparent().remove(image_element)
p[95]._p.addnext(image_element)
for idx in list(range(103, 112)) + list(range(115, 125)):
    element = p[idx]._p
    element.getparent().remove(element)

# Several source outline headings had an explicit tab stop near the right margin,
# which pushed their first letter away from the section number after replacement.
for idx in (18, 97, 99, 101, 113, 125):
    ppr = p[idx]._p.pPr
    tabs = ppr.find(qn("w:tabs")) if ppr is not None else None
    if tabs is not None:
        ppr.remove(tabs)

team_header = team_table.rows[0]._tr.get_or_add_trPr()
repeat_header = OxmlElement("w:tblHeader")
repeat_header.set(qn("w:val"), "true")
team_header.append(repeat_header)
for row in team_table.rows:
    tr_pr = row._tr.get_or_add_trPr()
    tr_pr.append(OxmlElement("w:cantSplit"))
for row in team_table.rows[1:]:
    for cell in row.cells:
        for para in cell.paragraphs:
            for run in para.runs:
                run.font.size = Pt(10)

doc.save(OUT)
replace_media(OUT, "image1.png", function_img)
replace_media(OUT, "image2.png", dataflow_img)
print(OUT)
