import { request, setToken } from './api'

export interface ProfileRecord {
  id: number
  email: string
  name: string | null
  phone: string | null
  created_at?: string
}

/** Тело PATCH /user/profile. Телефон с клиента не отправляется. */
export function buildProfileNameBody(name: string): { name: string } {
  return { name: name.trim() }
}

export function buildEmailRequestBody(newEmail: string): { newEmail: string } {
  return { newEmail: newEmail.trim() }
}

export function buildEmailConfirmBody(newEmail: string, code: string): { newEmail: string; code: string } {
  return { newEmail: newEmail.trim(), code: code.trim() }
}

export function apiUpdateProfileName(name: string) {
  return request<ProfileRecord>('/user/profile', {
    method: 'PATCH',
    body: JSON.stringify(buildProfileNameBody(name)),
  }, true)
}

export function apiRequestEmailChange(newEmail: string) {
  return request<{ success?: boolean; message?: string }>('/user/change-email/request', {
    method: 'POST',
    body: JSON.stringify(buildEmailRequestBody(newEmail)),
  }, true)
}

export async function apiConfirmEmailChange(newEmail: string, code: string) {
  const data = await request<{ success?: boolean; email: string; token?: string }>(
    '/user/change-email/confirm',
    {
      method: 'POST',
      body: JSON.stringify(buildEmailConfirmBody(newEmail, code)),
    },
    true,
  )
  if (typeof data.token === 'string' && data.token) setToken(data.token)
  return data
}
