import type {
  CustomerBillingDetails,
  ManagedCoupon,
  RefundRequest,
} from '@slyxup/core';
import { useCallback, useEffect, useId, useState } from 'react';
import {
  type BillingPlan,
  billingManagement,
  listAdminPlans,
} from '../lib/api';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardDesc,
  CardHeader,
  CardTitle,
  Input,
} from './ui';

const money = (amount: number, currency: string) => {
  const formatter = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
  });
  return formatter.format(
    amount / 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2)
  );
};
const field = 'flex flex-col gap-2 text-xs font-medium text-slate-600';

export function BillingOperations({ projectId }: { projectId: string }) {
  const uid = useId();
  const [tab, setTab] = useState<'coupons' | 'refunds'>('coupons');
  const [coupons, setCoupons] = useState<ManagedCoupon[] | null>(null);
  const [refunds, setRefunds] = useState<RefundRequest[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState(false);
  const [review, setReview] = useState<RefundRequest | null>(null);
  const load = useCallback(async () => {
    if (tab === 'coupons') {
      const result = await billingManagement.coupons(projectId);
      if (result.ok) setCoupons(result.data.coupons);
      else setError(result.error);
    } else {
      const result = await billingManagement.refunds(projectId);
      if (result.ok) setRefunds(result.data.refunds);
      else setError(result.error);
    }
  }, [projectId, tab]);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <CardTitle>Customer care</CardTitle>
            <CardDesc>
              Controlled promotions and provider-backed refund review.
            </CardDesc>
          </div>
          <div className="flex gap-2">
            <Button
              variant={tab === 'coupons' ? 'secondary' : 'ghost'}
              onClick={() => {
                setTab('coupons');
                setError('');
              }}
            >
              Coupons
            </Button>
            <Button
              variant={tab === 'refunds' ? 'secondary' : 'ghost'}
              onClick={() => {
                setTab('refunds');
                setError('');
              }}
            >
              Refunds
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardBody className="space-y-5">
        {error && <Alert>{error}</Alert>}
        {tab === 'coupons' ? (
          <>
            <div className="flex flex-wrap justify-between gap-3">
              <p className="text-sm text-slate-500">
                Limits include reserved checkouts. Coupons are isolated by
                test/live mode.
              </p>
              <Button onClick={() => setEditor(!editor)} variant="outline">
                {editor ? 'Close editor' : 'Create coupon'}
              </Button>
            </div>
            {editor && (
              <form
                className="grid gap-4 rounded-xl bg-slate-50 p-5 sm:grid-cols-2"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const form = event.currentTarget;
                  const data = new FormData(form);
                  setBusy(true);
                  setError('');
                  const expires = String(data.get('expires') || '');
                  const result = await billingManagement.createCoupon(
                    projectId,
                    {
                      code: String(data.get('code')),
                      type: 'percentage',
                      amount: Number(data.get('amount')),
                      perUserLimit: Number(data.get('perUserLimit')),
                      maxRedemptions: Number(data.get('limit')),
                      ...(expires
                        ? { expiresAt: new Date(expires).toISOString() }
                        : {}),
                      userIds: String(data.get('users') || '')
                        .split(/[\s,]+/)
                        .filter(Boolean),
                    }
                  );
                  setBusy(false);
                  if (!result.ok) {
                    setError(result.error);
                    return;
                  }
                  setEditor(false);
                  await load();
                }}
              >
                <label htmlFor={`${uid}-field-1`} className={field}>
                  Code
                  <Input
                    id={`${uid}-field-1`}
                    name="code"
                    required
                    maxLength={32}
                    pattern="[A-Za-z0-9]+"
                    placeholder="WELCOME20"
                  />
                </label>
                <label htmlFor={`${uid}-field-2`} className={field}>
                  Discount percentage
                  <Input
                    id={`${uid}-field-2`}
                    name="amount"
                    type="number"
                    min={1}
                    max={100}
                    required
                    defaultValue={20}
                  />
                </label>
                <label htmlFor={`${uid}-field-3`} className={field}>
                  Total checkout limit
                  <Input
                    id={`${uid}-field-3`}
                    name="limit"
                    type="number"
                    min={1}
                    max={1000000}
                    required
                    defaultValue={100}
                  />
                </label>
                <label htmlFor={`${uid}-field-4`} className={field}>
                  Limit per user
                  <Input
                    id={`${uid}-field-4`}
                    name="perUserLimit"
                    type="number"
                    min={1}
                    max={100}
                    required
                    defaultValue={1}
                  />
                </label>
                <label htmlFor={`${uid}-field-5`} className={field}>
                  Expires at (your local time)
                  <Input
                    id={`${uid}-field-5`}
                    name="expires"
                    type="datetime-local"
                  />
                </label>
                <label htmlFor={`${uid}-field-6`} className={field}>
                  Eligible user IDs (optional)
                  <Input
                    id={`${uid}-field-6`}
                    name="users"
                    placeholder="Leave empty for all users"
                  />
                </label>
                <div className="sm:col-span-2">
                  <Button disabled={busy} type="submit">
                    {busy ? 'Creating…' : 'Create promotion'}
                  </Button>
                </div>
              </form>
            )}
            {coupons === null ? (
              <p className="text-sm text-slate-500">Loading coupons…</p>
            ) : coupons.length === 0 ? (
              <p className="rounded-xl border border-dashed p-6 text-sm text-slate-500">
                No coupons in this environment. Create a controlled promotion
                above.
              </p>
            ) : (
              <div className="grid gap-3 lg:grid-cols-2">
                {coupons.map((coupon) => (
                  <div
                    key={coupon.id}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex justify-between gap-3">
                      <strong className="font-mono text-sm">
                        {coupon.code}
                      </strong>
                      <Badge tone={coupon.isActive ? 'green' : 'gray'}>
                        {coupon.isActive ? 'Active' : 'Archived'}
                      </Badge>
                    </div>
                    <p className="mt-3 text-2xl font-semibold">
                      {coupon.type === 'percentage'
                        ? `${coupon.amount}% off`
                        : money(coupon.amount, coupon.currency || 'USD')}
                    </p>
                    <p className="my-3 text-xs text-slate-500">
                      {coupon.reservedCount ?? 0} /{' '}
                      {coupon.maxRedemptions ?? 'Unlimited'} reserved ·{' '}
                      {coupon.perUserLimit} per user
                      {coupon.expiresAt
                        ? ` · Ends ${new Date(coupon.expiresAt).toLocaleDateString()}`
                        : ''}
                    </p>
                    {coupon.isActive && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          const result = await billingManagement.archiveCoupon(
                            coupon.id
                          );
                          setBusy(false);
                          if (!result.ok) setError(result.error);
                          else await load();
                        }}
                      >
                        Archive coupon
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <p className="text-sm text-slate-500">
              Approval submits a real refund. Paddle may review it before
              returning funds.
            </p>
            {refunds === null ? (
              <p>Loading refund requests…</p>
            ) : refunds.length === 0 ? (
              <p className="rounded-xl border border-dashed p-6 text-sm text-slate-500">
                No refund requests for this project.
              </p>
            ) : (
              refunds.map((refund) => (
                <div
                  key={refund.id}
                  className="rounded-xl border border-slate-200 p-4"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <strong>{money(refund.amount, refund.currency)}</strong>
                    <Badge>
                      {refund.status === 'approved'
                        ? 'Awaiting provider'
                        : refund.status}
                    </Badge>
                  </div>
                  <p className="my-2 text-sm">{refund.reason}</p>
                  <p className="break-all font-mono text-xs text-slate-500">
                    User {refund.userId} · Invoice {refund.invoiceId}
                  </p>
                  {refund.status === 'pending' && (
                    <Button
                      className="mt-3"
                      variant="outline"
                      onClick={() => setReview(refund)}
                    >
                      Review request
                    </Button>
                  )}
                </div>
              ))
            )}
            {review && (
              <form
                className="space-y-3 rounded-xl bg-amber-50 p-5"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  const decision = String(data.get('decision')) as
                    | 'approve'
                    | 'reject';
                  setBusy(true);
                  setError('');
                  const result = await billingManagement.reviewRefund(
                    review.id,
                    decision,
                    String(data.get('note'))
                  );
                  setBusy(false);
                  if (!result.ok) setError(result.error);
                  else {
                    setReview(null);
                    await load();
                  }
                }}
              >
                <h3 className="font-semibold">
                  Review {money(review.amount, review.currency)} refund
                </h3>
                <label htmlFor={`${uid}-field-7`} className={field}>
                  Decision
                  <select
                    id={`${uid}-field-7`}
                    className="rounded-lg border bg-white p-3"
                    name="decision"
                  >
                    <option value="reject">Reject request</option>
                    <option value="approve">
                      Approve and submit real refund
                    </option>
                  </select>
                </label>
                <label htmlFor={`${uid}-field-8`} className={field}>
                  Review note
                  <Input
                    id={`${uid}-field-8`}
                    name="note"
                    required
                    minLength={3}
                    maxLength={1000}
                  />
                </label>
                <div className="flex gap-2">
                  <Button type="submit" disabled={busy}>
                    Confirm decision
                  </Button>
                  <Button variant="ghost" onClick={() => setReview(null)}>
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}

export function UserBillingDetails({
  projectId,
  userId,
}: { projectId: string; userId: string }) {
  const uid = useId();
  const [data, setData] = useState<CustomerBillingDetails | null>(null);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const result = await billingManagement.customer(projectId, userId);
    if (result.ok) setData(result.data);
    else setError(result.error);
  }, [projectId, userId]);
  useEffect(() => {
    void load();
    void listAdminPlans(projectId).then((r) => {
      if (r.ok) setPlans(r.data.plans.filter((p) => p.isActive));
      else setError(r.error);
    });
  }, [projectId, load]);
  return (
    <section className="space-y-4 rounded-xl border border-slate-200 p-4">
      <h3 className="text-base font-semibold">Billing & access</h3>
      {error && <Alert>{error}</Alert>}
      {!data ? (
        <p className="text-sm text-slate-500">Loading customer billing…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Subscriptions</p>
              <strong>{data.subscriptions.length}</strong>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Paid invoices</p>
              <strong>
                {data.invoices.filter((i) => i.status === 'paid').length}
              </strong>
            </div>
          </div>
          {data.subscriptions.map((sub) => (
            <p key={sub.id} className="text-sm">
              {plans.find((p) => p.id === sub.planId)?.name ?? sub.planId} ·{' '}
              <Badge>{sub.status}</Badge>
              {sub.currentPeriodEnd && (
                <span className="ml-2 text-xs text-slate-500">
                  Period ends{' '}
                  {new Date(sub.currentPeriodEnd).toLocaleDateString()}
                </span>
              )}
            </p>
          ))}
          {data.grants.map((grant) => (
            <div
              key={grant.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 p-3 text-xs"
            >
              <div>
                <strong>
                  {plans.find((p) => p.id === grant.planId)?.name ??
                    grant.planId}
                </strong>
                <p>
                  {grant.environment} ·{' '}
                  {grant.revokedAt
                    ? 'Revoked'
                    : new Date(grant.expiresAt) <= new Date()
                      ? 'Expired'
                      : `Until ${new Date(grant.expiresAt).toLocaleString()}`}
                </p>
                <p>{grant.reason}</p>
              </div>
              {!grant.revokedAt && new Date(grant.expiresAt) > new Date() && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    const result = await billingManagement.revokeGrant(
                      grant.id
                    );
                    setBusy(false);
                    if (!result.ok) setError(result.error);
                    else await load();
                  }}
                >
                  Revoke
                </Button>
              )}
            </div>
          ))}
        </>
      )}
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const fields = new FormData(form);
          setBusy(true);
          setError('');
          const result = await billingManagement.grant(projectId, {
            userId,
            planId: String(fields.get('plan')),
            expiresAt: new Date(String(fields.get('expires'))).toISOString(),
            reason: String(fields.get('reason')),
          });
          setBusy(false);
          if (!result.ok) setError(result.error);
          else {
            form.reset();
            await load();
          }
        }}
      >
        <label htmlFor={`${uid}-field-9`} className={field}>
          Complimentary plan
          <select
            id={`${uid}-field-9`}
            name="plan"
            required
            className="rounded-lg border bg-white p-3"
          >
            <option value="">Choose a plan</option>
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor={`${uid}-field-10`} className={field}>
          Access expires (local time)
          <Input
            id={`${uid}-field-10`}
            type="datetime-local"
            name="expires"
            required
          />
        </label>
        <label htmlFor={`${uid}-field-11`} className={`${field} sm:col-span-2`}>
          Reason
          <Input
            id={`${uid}-field-11`}
            name="reason"
            required
            minLength={3}
            maxLength={1000}
            placeholder="Support credit, partner access…"
          />
        </label>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={busy || !plans.length}>
            Grant timed access
          </Button>
          <p className="mt-2 text-xs text-slate-500">
            No charge is made. Access ends automatically; paid revenue stays
            unchanged.
          </p>
        </div>
      </form>
      {!!data?.invoices.length && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Recent invoices
          </h4>
          {data.invoices.slice(0, 10).map((invoice) => (
            <div key={invoice.id} className="flex justify-between text-xs">
              <span>{invoice.invoiceNumber || invoice.id.slice(0, 8)}</span>
              <span>
                {money(invoice.amount, invoice.currency)} · {invoice.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
