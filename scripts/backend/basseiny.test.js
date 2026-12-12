import { describe, expect, it } from 'vitest'
import {
  buildRecordBody,
  cityFromAddress,
  feedOfferTitle,
  isClosedPool,
  isTestPool,
  lookupFeedPicture,
  partnerPhoto,
  mapComplex,
  mapSession,
  parseYandexFeed,
  photoMatchKey,
  normalizePartnerPhone,
  parseRecordId,
  sessionAmount,
  sexLabel,
  splitPersonName,
} from './basseiny.js'

describe('basseiny mapping', () => {
  it('нормализует телефон в 7XXXXXXXXXX', () => {
    expect(normalizePartnerPhone('+7 (999) 000-00-28')).toBe('79990000028')
    expect(normalizePartnerPhone('89990000028')).toBe('79990000028')
    expect(normalizePartnerPhone('9990000028')).toBe('79990000028')
    expect(normalizePartnerPhone('123')).toBeNull()
  })

  it('делит ФИО и подставляет Клиент без фамилии', () => {
    expect(splitPersonName('Иванов Савелий')).toEqual({ surname: 'Иванов', name: 'Савелий' })
    expect(splitPersonName('Савелий')).toEqual({ surname: 'Клиент', name: 'Савелий' })
    expect(splitPersonName('')).toEqual({ surname: 'Клиент', name: 'Клиент' })
  })

  it('считает взрослых и детей и подписывает пол', () => {
    const session = { price: '600', price_kid: '300', sex: '1' }
    expect(sessionAmount(session, 2, 1)).toBe(1500)
    expect(sessionAmount({ price: '600', sex: '2' }, 1, 0)).toBe(600)
    expect(sexLabel('0')).toBe('Мужской')
    expect(sexLabel('1')).toBe('Женский')
    expect(sexLabel('2')).toBe('Смешанный')
  })

  it('мапит комплекс и сеанс без секретов', () => {
    const complex = mapComplex({
      name: 'Чайка',
      code: 'abc123abc123abcd',
      adres: 'Турчанинов пер., 3, Москва',
      duration: '45',
      spravka: '0',
    }, 'abc123abc123abcd')
    expect(complex.bookable).toBe(true)
    expect(mapComplex({ name: 'Арбат', code: 'bbbbbbbbbbbbbbbb', adres: 'Москва' }, 'abc123abc123abcd').bookable).toBe(true)
    expect(complex.city).toBe('Москва')
    expect(cityFromAddress('Москва, ул. Остафьевская, дом 21')).toBe('Москва')
    expect(cityFromAddress('Малая Грузинская улица, 24к3, Москва, 123557')).toBe('Москва')
    expect(cityFromAddress('ул. Гагарина, д. 11, Щекино, Тульская область')).toBe('Щекино')
    expect(cityFromAddress('пос. Скуратово, город Тула, Маяковского д.49, Западный 2-й пос')).toBe('Тула')
    expect(cityFromAddress('Инженерная ул., 7, рабочий посёлок Нахабино')).toBe('Нахабино')
    expect(cityFromAddress('Зеленоград, корп. 860')).toBe('Зеленоград')
    expect(complex.medCert).toBe(false)
    const session = mapSession({ start: '2026-12-01 10:00:00', finish: '2026-12-01 11:00:00', places: 4, price: '600', sex: '2' })
    expect(session.priceKid).toBe(0)
    expect(session.places).toBe(4)
  })

  it('берёт фото из яндекс-фида, если имя совпало', () => {
    const xml = `
      <offer id="3"><name>Билет в бассейн «Чайка», Москва</name><picture>https://basseiny.online/attachments/yandex-feed/3-1200x900.jpg</picture><picture>https://basseiny.online/attachments/yandex-feed/3-square.jpg</picture></offer>
      <offer id="64"><name>Билет в бассейн «Косино 50 м», Москва</name><picture>https://basseiny.online/attachments/yandex-feed/64.jpg</picture></offer>
      <offer id="144"><name>Билет в бассейн на Степанова, Тула</name><picture>https://basseiny.online/attachments/yandex-feed/144.jpg</picture></offer>
      <offer id="104"><name>Билет в бассейн «Аграрный-Ветеринарный Университет», Омск</name><picture>https://basseiny.online/attachments/yandex-feed/104.jpg</picture></offer>
      <offer id="89"><name>Билет в бассейн «Центр синхронного плавания», Москва</name><picture>https://basseiny.online/attachments/yandex-feed/89.jpg</picture></offer>
      <offer id="20"><name>Билет в бассейн «Коломенский», Москва</name><picture>https://basseiny.online/attachments/yandex-feed/20.jpg</picture></offer>
      <offer id="21"><name>Билет в бассейн на Дмитровской, Москва, м. Дмитровская</name><picture>https://basseiny.online/attachments/yandex-feed/21.jpg</picture></offer>
      <offer id="117"><name>Билет в бассейн «Малаховка», Малаховка</name><picture>https://basseiny.online/attachments/yandex-feed/117.jpg</picture></offer>
    `
    const index = parseYandexFeed(xml)
    expect(feedOfferTitle('Билет в бассейн на Степанова, Тула')).toBe('Степанова')
    expect(photoMatchKey('Косино 50м')).toBe('косино 50м')
    expect(lookupFeedPicture('Чайка', index)).toBe('https://basseiny.online/attachments/yandex-feed/3-1200x900.jpg')
    expect(lookupFeedPicture('Косино 50м', index)).toBe('https://basseiny.online/attachments/yandex-feed/64.jpg')
    expect(lookupFeedPicture('Степанова г.Тула', index)).toBe('https://basseiny.online/attachments/yandex-feed/144.jpg')
    expect(lookupFeedPicture('Аграрный Университет', index)).toBe('https://basseiny.online/attachments/yandex-feed/104.jpg')
    expect(lookupFeedPicture('Олимп центр синхр плав', index)).toBe('https://basseiny.online/attachments/yandex-feed/89.jpg')
    expect(lookupFeedPicture('СК Коломенский', index)).toBe('https://basseiny.online/attachments/yandex-feed/20.jpg')
    expect(lookupFeedPicture('ФОК бассейн на Дмитровской', index)).toBe('https://basseiny.online/attachments/yandex-feed/21.jpg')
    expect(lookupFeedPicture('Малаховка МГАФК', index)).toBe('https://basseiny.online/attachments/yandex-feed/117.jpg')
    expect(lookupFeedPicture('Тест', index)).toBeNull()
    expect(partnerPhoto('Формула воды — открытый 25 м № 9')).toBe('/pool-photos/formulavody9.jpg')
    expect(partnerPhoto('Формула воды — открытый 50 м № 8')).toBe('/pool-photos/formulavody8.jpg')
    expect(isClosedPool('Лужники 25')).toBe(true)
    expect(isClosedPool('Лужники')).toBe(false)
    expect(isTestPool('Тест')).toBe(true)
    expect(isTestPool('Бассейн тест')).toBe(true)
    expect(isTestPool('Чайка')).toBe(false)
  })

  it('собирает запись и отмену', () => {
    const created = buildRecordBody({
      recordState: 0,
      code: 'abc',
      fullName: 'Савелий',
      phone: '79990000028',
      email: 'a@b.c',
      sessionStart: '2026-12-01 10:00:00',
      adults: 1,
      kids: 0,
    })
    expect(created.surname).toBe('Клиент')
    expect(created.recordId).toBeUndefined()
    expect(parseRecordId('412606')).toBe('412606')
    expect(parseRecordId(412606)).toBe('412606')
    const cancelled = buildRecordBody({ ...created, recordState: 1, recordId: '412606', fullName: 'Савелий', adults: 1, kids: 0, sessionStart: created.time })
    expect(cancelled.recordState).toBe(1)
    expect(cancelled.recordId).toBe('412606')
  })
})
