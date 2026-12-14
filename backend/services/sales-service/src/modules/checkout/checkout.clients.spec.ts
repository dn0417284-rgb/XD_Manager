import { serviceFetch } from '../../../../../shared/service-http';
import { fetchCustomerAddress, requestShippingQuote } from './checkout.clients';

jest.mock('../../../../../shared/service-http', () => ({
  serviceFetch: jest.fn(),
  serviceOrigin: (name: string, port: number) => `http://${name}:${port}`,
}));

const reply = (status: number, body?: unknown) => ({
  ok: status >= 200 && status < 300, status, json: async () => body,
});
const fetchMock = () => jest.mocked(serviceFetch);

beforeEach(() => jest.resetAllMocks());

describe('fetchCustomerAddress', () => {
  it('gọi đúng đường dẫn và đọc recipient, phone, addressText', async () => {
    fetchMock().mockResolvedValue(reply(200, { recipient: 'An', phone: '09', addressText: 'Quy Nhơn' }) as any);
    await expect(fetchCustomerAddress('c1', 'a1')).resolves.toEqual({ recipient: 'An', phone: '09', addressText: 'Quy Nhơn' });
    expect(String(fetchMock().mock.calls[0][0])).toBe('http://customer:3001/customers/c1/addresses/a1');
  });

  it('404 là NOT_FOUND, lỗi khác là null', async () => {
    fetchMock().mockResolvedValue(reply(404) as any);
    await expect(fetchCustomerAddress('c1', 'a1')).resolves.toBe('NOT_FOUND');
    fetchMock().mockResolvedValue(reply(500) as any);
    await expect(fetchCustomerAddress('c1', 'a1')).resolves.toBeNull();
    fetchMock().mockRejectedValue(new Error('down'));
    await expect(fetchCustomerAddress('c1', 'a1')).resolves.toBeNull();
  });

  it('thiếu trường thì coi là lỗi dữ liệu', async () => {
    fetchMock().mockResolvedValue(reply(200, { recipient: 'An', phone: '', addressText: 'x' }) as any);
    await expect(fetchCustomerAddress('c1', 'a1')).resolves.toBeNull();
  });
});

describe('requestShippingQuote', () => {
  const input = { customerId: 'c1', address: { recipient: 'An', phone: '09', addressText: 'x' }, goodsSubtotal: '1', items: [] };

  it('gửi POST /quotes kèm body JSON', async () => {
    fetchMock().mockResolvedValue(reply(201, { quoteId: 'shqt-1', fee: 25000 }) as any);
    await expect(requestShippingQuote(input)).resolves.toEqual({ quoteId: 'shqt-1', fee: '25000' });
    const [url, init] = fetchMock().mock.calls[0];
    expect(String(url)).toBe('http://shipping:3005/quotes');
    expect(init).toMatchObject({ method: 'POST', body: JSON.stringify(input) });
  });

  it.each([
    [{ quoteId: 'q', fee: -1 }], [{ quoteId: 'q', fee: 1.5 }], [{ quoteId: 'q', fee: 'abc' }],
    [{ quoteId: 'q' }], [{ fee: 1 }], [{ quoteId: 'x'.repeat(37), fee: 1 }], [null],
  ])('từ chối phản hồi sai dạng %j', async (body) => {
    fetchMock().mockResolvedValue(reply(200, body) as any);
    await expect(requestShippingQuote(input)).resolves.toBeNull();
  });

  it('lỗi HTTP hoặc mạng thì trả null', async () => {
    fetchMock().mockResolvedValue(reply(503) as any);
    await expect(requestShippingQuote(input)).resolves.toBeNull();
    fetchMock().mockRejectedValue(new Error('down'));
    await expect(requestShippingQuote(input)).resolves.toBeNull();
  });
});
