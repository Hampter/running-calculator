export interface CoachUserService {
  authenticate(token: string): Promise<string | null>;
  isCoach(userId: string): Promise<boolean>;
  getUser(userId: string): Promise<{ id: string; email: string | null; emailConfirmed: boolean } | null>;
  approveUser(userId: string, coachId: string): Promise<void>;
  deleteUser(userId: string): Promise<void>;
}

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
};

function response(status: number, message: string): Response {
  return new Response(JSON.stringify({ message }), { status, headers });
}

export async function handleCoachUsers(request: Request, service: CoachUserService): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return response(405, 'Method not allowed.');

  const authorization = request.headers.get('Authorization');
  const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return response(401, 'Sign in required.');

  try {
    const callerId = await service.authenticate(token);
    if (!callerId) return response(401, 'Invalid or expired session.');
    if (!await service.isCoach(callerId)) return response(403, 'Coach access required.');

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return response(400, 'Invalid request.');
    }
    if (!body || typeof body !== 'object' || !('action' in body)) return response(400, 'Invalid request.');

    if (body.action === 'approve') {
      if (!('userId' in body) || typeof body.userId !== 'string' ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.userId)) {
        return response(400, 'Invalid user.');
      }
      const target = await service.getUser(body.userId);
      if (!target?.email || !target.emailConfirmed) {
        return response(400, 'The runner must confirm their email before approval.');
      }
      await service.approveUser(target.id, callerId);
      return response(200, 'Runner approved.');
    }

    if (body.action === 'delete') {
      if (!('userId' in body) || typeof body.userId !== 'string' ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.userId) ||
          !('email' in body) || typeof body.email !== 'string') {
        return response(400, 'Invalid user or confirmation.');
      }
      if (body.userId === callerId || await service.isCoach(body.userId)) {
        return response(403, 'Coach accounts cannot be deleted here.');
      }
      const target = await service.getUser(body.userId);
      if (!target?.email || target.email.toLowerCase() !== body.email.trim().toLowerCase()) {
        return response(400, 'The confirmation email does not match the account.');
      }
      await service.deleteUser(target.id);
      return response(200, 'User deleted.');
    }

    return response(400, 'Unknown action.');
  } catch (error) {
    console.error('Coach user operation failed', error);
    return response(500, 'The operation failed. Please try again.');
  }
}