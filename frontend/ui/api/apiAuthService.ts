import { requestJson } from './api';
import type { AuthResponse, AuthUser, LoginData, ProfileData, RegistrationData } from './types';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isStringOrNull = (value: unknown) => value === null || typeof value === 'string';

const isUser = (value: unknown): value is AuthUser =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  typeof value.email === 'string' &&
  typeof value.username === 'string' &&
  isStringOrNull(value.firstName) &&
  isStringOrNull(value.lastName) &&
  isStringOrNull(value.school) &&
  (value.grade === null || typeof value.grade === 'number') &&
  isStringOrNull(value.classLetter) &&
  typeof value.createdAt === 'string';

const toAuthResponse = (data: unknown): AuthResponse => {
  if (!isRecord(data) || typeof data.token !== 'string' || !isUser(data.user)) {
    throw new Error('Invalid auth response from API');
  }
  return { token: data.token, user: data.user };
};

const send = (method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body: unknown) =>
  requestJson(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

export const login = async (data: LoginData) => toAuthResponse(await send('POST', '/auth/login', data));

export const register = async (data: RegistrationData) =>
  toAuthResponse(await send('POST', '/auth/register', data));

const toUser = (data: unknown): AuthUser => {
  if (!isRecord(data) || !isUser(data.user)) {
    throw new Error('Invalid auth response from API');
  }
  return data.user;
};

export const getCurrentUser = async () => toUser(await requestJson('/auth/me'));

export const updateProfile = async (data: ProfileData) => toUser(await send('PATCH', '/auth/me', data));

export const changePassword = async (currentPassword: string, newPassword: string) => {
  await send('PUT', '/auth/me/password', { currentPassword, newPassword });
};

export const deleteAccount = async (password: string) => {
  await send('DELETE', '/auth/me', { password });
};
