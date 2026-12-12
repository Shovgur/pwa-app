import { describe, expect, it } from 'vitest'
import { cityCounts, filterMapItems, mapChromeAfter, pinMarkerElement, projectPins, venueCountLabel } from './mapPins'

describe('map pins', () => {
  it('склоняет площадки и не ставит точку без координат', () => {
    expect(venueCountLabel(1)).toBe('1 площадка')
    expect(venueCountLabel(2)).toBe('2 площадки')
    expect(venueCountLabel(5)).toBe('5 площадок')
    expect(venueCountLabel(11)).toBe('11 площадок')
    const pins = projectPins([
      { id: 'a', city: 'Москва', lat: 55.7, lng: 37.6 },
      { id: 'b', city: 'Москва', lat: null, lng: null },
      { id: 'c', city: 'Самара', lat: 53.2, lng: 50.1 },
    ])
    expect(pins.map((pin) => pin.item.id)).toEqual(['a', 'c'])
    expect(cityCounts([
      { city: 'Самара' },
      { city: 'Москва' },
      { city: 'Москва' },
    ]).map((row) => `${row.name}:${row.count}`)).toEqual(['Москва:2', 'Самара:1'])
  })

  it('фильтр: категория, потом город', () => {
    const items = [
      { kind: 'pool', city: 'Москва', title: 'Арбат', location: 'Москва' },
      { kind: 'poker', city: 'Москва', title: 'Green', location: 'Москва' },
      { kind: 'poker', city: 'Самара', title: 'Самара', location: 'Самара' },
    ]
    expect(filterMapItems(items, 'poker', '', '').map((item) => item.title)).toEqual(['Green', 'Самара'])
    expect(filterMapItems(items, 'poker', 'Москва', '').map((item) => item.title)).toEqual(['Green'])
    expect(filterMapItems(items, 'pool', 'Москва', '').map((item) => item.title)).toEqual(['Арбат'])
  })

  it('пин без фото и после ошибки картинки показывает знак', () => {
    const empty = pinMarkerElement({ kind: 'pool', title: 'МГУСиТ', city: 'Москва' }, false)
    expect(empty.querySelector('.cabinet-pin-fallback')?.textContent).toBe('🏊')
    expect(empty.querySelector('.cabinet-pin-label')).toBeNull()
    const broken = pinMarkerElement({ kind: 'poker', image: 'https://example.test/logo.png', title: 'Green', city: 'Москва' }, true)
    broken.querySelector('img')?.dispatchEvent(new Event('error'))
    expect(broken.querySelector('img')).toBeNull()
    expect(broken.querySelector('.cabinet-pin-fallback')?.textContent).toBe('♠')
    expect(broken.querySelector('.cabinet-pin-label')?.textContent).toContain('Green')
  })

  it('клик по карте поднимает чипы, Esc возвращает колонку', () => {
    expect(mapChromeAfter('split', 'map')).toBe('wide')
    expect(mapChromeAfter('wide', 'city')).toBe('wide')
    expect(mapChromeAfter('wide', 'escape')).toBe('split')
    expect(mapChromeAfter('wide', 'pin')).toBe('wide')
  })
})
