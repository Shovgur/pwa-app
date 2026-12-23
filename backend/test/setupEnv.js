import { afterEach } from 'vitest';

if (process.env.DB_NAME === 'bookingo' || process.env.DB_NAME === 'bookingo_stage') {
  throw new Error('Тесты запрещены на боевой или stage БД с реальными бронями');
}
if (process.env.DB_HOST !== '127.0.0.1' || process.env.DB_PORT !== '54329' || process.env.DB_NAME !== 'bookingo_test') {
  throw new Error('Тесты разрешены только на временной локальной БД bookingo_test (127.0.0.1:54329)');
}

process.env.JWT_SECRET = 'test-jwt-secret-for-vitest-only-0123456789';
process.env.EMAIL_USER = '';
process.env.EMAIL_PASSWORD = '';
process.env.RESEND_API_KEY = '';
process.env.YOOKASSA_SHOP_ID = 'test_shop';
process.env.YOOKASSA_SECRET_KEY = 'test_secret_key';
process.env.TELEGRAM_BOT_TOKEN = '';
process.env.TELEGRAM_WEBHOOK_SECRET = '';
process.env.BASSEINY_RECORD_ENABLED = 'false';
process.env.POKER_PAY_ENABLED = 'true';
process.env.STAGE_SAFE_NOTIFY = '1';
process.env.PAYMENT_HOLD_SWEEP_MS = '0';

const blockedFetch = async (url) => {
  throw new Error(`Сеть отключена в тестах: ${String(url)}`);
};
globalThis.fetch = blockedFetch;

afterEach(() => {
  globalThis.fetch = blockedFetch;
});
