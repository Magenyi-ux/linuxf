import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Check,
  Copy,
  GraduationCap,
  KeyRound,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  UserCheck,
  Users,
  Power,
  SlidersHorizontal,
  Mail,
  Trash2,
} from 'lucide-react';
import type { UserProfile } from '../types';
import { AdminEmailCampaigns } from './AdminEmailCampaigns';
import { trackEvent } from '../services/analytics';
import { useAuth } from '../contexts/AuthContext';
import { isSupabaseConfigured, supabase } from '../services/supabaseClient';
import {
  FIXED_REFERRAL_CODE,
  fetchAdminReferralCodeSummary,
  type AdminReferralCodeSummary,
} from '../services/referralService';

interface AdminDashboardProps {
  onBack: () => void;
}

type AdminSection = 'OVERVIEW' | 'USERS' | 'REFERRAL' | 'CONTROLS' | 'EMAIL';
type AdminUserRow = {
  id: string;
  display_name: string | null;
  role: string | null;
  email: string | null;
  created_at: string | null;
  ai_enabled: boolean;
  access_granted_at: string | null;
};

const roleLabel = (role: string | null | undefined): string =>
  role?.toUpperCase() === 'ADMIN' ? 'ADMIN' : 'STUDENT';

const roleClasses = (role: string | null | undefined): string =>
  role?.toUpperCase() === 'ADMIN'
    ? 'bg-red-50 text-red-700 border-red-100'
    : 'bg-emerald-50 text-emerald-700 border-emerald-100';

const formatId = (id: string): string => `${id.slice(0, 8)}…${id.slice(-4)}`;

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onBack }) => {
  const { profile: authProfile, user: authUser } = useAuth();
  const [section, setSection] = useState<AdminSection>('OVERVIEW');
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [referralSummary, setReferralSummary] = useState<AdminReferralCodeSummary>({
    code: FIXED_REFERRAL_CODE,
    total_signups: 0,
  });
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'ADMIN' | 'STUDENT'>('ALL');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [emergencyEnabled, setEmergencyEnabled] = useState(true);
  const [featureControls, setFeatureControls] = useState<Record<string, boolean>>({ 'online-ai': true, chatbot: true, 'deep-dive': true });
  const [premiumUserIds, setPremiumUserIds] = useState<string[]>([]);
  const [aiBlockedUserIds, setAiBlockedUserIds] = useState<string[]>([]);
  const [aiBlockBusy, setAiBlockBusy] = useState<string | null>(null);
  const [entitlementBusy, setEntitlementBusy] = useState<string | null>(null);
  const [cacheResetBusy, setCacheResetBusy] = useState(false);
  const [cacheResetStatus, setCacheResetStatus] = useState('');

  const isAdmin = authProfile?.role?.toUpperCase() === 'ADMIN';

  const fetchAdminData = useCallback(async () => {
    if (!isAdmin || !isSupabaseConfigured) return;
    setLoading(true);
    setError('');
    try {
      const [summary, profileResult] = await Promise.all([
        fetchAdminReferralCodeSummary(),
        supabase.rpc('admin_list_user_ai_access'),
      ]);

      if (profileResult.error) throw profileResult.error;
      setReferralSummary(summary);
      setUsers((profileResult.data || []) as AdminUserRow[]);

      // Controls/entitlements are loaded separately so a missing migration does not hide the core admin dashboard.
      const [globalResult, featureResult, entitlementResult, accountAiResult] = await Promise.all([
        supabase.from('app_control_settings').select('emergency_enabled').eq('singleton', true).maybeSingle(),
        supabase.from('feature_controls').select('feature_key,enabled'),
        supabase.from('user_entitlements').select('user_id,premium_enabled,expires_at'),
        supabase.from('user_ai_controls').select('user_id,ai_enabled'),
      ]);
      if (!globalResult.error && globalResult.data) setEmergencyEnabled(Boolean(globalResult.data.emergency_enabled));
      if (!featureResult.error && featureResult.data) {
        setFeatureControls(Object.fromEntries(featureResult.data.map((item: { feature_key: string; enabled: boolean }) => [item.feature_key, item.enabled])));
      }
      if (!accountAiResult.error && accountAiResult.data) {
        setAiBlockedUserIds(accountAiResult.data.filter((item: { user_id: string; ai_enabled: boolean }) => !item.ai_enabled).map((item: { user_id: string }) => item.user_id));
      }
      if (!entitlementResult.error && entitlementResult.data) {
        setPremiumUserIds(entitlementResult.data.filter((item: { user_id: string; premium_enabled: boolean; expires_at: string | null }) => item.premium_enabled && (!item.expires_at || new Date(item.expires_at).getTime() > Date.now())).map((item: { user_id: string }) => item.user_id));
      }
      trackEvent('admin_dashboard_refresh', { total_profiles: profileResult.data?.length || 0 });
    } catch (fetchError) {
      console.error('Failed to load admin dashboard:', fetchError);
      setError(fetchError instanceof Error ? fetchError.message : 'Could not load the admin dashboard.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void fetchAdminData();
  }, [fetchAdminData]);

  const totalAdmins = useMemo(
    () => users.filter((user) => roleLabel(user.role) === 'ADMIN').length,
    [users],
  );

  const totalStudents = Math.max(users.length - totalAdmins, 0);

  const filteredUsers = useMemo(() => {
    const query = userSearch.trim().toLowerCase();
    return users.filter((user) => {
      const matchesRole = roleFilter === 'ALL' || roleLabel(user.role) === roleFilter;
      const matchesQuery = !query
        || (user.display_name || '').toLowerCase().includes(query)
        || (user.email || '').toLowerCase().includes(query)
        || user.id.toLowerCase().includes(query);
      return matchesRole && matchesQuery;
    });
  }, [roleFilter, userSearch, users]);

  const resetQuestionCachesGlobally = async () => {
    if (!isAdmin || cacheResetBusy) return;
    const confirmed = window.confirm('Force every updated Examply client to delete downloaded question packs and download the current UnifiedQuestions bank on its next question load? Learning progress and account data will not be deleted.');
    if (!confirmed) return;
    setCacheResetBusy(true);
    setCacheResetStatus('');
    setError('');
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error('Please sign in again before using this admin control.');
      const response = await fetch('/api/question-bank/cache-control', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + accessToken, Accept: 'application/json' },
        cache: 'no-store',
      });
      const result = await response.json() as { epoch?: number; error?: string };
      if (!response.ok) throw new Error(result.error || 'The global cache reset could not be scheduled.');
      setCacheResetStatus('Global reset scheduled (epoch ' + result.epoch + '). Clients will clear question caches the next time they load questions.');
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'The global question cache reset failed.');
    } finally {
      setCacheResetBusy(false);
    }
  };
  const updateEmergencySwitch = async (enabled: boolean) => {
    if (!authUser) return;
    setError('');
    const { error: updateError } = await supabase.from('app_control_settings').update({ emergency_enabled: enabled, updated_at: new Date().toISOString(), updated_by: authUser.id }).eq('singleton', true);
    if (updateError) { setError('Could not update the emergency switch. Apply supabase/admin_controls_entitlements.sql and retry.'); return; }
    setEmergencyEnabled(enabled);
  };

  const updateFeatureSwitch = async (feature: string, enabled: boolean) => {
    if (!authUser) return;
    setError('');
    const { error: updateError } = await supabase.from('feature_controls').update({ enabled, updated_at: new Date().toISOString(), updated_by: authUser.id }).eq('feature_key', feature);
    if (updateError) { setError(`Could not update ${feature}. Apply the admin controls migration and retry.`); return; }
    setFeatureControls(current => ({ ...current, [feature]: enabled }));
  };

  const toggleAccountAi = async (user: AdminUserRow) => {
    setAiBlockBusy(user.id);
    setError('');
    const block = !aiBlockedUserIds.includes(user.id);
    const { error: updateError } = await supabase.from('user_ai_controls').upsert({
      user_id: user.id,
      ai_enabled: !block,
      ...(block ? {} : { access_granted_at: new Date().toISOString() }),
      note: block ? 'Blocked by admin portal' : 'Unblocked by admin portal',
      updated_at: new Date().toISOString(),
      updated_by: authUser?.id ?? null,
    }, { onConflict: 'user_id' });
    if (updateError) {
      setError('Could not update this account AI access. Apply the updated admin controls migration and check admin permissions.');
    } else {
      setAiBlockedUserIds(current => block ? [...current, user.id] : current.filter(id => id !== user.id));
    }
    setAiBlockBusy(null);
  };

  const togglePremium = async (user: AdminUserRow) => {
    setEntitlementBusy(user.id);
    setError('');
    const grant = !premiumUserIds.includes(user.id);
    const { error: updateError } = await supabase.from('user_entitlements').upsert({
      user_id: user.id,
      premium_enabled: grant,
      expires_at: null,
      note: grant ? 'Granted by admin portal' : 'Revoked by admin portal',
      updated_at: new Date().toISOString(),
      updated_by: authUser?.id ?? null,
    }, { onConflict: 'user_id' });
    if (updateError) setError('Could not update premium access. Apply supabase/admin_controls_entitlements.sql and check admin permissions.');
    else setPremiumUserIds(current => grant ? [...current, user.id] : current.filter(id => id !== user.id));
    setEntitlementBusy(null);
  };

  const copyReferralCode = async () => {
    try {
      await navigator.clipboard.writeText(FIXED_REFERRAL_CODE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('The referral code could not be copied. Please select and copy it manually.');
    }
  };

  if (!isAdmin) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center animate-fade-in">
        <div className="max-w-md w-full bg-white p-10 rounded-[40px] border border-gray-100 shadow-xl text-center">
          <div className="mx-auto mb-5 w-16 h-16 rounded-3xl bg-red-50 text-red-600 flex items-center justify-center">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-black text-gray-900">Admin access required</h2>
          <p className="mt-3 text-sm leading-relaxed text-gray-500 font-medium">
            This portal is protected by the Supabase admin role. Sign in with the approved administrator account to continue.
          </p>
          <button onClick={onBack} className="mt-7 inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gray-100 text-gray-700 text-sm font-black hover:bg-primary-50 hover:text-primary-700 transition-colors">
            <ArrowLeft className="w-4 h-4" /> Back to dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in max-w-6xl mx-auto pb-16">
      <div className="flex items-center justify-between gap-4 mb-5">
        <button onClick={onBack} className="inline-flex items-center gap-2 text-sm font-bold text-gray-400 hover:text-primary-600 transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back to dashboard
        </button>
        <button
          onClick={() => void fetchAdminData()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-100 text-gray-600 text-xs font-black hover:bg-primary-50 hover:text-primary-700 disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'REFRESHING…' : 'REFRESH DATA'}
        </button>
      </div>

      <section className="bg-white rounded-[28px] border border-primary-100 shadow-sm p-5 md:p-6 mb-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-primary-50 text-primary-600 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-black text-gray-900">Admin Portal &amp; RBAC</h1>
              <p className="text-xs font-medium text-gray-400">Role-Based Access Control System</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-black text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2">
            <Check className="w-4 h-4" /> SUPABASE ADMIN
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
          <AdminStatCard title="Total Users" value={users.length} color="text-primary-600" icon={<Users className="w-4 h-4" />} />
          <AdminStatCard title="Admins" value={totalAdmins} color="text-red-600" icon={<ShieldCheck className="w-4 h-4" />} />
          <AdminStatCard title="Moderators" value={0} color="text-blue-600" icon={<UserCheck className="w-4 h-4" />} />
          <AdminStatCard title="Students" value={totalStudents} color="text-emerald-600" icon={<GraduationCap className="w-4 h-4" />} />
        </div>
      </section>

      <nav className="flex gap-2 overflow-x-auto pb-1 mb-5" aria-label="Admin sections">
        {([
          ['OVERVIEW', 'Overview', Activity],
          ['USERS', 'Users', Users],
          ['REFERRAL', 'Referral', Share2],
          ['CONTROLS', 'Controls & Premium', SlidersHorizontal],
          ['EMAIL', 'Email campaigns', Mail],
        ] as const).map(([value, label, Icon]) => (
          <button
            key={value}
            onClick={() => setSection(value)}
            className={`shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-colors ${section === value ? 'bg-primary-600 text-white shadow-lg shadow-primary-500/20' : 'bg-white text-gray-500 border border-gray-100 hover:border-primary-200 hover:text-primary-700'}`}
          >
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </nav>

      {error && (
        <div className="mb-5 flex items-start gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-100 text-amber-800 text-xs font-bold">
          <span className="mt-0.5">!</span>
          <span>{error}</span>
        </div>
      )}

      {section === 'EMAIL' && <AdminEmailCampaigns />}

      {section === 'CONTROLS' && (
        <div className="space-y-5">
          <section className="rounded-[28px] border border-red-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="rounded-2xl bg-red-50 p-3 text-red-700"><Power className="h-5 w-5" /></div>
                <div><h2 className="text-lg font-black text-gray-900">Emergency kill switch</h2><p className="mt-1 max-w-xl text-sm text-gray-500">Disables premium AI feature access server-side for non-admin users. Admin accounts remain available for recovery.</p></div>
              </div>
              <button onClick={() => void updateEmergencySwitch(!emergencyEnabled)} className={`shrink-0 rounded-xl px-4 py-3 text-sm font-black ${emergencyEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-red-600 text-white'}`}>{emergencyEnabled ? 'SYSTEM ENABLED · TURN OFF' : 'EMERGENCY STOP ACTIVE · TURN ON'}</button>
            </div>
          </section>
          <section className="rounded-[28px] border border-amber-200 bg-amber-50/40 p-6 shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="rounded-2xl bg-amber-100 p-3 text-amber-800"><Trash2 className="h-5 w-5" /></div>
                <div>
                  <h2 className="text-lg font-black text-gray-900">Global question-cache reset</h2>
                  <p className="mt-1 max-w-xl text-sm text-gray-600">Admin-only control. Forces updated PWA and Android clients to discard downloaded question packs and fetch the current UnifiedQuestions bank. It does not delete accounts, attempts, or learning progress.</p>
                  {cacheResetStatus && <p className="mt-3 text-sm font-semibold text-emerald-700">{cacheResetStatus}</p>}
                </div>
              </div>
              <button disabled={cacheResetBusy} onClick={() => void resetQuestionCachesGlobally()} className="shrink-0 rounded-xl bg-amber-700 px-4 py-3 text-sm font-black text-white disabled:opacity-50">
                {cacheResetBusy ? 'Resetting…' : 'Force cache refresh'}
              </button>
            </div>
          </section>
          <section className="rounded-[28px] border border-gray-100 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-black text-gray-900">Per-feature switches</h2>
            <p className="mb-4 mt-1 text-sm text-gray-500">Changes are stored in Supabase and enforced by the API. Disable Online AI master blocker to stop all online AI requests; no deployment is required.</p>
            <div className="space-y-3">
              {(['online-ai', 'chatbot', 'deep-dive'] as const).map(feature => (
                <div key={feature} className="flex items-center justify-between gap-4 rounded-2xl border border-gray-100 p-4">
                  <div><p className="font-bold text-gray-800">{feature === 'online-ai' ? 'Online AI master blocker' : feature === 'chatbot' ? 'Ask Professor / AI' : 'Deep Dive & Research'}</p><p className="text-xs text-gray-500">Key: {feature}</p></div>
                  <button onClick={() => void updateFeatureSwitch(feature, !featureControls[feature])} className={`rounded-xl px-4 py-2 text-xs font-black ${featureControls[feature] ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'}`}>{featureControls[feature] ? 'ENABLED' : 'DISABLED'}</button>
                </div>
              ))}
            </div>
          </section>
          <section className="rounded-[28px] border border-red-100 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-black text-gray-900">Block or restore AI for specific accounts</h2>
            <p className="mb-4 mt-1 text-sm text-gray-500">This overrides premium access for the selected student only. Other accounts are unaffected. Administrators remain exempt so they can recover access.</p>
            <div className="mb-4 flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2">
              <Search className="h-4 w-4 text-gray-400" />
              <input value={userSearch} onChange={event => setUserSearch(event.target.value)} placeholder="Search email, name or user ID…" className="w-full bg-transparent text-sm outline-none" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead><tr className="border-b border-gray-100 text-[10px] uppercase tracking-widest text-gray-400"><th className="px-3 py-3">Student / email</th><th className="px-3 py-3">User ID</th><th className="px-3 py-3">AI access</th><th className="px-3 py-3">Access granted</th><th className="px-3 py-3">Action</th></tr></thead>
                <tbody>{filteredUsers.filter(user => roleLabel(user.role) !== 'ADMIN').map(user => {
                  const blocked = aiBlockedUserIds.includes(user.id);
                  return <tr key={user.id} className="border-b border-gray-50">
                    <td className="px-3 py-3"><div className="font-bold text-gray-800">{user.display_name || 'Student'}</div><div className="mt-1 text-xs text-gray-500">{user.email || 'No email available'}</div></td>
                    <td className="px-3 py-3 font-mono text-[11px] text-gray-500 break-all" title={user.id}>{user.id}</td>
                    <td className="px-3 py-3"><span className={blocked ? 'rounded-full bg-red-50 px-2 py-1 text-xs font-bold text-red-700' : 'rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700'}>{blocked ? 'BLOCKED' : 'ENABLED'}</span></td>
                    <td className="px-3 py-3 text-xs text-gray-500">{user.access_granted_at ? new Date(user.access_granted_at).toLocaleDateString() : 'Default access'}</td>
                    <td className="px-3 py-3"><button disabled={aiBlockBusy === user.id} onClick={() => void toggleAccountAi(user)} className={blocked ? 'rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 disabled:opacity-50' : 'rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-50'}>{aiBlockBusy === user.id ? 'Saving…' : blocked ? 'Restore AI' : 'Block AI'}</button></td>
                  </tr>;
                })}</tbody>
              </table>
              {filteredUsers.filter(user => roleLabel(user.role) !== 'ADMIN').length === 0 && <p className="py-5 text-center text-sm text-gray-400">No student accounts match this search.</p>}
            </div>
          </section>
          <section className="rounded-[28px] border border-gray-100 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-black text-gray-900">Grant or revoke premium</h2>
            <p className="mb-4 mt-1 text-sm text-gray-500">Premium is checked by the server. Search for an account, then change its entitlement.</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead><tr className="border-b border-gray-100 text-[10px] uppercase tracking-widest text-gray-400"><th className="px-3 py-3">Student</th><th className="px-3 py-3">Account ID</th><th className="px-3 py-3">Premium</th><th className="px-3 py-3">Action</th></tr></thead>
                <tbody>{filteredUsers.map(user => {
                  const hasPremium = premiumUserIds.includes(user.id);
                  return <tr key={user.id} className="border-b border-gray-50">
                    <td className="px-3 py-3 font-semibold text-gray-800">{user.display_name || 'Student'}</td>
                    <td className="px-3 py-3 font-mono text-xs text-gray-500">{formatId(user.id)}</td>
                    <td className="px-3 py-3"><span className={`rounded-lg px-2 py-1 text-xs font-bold ${hasPremium ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>{hasPremium ? 'ACTIVE' : 'INACTIVE'}</span></td>
                    <td className="px-3 py-3"><button disabled={entitlementBusy === user.id} onClick={() => void togglePremium(user)} className={`rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50 ${hasPremium ? 'bg-red-50 text-red-700' : 'bg-primary-50 text-primary-700'}`}>{entitlementBusy === user.id ? 'Saving…' : hasPremium ? 'Revoke' : 'Grant premium'}</button></td>
                  </tr>;
                })}</tbody>
              </table>
              {filteredUsers.length === 0 && <p className="py-8 text-center text-sm text-gray-400">No accounts match the current search/filter.</p>}
            </div>
          </section>
        </div>
      )}

      {section === 'OVERVIEW' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="p-3 rounded-2xl bg-primary-50 text-primary-600"><Share2 className="w-5 h-5" /></div>
              <div>
                <h2 className="text-lg font-black text-gray-900">Referral sign-ups</h2>
                <p className="text-xs text-gray-500 font-medium">Overall student sign-ups using the approved code.</p>
              </div>
            </div>
            <div className="rounded-2xl bg-primary-50 border border-primary-100 p-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-[10px] uppercase tracking-widest font-black text-primary-700">Total sign-ups</p>
                <p className="text-4xl font-black text-primary-700 mt-1">{referralSummary.total_signups}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase tracking-widest font-black text-primary-700">Fixed code</p>
                <p className="mt-1 inline-flex items-center gap-2 font-mono font-black text-gray-900 bg-white rounded-xl px-3 py-2 border border-primary-100">{referralSummary.code || FIXED_REFERRAL_CODE}</p>
              </div>
            </div>
          </section>

          <section className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="p-3 rounded-2xl bg-emerald-50 text-emerald-600"><KeyRound className="w-5 h-5" /></div>
              <div>
                <h2 className="text-lg font-black text-gray-900">Share the referral code</h2>
                <p className="text-xs text-gray-500 font-medium">There is one active code for this campaign.</p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-gray-50 p-4">
              <code className="flex-1 font-mono text-2xl font-black tracking-widest text-gray-900">{FIXED_REFERRAL_CODE}</code>
              <button onClick={() => void copyReferralCode()} className="p-3 rounded-xl bg-white border border-gray-200 text-gray-600 hover:text-primary-700 hover:border-primary-200 transition-colors" title="Copy referral code">
                {copied ? <Check className="w-5 h-5 text-emerald-600" /> : <Copy className="w-5 h-5" />}
              </button>
            </div>
            <p className="mt-4 text-xs text-gray-400 font-medium">Only accounts authenticated through Supabase are included in the total.</p>
          </section>

          <section className="lg:col-span-2 bg-white rounded-[28px] border border-gray-100 shadow-sm p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="p-3 rounded-2xl bg-blue-50 text-blue-600"><GraduationCap className="w-5 h-5" /></div>
              <div>
                <h2 className="text-lg font-black text-gray-900">Question bank &amp; study platform</h2>
                <p className="text-xs text-gray-500 font-medium">The PWA uses the same year-and-subject question bank as the learner experience.</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <StatusRow label="Offline study packs" value="Available" />
              <StatusRow label="Authentication" value={isSupabaseConfigured ? 'Connected' : 'Not configured'} />
              <StatusRow label="Analytics" value="PostHog enabled" />
            </div>
          </section>
        </div>
      )}

      {section === 'USERS' && (
        <section className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-5">
            <div>
              <h2 className="text-xl font-black text-gray-900">User profiles</h2>
              <p className="text-sm text-gray-500 font-medium">Search accounts and review their Supabase roles.</p>
            </div>
            <div className="flex gap-2">
              {(['ALL', 'ADMIN', 'STUDENT'] as const).map((role) => (
                <button key={role} onClick={() => setRoleFilter(role)} className={`px-3 py-2 rounded-xl text-[10px] font-black ${roleFilter === role ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-500'}`}>
                  {role}
                </button>
              ))}
            </div>
          </div>
          <div className="relative mb-5">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Search by name or user ID" className="w-full pl-11 pr-4 py-3 rounded-2xl bg-gray-50 border border-gray-100 outline-none focus:ring-2 focus:ring-primary-500 text-sm font-medium" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead><tr className="border-b border-gray-100">
                <th className="px-3 py-3 text-[10px] uppercase tracking-widest font-black text-gray-400">Student</th>
                <th className="px-3 py-3 text-[10px] uppercase tracking-widest font-black text-gray-400">Email</th>
                <th className="px-3 py-3 text-[10px] uppercase tracking-widest font-black text-gray-400">User ID</th>
                <th className="px-3 py-3 text-[10px] uppercase tracking-widest font-black text-gray-400">Joined</th>
                <th className="px-3 py-3 text-[10px] uppercase tracking-widest font-black text-gray-400">Role</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-50">
                {filteredUsers.map((user) => (
                  <tr key={user.id}>
                    <td className="px-3 py-4 font-bold text-gray-900">{user.display_name || 'Unnamed user'}</td>
                    <td className="px-3 py-4 text-xs text-gray-600">{user.email || '—'}</td>
                    <td className="px-3 py-4 text-xs font-mono text-gray-500 break-all" title={user.id}>{user.id}</td>
                    <td className="px-3 py-4 text-xs text-gray-600">{user.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}</td>
                    <td className="px-3 py-4"><span className={`inline-flex px-2.5 py-1 rounded-lg border text-[10px] font-black ${roleClasses(user.role)}`}>{roleLabel(user.role)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredUsers.length === 0 && <p className="py-10 text-center text-sm text-gray-400 font-medium">No profiles match this filter.</p>}
          </div>
        </section>
      )}

      {section === 'REFERRAL' && (
        <section className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-primary-50 text-primary-600"><Share2 className="w-5 h-5" /></div>
              <div>
                <h2 className="text-xl font-black text-gray-900">Referral campaign</h2>
                <p className="text-sm text-gray-500 font-medium">The campaign is intentionally simplified to one code.</p>
              </div>
            </div>
            <button onClick={() => void fetchAdminData()} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-100 text-gray-600 text-xs font-black hover:bg-primary-50 hover:text-primary-700"><RefreshCw className="w-4 h-4" /> Refresh</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-3xl bg-primary-50 border border-primary-100 p-6">
              <p className="text-[10px] uppercase tracking-widest font-black text-primary-700">Total student sign-ups</p>
              <p className="text-5xl font-black text-primary-700 mt-2">{referralSummary.total_signups}</p>
              <p className="mt-3 text-xs font-medium text-primary-700">This number is counted once per authenticated user.</p>
            </div>
            <div className="rounded-3xl bg-gray-50 border border-gray-100 p-6">
              <p className="text-[10px] uppercase tracking-widest font-black text-gray-500">Active referral code</p>
              <p className="font-mono text-4xl font-black tracking-widest text-gray-900 mt-2">{FIXED_REFERRAL_CODE}</p>
              <button onClick={() => void copyReferralCode()} className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-gray-200 text-xs font-black text-gray-700 hover:border-primary-200 hover:text-primary-700">{copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />} {copied ? 'COPIED' : 'COPY CODE'}</button>
            </div>
          </div>
          <div className="mt-5 p-4 rounded-2xl border border-blue-100 bg-blue-50 text-blue-800 text-xs font-bold">Legacy collaborator keys are no longer accepted by the PWA. New referral attribution is recorded through the fixed code only.</div>
        </section>
      )}
    </div>
  );
};

const AdminStatCard: React.FC<{ title: string; value: number; color: string; icon: React.ReactNode }> = ({ title, value, color, icon }) => (
  <div className="rounded-2xl bg-gray-50 border border-gray-100 p-4">
    <div className={`flex items-center gap-2 ${color}`}>
      {icon}
      <span className="text-[10px] uppercase tracking-widest font-black text-gray-500">{title}</span>
    </div>
    <p className={`mt-2 text-2xl font-black ${color}`}>{value}</p>
  </div>
);

const StatusRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex items-center justify-between gap-3 rounded-2xl border border-gray-100 bg-gray-50 px-4 py-3">
    <span className="text-xs font-bold text-gray-600">{label}</span>
    <span className="text-[10px] uppercase tracking-widest font-black text-emerald-700">{value}</span>
  </div>
);
