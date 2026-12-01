import { createClient } from 'npm:@supabase/supabase-js@2';
import { handleCoachUsers, type CoachUserService } from './handler.ts';

const supabaseUrl = Deno.env.get('SUPABASE_URL');
const secretKeys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}') as Record<string, string>;
const serviceRoleKey = secretKeys.default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!supabaseUrl || !serviceRoleKey) throw new Error('Supabase server configuration is missing.');

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const service: CoachUserService = {
  async authenticate(token) {
    const { data, error } = await admin.auth.getUser(token);
    return error ? null : data.user?.id ?? null;
  },
  async isCoach(userId) {
    const { data, error } = await admin.from('coach_accounts').select('user_id').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return Boolean(data);
  },
  async getUser(userId) {
    const { data, error } = await admin.auth.admin.getUserById(userId);
    if (error) throw error;
    return data.user ? { id: data.user.id, email: data.user.email ?? null, emailConfirmed: Boolean(data.user.email_confirmed_at) } : null;
  },
  async approveUser(userId, coachId) {
    const { error } = await admin.from('runner_access').upsert(
      { user_id: userId, approved_by: coachId },
      { onConflict: 'user_id', ignoreDuplicates: true },
    );
    if (error) throw error;
  },
  async deleteUser(userId) {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) throw error;
  },
};

Deno.serve((request) => handleCoachUsers(request, service));