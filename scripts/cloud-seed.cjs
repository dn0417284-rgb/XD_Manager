const user = '10000000-0000-4000-8000-000000000001';
const order = '20000000-0000-4000-8000-000000000001';
const shipment = '30000000-0000-4000-8000-000000000001';

async function seedDemo(db) {
  // Fixed primary keys make retries safe without resetting stock or order state.
  async function insert(table, row) {
    const key = Object.keys(row)[0];
    await db.query('INSERT INTO ?? SET ? ON DUPLICATE KEY UPDATE ?? = ??', [table, row, key, key]);
  }

  const now = new Date();
  await db.beginTransaction();
  try {
    await insert('xd_identity.users', {
      id: user, email: 'cloud-demo@example.invalid', display_name: 'Khách mẫu',
      password_hash: 'disabled', is_active: false, has_password: false,
    });
    await insert('xd_identity.user_roles', { user_id: user, role_id: 'CUSTOMER' });
    await insert('xd_customer.customers', { id: '40000000-0000-4000-8000-000000000001', user_id: user, name: 'Khách mẫu' });
    await insert('xd_catalog.categories', { id: 'cement', name: 'Xi măng' });
    await insert('xd_catalog.products', { id: 'XM01', name: 'Xi măng PCB40', category_id: 'cement', unit: 'bao', price: 95000 });
    await insert('xd_inventory.stock_balances', { product_id: 'XM01', on_hand: 120, created_at: now, updated_at: now });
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

module.exports = { seedDemo };
