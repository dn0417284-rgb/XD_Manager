const { randomUUID } = require('node:crypto');

// Generated with identity-service hashPassword. Never reset credentials or roles on reruns.
const demoAccounts = [
  {
    email: 'ow@gmail.com', display_name: 'Chủ cửa hàng', role: 'OWNER',
    password_hash: 'scrypt$32768$8$1$Pitk7Gx3k3XU4rALCGgpug$TfoGmPxzwXGcThBQOd3p3AOv4s_fHK92AB_AvMJqTkYF0was7a8q82kVDkSjDT2_43VEGASM6NZ_14Rb3CWUyw',
  },
  {
    email: 'war@gmail.com', display_name: 'Nhân viên kho', role: 'WAREHOUSE',
    password_hash: 'scrypt$32768$8$1$brhU9S_-8BS-z80L5YMcDw$PtKR-Vp1zVTEKXLozcw8jQ1s7XcfDUjY3QCtxC3wvMfIKK38NyKuejEkH4Qg5yTU2owLewS2Ty_TIZrVS5_s-w',
  },
  {
    email: 'cus@gmail.com', display_name: 'Khách hàng', role: 'CUSTOMER',
    password_hash: 'scrypt$32768$8$1$LLPZcXpR-dT4kLfhFAQCag$0qL1Zu2n9nRZF76LEYQ4pGjfAbK6pEPFZFI-f2Xy_2bcx5k0uEoS07qu4tjUWivIEFKEPuapqWw4U_OnUyet4Q',
  },
];

const user = '10000000-0000-4000-8000-000000000001';
const order = '20000000-0000-4000-8000-000000000001';
const shipment = '30000000-0000-4000-8000-000000000001';

const categories = {
  cement: 'Xi măng', steel: 'Thép', brick: 'Gạch xây', tile: 'Gạch lát nền',
  sand: 'Cát', stone: 'Đá', paint: 'Sơn', pipe: 'Ống nhựa',
};

// SKU, name, category (also the storefront artwork), unit, price, opening stock, brand, specification
const materials = [
  ['XM01', 'Xi măng Hà Tiên PCB40', 'cement', 'bao', 95000, 120, 'Hà Tiên', 'PCB40, 50 kg'],
  ['XM-IN40', 'Xi măng INSEE PCB40', 'cement', 'bao', 105000, 150, 'INSEE', 'PCB40, 50 kg'],
  ['THEP-C6', 'Thép cuộn Hòa Phát D6', 'steel', 'kg', 15500, 1200, 'Hòa Phát', 'CB240-T, Ø6 mm'],
  ['THEP-D10', 'Thép thanh vằn Hòa Phát D10', 'steel', 'cây', 125000, 300, 'Hòa Phát', 'D10, 11,7 m'],
  ['THEP-D12', 'Thép thanh vằn Hòa Phát D12', 'steel', 'cây', 172000, 220, 'Hòa Phát', 'D12, 11,7 m'],
  ['THEP-D16', 'Thép thanh vằn Hòa Phát D16', 'steel', 'cây', 298000, 160, 'Hòa Phát', 'D16, 11,7 m'],
  ['GACH-4L', 'Gạch ống 4 lỗ Tuynel', 'brick', 'viên', 1800, 8000, null, 'Đất nung, 80 × 80 × 180 mm'],
  ['MEN-6060', 'Gạch men lát nền 60x60', 'tile', 'm²', 185000, 320, 'Viglacera', '600 × 600 mm, vân đá'],
  ['CAT-XD', 'Cát vàng xây dựng', 'sand', 'm³', 390000, 200, null, 'Cát vàng hạt lớn'],
  ['DA-12', 'Đá dăm 1x2', 'stone', 'm³', 425000, 145, null, 'Cỡ hạt 10–20 mm'],
  ['SON-DLX', 'Sơn nội thất Dulux', 'paint', 'thùng', 1390000, 48, 'Dulux', 'Sơn nước nội thất, 18 L'],
  ['SON-KOVA', 'Sơn chống thấm Kova', 'paint', 'thùng', 1790000, 36, 'Kova', 'CT-11A, 20 kg'],
  ['ONG-BM90', 'Ống nhựa Bình Minh Ø90', 'pipe', 'cây', 195000, 110, 'Bình Minh', 'uPVC, Ø90 mm, 4 m'],
];

async function seedMaterials(db) {
  const now = new Date();
  await db.beginTransaction();
  try {
    for (const [id, name] of Object.entries(categories)) {
      await db.query('INSERT INTO xd_catalog.categories (id, name) VALUES (?, ?) ON DUPLICATE KEY UPDATE id=id', [id, name]);
    }
    for (const [id, name, category_id, unit, price, stock, brand, specification] of materials) {
      await db.query('INSERT INTO xd_catalog.products SET ? ON DUPLICATE KEY UPDATE id = id',
        [{ id, name, category_id, unit, price, brand, specification }]);
      await db.query('INSERT INTO xd_inventory.stock_balances SET ? ON DUPLICATE KEY UPDATE product_id = product_id',
        [{ product_id: id, on_hand: stock, created_at: now, updated_at: now }]);
    }
    // Upgrade only the original unbranded demo item.
    const [id, name, , , , , brand, specification] = materials[0];
    await db.query(`UPDATE xd_catalog.products SET name=?, brand=?, specification=?
      WHERE id=? AND name='Xi măng PCB40' AND category_id='cement' AND brand IS NULL AND specification IS NULL`,
      [name, brand, specification, id]);
    const [[result]] = await db.query(`SELECT COUNT(*) AS total FROM xd_catalog.products p
      JOIN xd_inventory.stock_balances b ON b.product_id=p.id
      WHERE p.id IN (?) AND p.price > 0 AND p.category_id IN (?)`,
      [materials.map(row => row[0]), Object.keys(categories)]);
    if (Number(result.total) !== materials.length) throw new Error('Incomplete catalog or stock balances');
    await db.commit();
    console.log('Verified catalog and stock rows:', result.total);
  } catch (error) {
    await db.rollback();
    throw error;
  }
}

async function seedDemo(db) {
  // Fixed primary keys make retries safe without resetting stock or order state.
  async function insert(table, row) {
    const key = Object.keys(row)[0];
    await db.query('INSERT INTO ?? SET ? ON DUPLICATE KEY UPDATE ?? = ??', [table, row, key, key]);
  }

  const now = new Date();
  await db.beginTransaction();
  try {
    for (const { role, ...account } of demoAccounts) {
      const [[existing]] = await db.execute('SELECT id FROM xd_identity.users WHERE email=?', [account.email]);
      if (existing) continue;

      const id = randomUUID();
      await db.query('INSERT INTO xd_identity.users SET ?', [{
        id, ...account, is_active: true, has_password: true, must_change_password: false,
      }]);
      await db.execute('INSERT INTO xd_identity.user_roles (user_id, role_id) VALUES (?, ?)', [id, role]);
      if (role === 'CUSTOMER') {
        await db.query('INSERT INTO xd_customer.customers SET ?', [{
          id: randomUUID(), user_id: id, name: account.display_name, status: 'ACTIVE',
        }]);
      }
    }

    await insert('xd_identity.users', {
      id: user, email: 'cloud-demo@example.invalid', display_name: 'Khách mẫu',
      password_hash: 'disabled', is_active: false, has_password: false,
    });
    await insert('xd_identity.user_roles', { user_id: user, role_id: 'CUSTOMER' });
    await insert('xd_customer.customers', { id: '40000000-0000-4000-8000-000000000001', user_id: user, name: 'Khách mẫu' });
    await insert('xd_supply.suppliers', {
      id: '50000000-0000-4000-8000-000000000001', code: 'NCC-DEMO',
      name: 'Nhà cung cấp mẫu', created_at: now, updated_at: now,
    });
    await insert('xd_sales.orders', {
      id: order, user_id: user, status: 'COMPLETED', total: 95000,
      delivery_recipient: 'Khách mẫu', delivery_phone: '0900000000', delivery_address_text: 'Địa chỉ mẫu',
    });
    await insert('xd_sales.order_items', { order_id: order, product_id: 'XM01', name: 'Xi măng PCB40', quantity: 1, unit_price: 95000 });
    await insert('xd_shipping.shipments', {
      id: shipment, sales_order_id: order, customer_id: user, tracking_code: 'XD-DEMO-001',
      status: 'DELIVERED', recipient: 'Khách mẫu', phone: '0900000000',
      address_text: 'Địa chỉ mẫu', payment_method: 'COD', order_total: 95000,
    });
    await insert('xd_shipping.shipment_status_history', {
      id: '60000000-0000-4000-8000-000000000001', shipment_id: shipment, status: 'DELIVERED',
    });
    await insert('xd_payment.payments', {
      id: '70000000-0000-4000-8000-000000000001', orderId: order, customerId: user,
      amount: 95000, method: 'COD', status: 'PAID', createdAt: now.toISOString(), expiresAt: now.toISOString(),
    });
    await insert('xd_reporting.sales_order_facts', { order_id: order, created_at: now, total: 95000 });
    await insert('xd_notification.notifications', {
      id: '80000000-0000-4000-8000-000000000001', recipient_id: user, type: 'ORDER_DELIVERED',
      title: 'Giao hàng thành công', message: 'Đơn hàng mẫu đã được giao.',
    });
    await db.commit();
    console.log('Demo seed complete');
  } catch (error) {
    await db.rollback();
    throw error;
  }
}

module.exports = { seedDemo, seedMaterials };
