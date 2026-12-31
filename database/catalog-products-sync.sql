

USE xd_catalog;

INSERT INTO categories (id, name) VALUES
    ('sand', 'Cát'),
    ('brick', 'Gạch'),
    ('stone', 'Đá'),
    ('cement', 'Xi măng'),
    ('steel', 'Thép')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO products (id, name, category_id, unit, price) VALUES
    ('CAT-XD', 'Cát vàng xây dựng', 'sand', 'm³', 308000),
    ('GACH-60x60', 'Gạch men Đồng Tâm 60x60', 'brick', 'hộp', 214500),
    ('DA-1X2', 'Đá dăm 1x2', 'stone', 'm³', 374000),
    ('XM-HT40', 'Xi măng Hà Tiên PCB40', 'cement', 'bao', 93500),
    ('XM-PCB30', 'Xi măng Hà Tiên PCB30', 'cement', 'bao', 85800),
    ('THEP-D10', 'Thép Hòa Phát D10', 'steel', 'cây', 126500),
    ('THEP-D16', 'Thép Hòa Phát D16', 'steel', 'cây', 291500)
ON DUPLICATE KEY UPDATE
    name = VALUES(name),
    category_id = VALUES(category_id),
    unit = VALUES(unit),
    price = VALUES(price);
