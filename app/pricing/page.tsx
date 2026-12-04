'use client';

import { useState, useEffect } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useRouter } from 'next/navigation';
import AppShell from '@/app/components/AppShell';
import { TitleRow, TextSel } from '@/app/components/terminal/ui';

/** Paid plans stay switched off until a live payment provider is set up. Set NEXT_PUBLIC_PAID_PLANS=on to open checkout. */
const PAID_OPEN = process.env.NEXT_PUBLIC_PAID_PLANS === 'on';
import SolanaCheckoutModal from '@/app/components/SolanaCheckoutModal';

type Plan = 'free' | 'pro' | 'max' | 'enterprise';
type Billing = 'monthly' | 'annual';

const plans = [
  {
    key: 'free' as Plan, name: 'Free',
    monthly: { price: '$0', period: 'forever', planId: '' },
    annual: { price: '$0', period: 'forever', planId: '' },
    description: 'Get started with prediction market intelligence',
    features: ['5 signals per day', 'Full markets feed', 'Market detail pages', 'Basic search & filters'],
    excluded: ['AI explanations', 'Telegram alerts', 'Full signals feed', 'Whale alerts'],
    cta: 'Get started',
  },
  {
    key: 'pro' as Plan, name: 'Pro',
    monthly: { price: '$9.99', was: '$14.99', period: '/month', planId: 'pro-monthly' },
    annual: { price: '$99.90', was: '$119.88', period: '/year', planId: 'pro-annual', perMonth: '$8.33/mo' },
    description: 'For serious traders who want the edge',
    features: ['Full signals feed', '30 AI explanations / month', 'Leaderboard + follow traders', 'In-app notifications', 'Full markets feed', 'Advanced search & filters'],
    excluded: ['Telegram alerts', 'Whale alerts', 'Copy trade'],
    cta: 'Upgrade to Pro',
  },
  {
    key: 'max' as Plan, name: 'Max',
    monthly: { price: '$24.99', was: '$34.99', period: '/month', planId: 'max-monthly' },
    annual: { price: '$249.90', was: '$299.88', period: '/year', planId: 'max-annual', perMonth: '$20.83/mo' },
    description: 'For power users who want every edge',
    features: ['Full signals feed', '150 AI explanations / month', 'Leaderboard + follow traders', 'Telegram trade alerts', 'Copy trade button', 'Whale wallet alerts', 'Priority support'],
    excluded: [],
    cta: 'Upgrade to Max',
  },
  {
    key: 'enterprise' as Plan, name: 'Enterprise',
    monthly: { price: 'Custom', period: 'pricing', planId: '' },
    annual: { price: 'Custom', period: 'pricing', planId: '' },
    description: 'For institutions that need API access and dedicated infrastructure',
    features: ['Everything in Max', 'Full API access', 'Custom signal thresholds', 'Dedicated support', 'Custom data feeds', 'SLA guarantee'],
    excluded: [],
    cta: 'Contact us',
  },
];

const PLAN_RANK: Record<Plan, number> = { free: 0, pro: 1, max: 2, enterprise: 3 };
const emailOf = (u: unknown): string | undefined => {
  const user = u as { linkedAccounts?: { type: string; address?: string }[]; email?: { address?: string } } | null;
  return user?.linkedAccounts?.find(a => a.type === 'email')?.address ?? user?.email?.address;
};

export default function PricingPage() {
  const { login, authenticated, ready, user } = usePrivy();
  const router = useRouter();
  const [billing, setBilling] = useState<Billing>('monthly');
  const [currentPlan, setCurrentPlan] = useState<Plan>('free');
  const [currentBilling, setCurrentBilling] = useState<Billing | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [emailModal, setEmailModal] = useState<{ plan: Plan } | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [solanaModal, setSolanaModal] = useState<{ planId: string } | null>(null);
  const userEmail = emailOf(user);

  useEffect(() => {
    if (!PAID_OPEN || !ready || !authenticated || !user?.id) return;
    fetch(`/api/subscription/status?userId=${user.id}`).then(r => r.json()).then(d => {
      setCurrentPlan(d.plan ?? 'free');
      const planCode = d.subscription?.planCode ?? '';
      if (planCode.includes('annual') || planCode.includes('wlbat') || planCode.includes('4xqiv')) setCurrentBilling('annual');
      else if (d.plan && d.plan !== 'free') setCurrentBilling('monthly');
    }).catch(() => {});
  }, [ready, authenticated, user]);

  const checkout = async (email: string, planId: string) => {
    setLoading(planId); setError(null);
    try {
      const res = await fetch('/api/subscription/initialize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, plan: planId, userId: user?.id }) });
      const data = await res.json();
      if (data.authorizationUrl) window.location.assign(data.authorizationUrl);
      else setError("Couldn't start checkout. Please try again.");
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(null);
    }
  };

  const subscribe = async (plan: Plan) => {
    if (plan === 'free') { router.push('/markets'); return; }
    if (plan === 'enterprise') { window.location.assign('mailto:hello@crada.fun?subject=Enterprise%20Plan%20Enquiry'); return; }
    if (!authenticated) { login(); return; }
    if (!userEmail) { setEmailModal({ plan }); return; }
    await checkout(userEmail, `${plan}-${billing}`);
  };

  const current = plans.find(p => p.key === currentPlan)!;

  return (
    <AppShell active={null} crumb={<b>Plans</b>}>
      <TitleRow
        title="Plans"
        finding={PAID_OPEN ? <>You&apos;re on <b>{current.name}</b>{currentBilling ? `, billed ${currentBilling}` : ''}. Launch prices while Crada is in beta. Cancel anytime.</> : <>You&apos;re on <b>Free</b>. Pro and Max open soon, at these launch prices.</>}
      />
      <div className="bar-row">
        <div style={{ padding: '10px 0' }}><TextSel<Billing> label="Billing" items={[['monthly', 'Monthly'], ['annual', 'Annual · 2 months free']]} value={billing} onChange={setBilling} /></div>
      </div>
      {error && <p className="card empty" style={{ marginTop: 16 }}>{error}</p>}

      <section className="card" style={{ marginTop: 24, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }} aria-label="Plans">
        {plans.map((plan, i) => {
          const info = plan[billing] as { price: string; period: string; planId: string; was?: string; perMonth?: string };
          const planId = `${plan.key}-${billing}`;
          const isSameTier = currentPlan === plan.key;
          const billingKnown = currentBilling !== null;
          const isExactCurrent = isSameTier && (plan.key === 'free' || !billingKnown || currentBilling === billing);
          const isSwitchToAnnual = isSameTier && plan.key !== 'free' && billingKnown && currentBilling === 'monthly' && billing === 'annual';
          const isSwitchToMonthly = isSameTier && plan.key !== 'free' && billingKnown && currentBilling === 'annual' && billing === 'monthly';
          const isDowngrade = authenticated && PLAN_RANK[plan.key] < PLAN_RANK[currentPlan];
          const paid = plan.key === 'pro' || plan.key === 'max';
          let cta = plan.cta;
          if (paid && !PAID_OPEN) cta = 'Coming soon';
          else if (isExactCurrent) cta = 'Current plan';
          else if (isSwitchToAnnual) cta = 'Switch to annual, save 17%';
          else if (isSwitchToMonthly) cta = 'Switch to monthly';
          else if (isDowngrade) cta = 'Downgrade';
          else if (loading === planId) cta = 'Redirecting…';
          const primary = paid && !isExactCurrent && !isDowngrade;

          return (
            <div key={plan.key} style={{ padding: 24, borderLeft: i ? '1px solid var(--rule)' : 0, display: 'flex', flexDirection: 'column', gap: 14, background: isSameTier ? 'var(--raised)' : undefined }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <h2 style={{ fontSize: 18, fontWeight: 600 }}>{plan.name}</h2>
                {isSameTier && <span className="note">Your plan</span>}
              </div>
              <div>
                <span className="num" style={{ fontSize: 30, fontWeight: 500 }}>{info.price}</span> <span className="muted">{info.period}</span>
                <div className="note" style={{ minHeight: 18 }}>{info.was ? <><s>{info.was}</s> launch price</> : null}{billing === 'annual' && info.perMonth ? ` · ${info.perMonth}` : ''}</div>
              </div>
              <p className="muted" style={{ minHeight: 40 }}>{plan.description}</p>
              <button className={`btn wide ${primary && PAID_OPEN ? 'primary' : ''}`} disabled={isExactCurrent || loading !== null || (paid && !PAID_OPEN)}
                style={isExactCurrent || (paid && !PAID_OPEN) ? { opacity: 0.6, cursor: 'default' } : undefined}
                onClick={() => {
                  if (isDowngrade) { window.location.assign('mailto:hello@crada.fun?subject=Plan%20Downgrade%20Request'); return; }
                  if (!isExactCurrent) subscribe(plan.key);
                }}>{cta}</button>
              {PAID_OPEN && paid && !isExactCurrent && !isDowngrade && (
                <button className="btn wide" onClick={() => { if (!authenticated) { login(); return; } setSolanaModal({ planId }); }}>Pay with USDC on Solana</button>
              )}
              <ul style={{ listStyle: 'none', display: 'grid', gap: 8, marginTop: 6 }}>
                {plan.features.map(f => <li key={f} style={{ display: 'flex', gap: 8 }}><span className="ink-accent" aria-hidden="true">✓</span>{f}</li>)}
                {plan.excluded.map(f => <li key={f} className="faint" style={{ display: 'flex', gap: 8 }}><span aria-hidden="true">–</span><span><span className="sr-only">Not included: </span>{f}</span></li>)}
              </ul>
            </div>
          );
        })}
      </section>

      <p className="note" style={{ marginTop: 16 }}>{PAID_OPEN ? 'All prices in USD. Pay by card through Lemon Squeezy or Paystack, or in USDC on Solana.' : 'Pro and Max are coming soon. Everything in Free is open to beta members now.'} Questions: <a href="mailto:hello@crada.fun" className="ink-accent">hello@crada.fun</a>.</p>

      {emailModal && (
        <div role="dialog" aria-modal="true" aria-labelledby="emH" style={{ position: 'fixed', inset: 0, zIndex: 60, display: 'grid', placeItems: 'center', background: 'rgba(0,0,0,.7)' }} onClick={() => setEmailModal(null)}>
          <div className="card" style={{ width: 'min(420px, 92vw)', padding: 24, boxShadow: '0 24px 60px rgba(0,0,0,.6)' }} onClick={e => e.stopPropagation()}>
            <h2 id="emH" style={{ fontSize: 16, fontWeight: 600 }}>Where should we send your receipt?</h2>
            <p className="muted" style={{ marginTop: 6 }}>Checkout needs an email address.</p>
            <input type="email" autoFocus value={emailInput} onChange={e => setEmailInput(e.target.value)} placeholder="you@example.com" aria-label="Email"
              style={{ width: '100%', height: 36, marginTop: 14, background: 'var(--ground)', border: '1px solid var(--control)', borderRadius: 6, padding: '0 10px', color: 'var(--text)' }} />
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button className="btn wide" onClick={() => setEmailModal(null)}>Cancel</button>
              <button className="btn wide primary" disabled={!emailInput.includes('@')} onClick={() => { const p = emailModal.plan; setEmailModal(null); checkout(emailInput.trim(), `${p}-${billing}`); }}>Continue</button>
            </div>
          </div>
        </div>
      )}

      {solanaModal && user?.id && (
        <SolanaCheckoutModal planId={solanaModal.planId} userId={user.id} email={userEmail}
          onClose={() => setSolanaModal(null)} onSuccess={() => { setSolanaModal(null); router.push('/signals'); }} />
      )}
    </AppShell>
  );
}
