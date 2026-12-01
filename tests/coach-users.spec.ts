import { expect, test } from '@playwright/test';
import { handleCoachUsers, type CoachUserService } from '../supabase/functions/coach-users/handler';

const coachId = '11111111-1111-4111-8111-111111111111';
const runnerId = '22222222-2222-4222-8222-222222222222';
const otherCoachId = '33333333-3333-4333-8333-333333333333';
const unconfirmedId = '44444444-4444-4444-8444-444444444444';

function makeService() {
  const approvals: { userId: string; coachId: string }[] = [];
  const deletions: string[] = [];
  const service: CoachUserService = {
    authenticate: async (token) => token === 'coach-token' ? coachId : token === 'runner-token' ? runnerId : null,
    isCoach: async (userId) => userId === coachId || userId === otherCoachId,
    getUser: async (userId) => userId === runnerId
      ? { id: runnerId, email: 'runner@example.test', emailConfirmed: true }
      : userId === unconfirmedId ? { id: unconfirmedId, email: 'pending@example.test', emailConfirmed: false } : null,
    approveUser: async (userId, approvedBy) => { approvals.push({ userId, coachId: approvedBy }); },
    deleteUser: async (userId) => { deletions.push(userId); },
  };
  return { service, approvals, deletions };
}

function request(token: string | null, body: unknown): Request {
  return new Request('https://example.test/coach-users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
}

test('only authenticated coaches can approve an email-confirmed runner', async () => {
  const { service, approvals } = makeService();
  expect((await handleCoachUsers(request(null, { action: 'approve', userId: runnerId }), service)).status).toBe(401);
  expect((await handleCoachUsers(request('invalid', { action: 'approve', userId: runnerId }), service)).status).toBe(401);
  expect((await handleCoachUsers(request('runner-token', { action: 'approve', userId: runnerId }), service)).status).toBe(403);
  expect((await handleCoachUsers(request('coach-token', { action: 'approve', userId: 'invalid' }), service)).status).toBe(400);
  expect((await handleCoachUsers(request('coach-token', { action: 'approve', userId: unconfirmedId }), service)).status).toBe(400);
  expect((await handleCoachUsers(request('coach-token', { action: 'approve', userId: runnerId }), service)).status).toBe(200);
  expect(approvals).toEqual([{ userId: runnerId, coachId }]);
});

test('deletion requires a coach and matching account confirmation and protects coaches', async () => {
  const { service, deletions } = makeService();
  expect((await handleCoachUsers(request('runner-token', { action: 'delete', userId: runnerId, email: 'runner@example.test' }), service)).status).toBe(403);
  expect((await handleCoachUsers(request('coach-token', { action: 'delete', userId: runnerId, email: 'wrong@example.test' }), service)).status).toBe(400);
  expect((await handleCoachUsers(request('coach-token', { action: 'delete', userId: coachId, email: 'coach@example.test' }), service)).status).toBe(403);
  expect((await handleCoachUsers(request('coach-token', { action: 'delete', userId: otherCoachId, email: 'coach@example.test' }), service)).status).toBe(403);
  expect((await handleCoachUsers(request('coach-token', { action: 'delete', userId: runnerId, email: 'runner@example.test' }), service)).status).toBe(200);
  expect(deletions).toEqual([runnerId]);
});