import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { parsePutCartItem } from './cart.dto';
import { CartService } from './cart.service';
import { fetchCatalogProducts } from './catalog.client';
import { multiplyQtyAndPrice } from './money-math.util';

jest.mock('./catalog.client', () => ({ fetchCatalogProducts: jest.fn() }));

const product = {
  id: 'p1', sku: 'S', name: 'Hạt điều', unit: 'Kg',
  listPrice: '240000', salePrice: '240000', quantityStep: '0.500', sellable: true,
};

function setup(existing: any = null) {
  const manager = {
    findOneOrFail: jest.fn().mockResolvedValue({ id: 'c1', version: 1 }),
    findOneBy: jest.fn().mockResolvedValue(existing),
    countBy: jest.fn().mockResolvedValue(0),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn().mockResolvedValue({ affected: existing ? 1 : 0 }),
    increment: jest.fn(),
  };
  const builder: any = {};
  for (const name of ['insert', 'values', 'orIgnore', 'updateEntity']) builder[name] = () => builder;
  builder.execute = jest.fn();
  const cartRepo = { createQueryBuilder: () => builder, findOneBy: jest.fn().mockResolvedValue(null) };
  const itemRepo = { find: jest.fn().mockResolvedValue([]) };
  const dataSource = { transaction: (work: any) => work(manager) };
  const service = new CartService(cartRepo as any, itemRepo as any, dataSource as any);
  return { service, manager, builder, itemRepo };
}

beforeEach(() => jest.mocked(fetchCatalogProducts).mockResolvedValue([product]));

it('tạo giỏ và thêm món với 3 chữ số thập phân', async () => {
  const { service, manager, builder } = setup();
  await service.putItem('u1', 'p1', { quantity: 1.5 });
  expect(builder.execute).toHaveBeenCalled();
  expect(manager.insert).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ quantity: '1.500' }));
});

it('PUT đặt lại số lượng, không cộng dồn', async () => {
  const { service, manager } = setup({ id: 'i1', version: 2, quantity: '1.000' });
  await service.putItem('u1', 'p1', { quantity: 2 });
  expect(manager.update).toHaveBeenCalledWith(expect.anything(), { id: 'i1' }, { quantity: '2.000', version: 3 });
});

it('từ chối số lượng sai bội số', async () => {
  await expect(setup().service.putItem('u1', 'p1', { quantity: 0.7 })).rejects.toThrow(BadRequestException);
});

it('từ chối expectedVersion cũ', async () => {
  const { service } = setup({ id: 'i1', version: 2 });
  await expect(service.putItem('u1', 'p1', { quantity: 1, expectedVersion: 1 })).rejects.toThrow(ConflictException);
});

it.each([0, -1, 'abc', 1.2345, NaN, Infinity])('từ chối số lượng %p', (quantity) => {
  expect(() => parsePutCartItem({ quantity })).toThrow(BadRequestException);
});

it('xóa món không có trong giỏ trả 404', async () => {
  await expect(setup().service.removeItem('u1', 'p1')).rejects.toThrow(NotFoundException);
});

it('catalog lỗi thì tạm tính là null', async () => {
  const { service, itemRepo } = setup();
  itemRepo.find.mockResolvedValue([{ productId: 'p1', quantity: '1.500', version: 1 }]);
  jest.mocked(fetchCatalogProducts).mockResolvedValue(null);
  expect((await service.get('u1')).subtotal).toBeNull();
});

it('tính tiền thập phân và làm tròn HALF_UP', () => {
  expect(multiplyQtyAndPrice('1.500', '240000')).toBe(360000n);
  expect(multiplyQtyAndPrice('0.005', '100')).toBe(1n);
});
