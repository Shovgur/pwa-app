import { describe, expect, it, vi, afterEach } from 'vitest'
import { apiConfirmEmailChange, apiRequestEmailChange, apiUpdateProfileName, buildProfileNameBody } from './profileApi'

describe('profile API payloads', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('сохранение имени не кладёт телефон в тело', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ id: 1, email: 'a@b.ru', name: 'Анна', phone: '+7999' }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    expect(buildProfileNameBody(' Анна ')).toEqual({ name: 'Анна' })
    expect(JSON.stringify(buildProfileNameBody('Анна'))).not.toContain('phone')
    await apiUpdateProfileName(' Анна ')
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body))
    expect(body).toEqual({ name: 'Анна' })
    expect(body.phone).toBeUndefined()
    expect(String(fetchMock.mock.calls[0][0])).toContain('/user/profile')
  })

  it('смена email: request затем confirm', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, email: 'new@mail.ru', token: 'jwt' }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await apiRequestEmailChange(' new@mail.ru ')
    await apiConfirmEmailChange('new@mail.ru', '123456')
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body))
    const confirmBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body))
    expect(String(fetchMock.mock.calls[0][0])).toContain('/user/change-email/request')
    expect(requestBody).toEqual({ newEmail: 'new@mail.ru' })
    expect(String(fetchMock.mock.calls[1][0])).toContain('/user/change-email/confirm')
    expect(confirmBody).toEqual({ newEmail: 'new@mail.ru', code: '123456' })
    expect(requestBody.phone).toBeUndefined()
  })
})
