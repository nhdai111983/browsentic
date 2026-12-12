import { describe, expect, test } from 'vitest';
import { escapeRegex, foldVietnamese, normalizeHost, rootDomainOf } from './normalize';

describe('foldVietnamese', () => {
  test('strips Vietnamese diacritics, folds đ/Đ to d, and collapses whitespace', () => {
    expect(foldVietnamese('  Báo cáo đơn hàng Đắk Lắk  ')).toBe('bao cao don hang dak lak');
    expect(foldVietnamese('Đổi mật khẩu tài khoản')).toBe('doi mat khau tai khoan');
  });

  test('handles empty or non-diacritic input cleanly', () => {
    expect(foldVietnamese('')).toBe('');
    expect(foldVietnamese('   ')).toBe('');
    expect(foldVietnamese('Check Open Pull Requests')).toBe('check open pull requests');
  });
});

describe('normalizeHost & rootDomainOf', () => {
  test('strips www. and m. prefixes and lowercases hostnames', () => {
    expect(normalizeHost('WWW.GitHub.com')).toBe('github.com');
    expect(normalizeHost('m.facebook.com')).toBe('facebook.com');
    expect(normalizeHost('https://www.Shopee.vn/flash-sale')).toBe('shopee.vn');
    expect(normalizeHost('chrome://extensions')).toBeUndefined();
    expect(normalizeHost('')).toBeUndefined();
  });

  test('computes rootDomainOf from URL or host including multi-part ccTLDs', () => {
    expect(rootDomainOf('https://www.github.com/nhdai111983/browsentic')).toBe('github.com');
    expect(rootDomainOf('https://mail.google.com/mail/u/0')).toBe('google.com');
    expect(rootDomainOf('https://shop.bbc.co.uk/news')).toBe('bbc.co.uk');
    expect(rootDomainOf('http://localhost:5173/test')).toBe('localhost:5173');
    expect(rootDomainOf('chrome://settings')).toBeUndefined();
  });
});

describe('escapeRegex', () => {
  test('escapes special regex characters safely', () => {
    const raw = 'price [100] (USD).*?+';
    const re = new RegExp(escapeRegex(raw));
    expect(re.test(raw)).toBe(true);
    expect(re.test('price 100 USD')).toBe(false);
  });
});
