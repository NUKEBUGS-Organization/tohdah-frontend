import {
  Alert,
  Badge,
  Box,
  Button,
  Group,
  Paper,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { IconAlertTriangle, IconBuildingBank, IconCheck, IconExternalLink } from '@tabler/icons-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiRequestError } from '../../../api/client';
import {
  escrowService,
  formatMoney,
  PAYOUT_COUNTRIES,
  PAYOUT_HANDLE_HINTS,
  PAYOUT_METHOD_LABELS,
  PAYOUT_STATUS_COLORS,
  type PayoutMethod,
  type PayoutRow,
  type PayoutSettings,
} from '../../../api/services/escrow.service';
import { useApi } from '../../../hooks/useApi';
import { colors } from '../../../theme';
import { notify } from '../../../utils/notify';

const STATUS_LABEL: Record<PayoutRow['status'], string> = {
  on_hold: 'Waiting for your payout details',
  pending: 'Queued',
  processing: 'Sending',
  paid: 'Paid',
  failed: 'Failed — we will retry',
};

function errMsg(e: unknown): string {
  return e instanceof ApiRequestError ? e.message : 'Something went wrong. Please try again.';
}

/** Sum amounts per currency, e.g. "CA$90.00 · ₹1,200.00". */
function totals(rows: PayoutRow[], pick: (r: PayoutRow) => boolean): string {
  const by = new Map<string, number>();
  for (const r of rows) if (pick(r)) by.set(r.currency, (by.get(r.currency) ?? 0) + r.amount);
  if (by.size === 0) return formatMoney(0, 'USD');
  return [...by.entries()].map(([c, a]) => formatMoney(a, c)).join(' · ');
}

function PayoutSetupCard({
  settings,
  onSaved,
}: {
  settings: PayoutSettings;
  onSaved: (s: PayoutSettings) => void;
}) {
  const [country, setCountry] = useState<string | null>(settings.country);
  const [pickedMethod, setMethod] = useState<PayoutMethod | null>(
    settings.method && settings.method !== 'stripe_connect' ? settings.method : null,
  );
  const [handle, setHandle] = useState(settings.handle ?? '');
  const [saving, setSaving] = useState(false);
  const [connecting, setConnecting] = useState(false);

  const isStripeCountry = ['CA', 'US', 'GB'].includes(country ?? '');
  const manualOptions = useMemo<PayoutMethod[]>(() => {
    if (!country || isStripeCountry) return [];
    // Server is the source of truth once a country is saved; fall back to regional defaults.
    const fromServer = settings.country === country ? settings.availableMethods : null;
    const defaults: Record<string, PayoutMethod[]> = {
      IN: ['razorpay', 'remitly', 'paypal', 'bank_transfer'],
      PK: ['remitly', 'bank_transfer'],
      TT: ['wipay', 'paypal', 'remitly'],
      JM: ['wipay', 'paypal', 'remitly'],
      BB: ['wipay', 'paypal', 'remitly'],
      GY: ['wipay', 'remitly'],
    };
    const list: PayoutMethod[] = fromServer ?? defaults[country] ?? ['paypal', 'remitly', 'bank_transfer'];
    return list.filter((m) => m !== 'stripe_connect');
  }, [country, isStripeCountry, settings]);
  // A method chosen for another country no longer applies.
  const method = pickedMethod && manualOptions.includes(pickedMethod) ? pickedMethod : null;

  const save = async () => {
    if (!country) return;
    setSaving(true);
    try {
      const next = await escrowService.updatePayoutSettings(
        isStripeCountry ? { country } : { country, method: method ?? undefined, handle: handle.trim() },
      );
      onSaved(next);
      notify.success(isStripeCountry ? 'Country saved. Now connect Stripe.' : 'Payout details saved');
    } catch (e) {
      notify.error(errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  const connectStripe = async () => {
    setConnecting(true);
    try {
      if (settings.country !== country) {
        onSaved(await escrowService.updatePayoutSettings({ country: country! }));
      }
      const { url } = await escrowService.startStripeOnboarding();
      window.location.assign(url);
    } catch (e) {
      notify.error(errMsg(e));
      setConnecting(false);
    }
  };

  const openDashboard = async () => {
    try {
      const { url } = await escrowService.openStripeDashboard();
      window.open(url, '_blank', 'noopener');
    } catch (e) {
      notify.error(errMsg(e));
    }
  };

  const hint = method ? PAYOUT_HANDLE_HINTS[method] : null;

  return (
    <Paper radius="md" p="xl" withBorder shadow="xs">
      <Group justify="space-between" mb="md">
        <Group gap="xs">
          <IconBuildingBank size={20} />
          <Text fw={700} fz={16}>
            How you get paid
          </Text>
        </Group>
        {settings.ready ? (
          <Badge color="green" leftSection={<IconCheck size={12} />}>
            Ready
          </Badge>
        ) : (
          <Badge color="yellow">Setup needed</Badge>
        )}
      </Group>

      <Stack gap="md">
        <Select
          label="Country where you receive money"
          placeholder="Choose a country"
          data={PAYOUT_COUNTRIES}
          value={country}
          onChange={setCountry}
          searchable
          allowDeselect={false}
        />

        {country && isStripeCountry && (
          <Stack gap="xs">
            <Text fz={14} c={colors.mutedText}>
              Payouts in your country go straight to your bank through Stripe. Stripe will verify your identity and
              bank account; this takes a few minutes.
            </Text>
            {!settings.stripe.configured && (
              <Alert color="yellow" icon={<IconAlertTriangle size={16} />}>
                Stripe payouts are not enabled on this environment yet.
              </Alert>
            )}
            {settings.stripe.accountConnected && settings.stripe.payoutsEnabled ? (
              <Group>
                <Badge color="green">Stripe connected</Badge>
                <Button variant="subtle" size="xs" rightSection={<IconExternalLink size={14} />} onClick={openDashboard}>
                  Open Stripe dashboard
                </Button>
              </Group>
            ) : (
              <Button
                onClick={connectStripe}
                loading={connecting}
                disabled={!settings.stripe.configured}
                w="fit-content"
              >
                {settings.stripe.accountConnected ? 'Finish Stripe setup' : 'Connect with Stripe'}
              </Button>
            )}
          </Stack>
        )}

        {country && !isStripeCountry && (
          <>
            <Select
              label="Payout method"
              placeholder="Choose how to receive money"
              data={manualOptions.map((m) => ({ value: m, label: PAYOUT_METHOD_LABELS[m] }))}
              value={method}
              onChange={(v) => setMethod(v as PayoutMethod | null)}
              allowDeselect={false}
            />
            {hint && (
              <TextInput
                label={hint.label}
                placeholder={hint.placeholder}
                value={handle}
                onChange={(e) => setHandle(e.currentTarget.value)}
                maxLength={200}
              />
            )}
            <Text fz={12} c={colors.subtleText}>
              Payouts are sent by the Tohdah team, usually within 2 business days after release.
            </Text>
            <Button
              onClick={save}
              loading={saving}
              disabled={!method || handle.trim().length < 3}
              w="fit-content"
            >
              Save payout details
            </Button>
          </>
        )}
      </Stack>
    </Paper>
  );
}

export function TravelerPayoutsPage() {
  const [params, setParams] = useSearchParams();
  const settingsQ = useApi(() => escrowService.getPayoutSettings(), []);
  const payoutsQ = useApi(() => escrowService.getMyPayouts(), []);
  // Latest settings returned by a save; otherwise what was loaded.
  const [saved, setSettings] = useState<PayoutSettings | null>(null);
  const settings = saved ?? settingsQ.data;

  // Back from Stripe onboarding: show a note and refresh status.
  useEffect(() => {
    const s = params.get('stripe');
    if (!s) return;
    if (s === 'return') notify.info('Stripe setup updated. It can take a minute for Stripe to confirm.');
    params.delete('stripe');
    setParams(params, { replace: true });
    settingsQ.refetch();
    payoutsQ.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = payoutsQ.data ?? [];

  return (
    <Stack gap="lg" pb={48}>
      <Box>
        <Title order={2} fz={26} fw={700} c={colors.navyDeep}>
          Payouts
        </Title>
        <Text fz={15} c={colors.mutedText} mt={6}>
          Senders pay into Tohdah escrow. When delivery is confirmed (or 72 hours after your proof of delivery with no
          dispute) your earnings are released and paid out.
        </Text>
      </Box>

      <SimpleGrid cols={{ base: 1, md: 3 }} spacing="lg">
        {[
          { label: 'Paid out', value: totals(rows, (r) => r.status === 'paid') },
          {
            label: 'On the way',
            value: totals(rows, (r) => r.status === 'pending' || r.status === 'processing' || r.status === 'failed'),
          },
          { label: 'Waiting for your details', value: totals(rows, (r) => r.status === 'on_hold') },
        ].map((c) => (
          <Paper key={c.label} radius="md" p="lg" withBorder shadow="xs">
            <Text fz={12} fw={700} tt="uppercase" c={colors.subtleText}>
              {c.label}
            </Text>
            {payoutsQ.isLoading ? (
              <Skeleton height={36} mt="sm" />
            ) : (
              <Text fz={26} fw={800} mt="xs">
                {c.value}
              </Text>
            )}
          </Paper>
        ))}
      </SimpleGrid>

      {settings && !settings.ready && rows.some((r) => r.status === 'on_hold') && (
        <Alert color="yellow" icon={<IconAlertTriangle size={16} />}>
          You have earnings waiting. Finish your payout setup below to receive them.
        </Alert>
      )}

      {settingsQ.isLoading || !settings ? (
        <Skeleton height={220} radius="md" />
      ) : (
        <PayoutSetupCard settings={settings} onSaved={(s) => { setSettings(s); payoutsQ.refetch(); }} />
      )}

      <Paper radius="md" withBorder shadow="xs" p="md">
        <Text fw={700} fz={16} mb="sm">
          Payout history
        </Text>
        {payoutsQ.isLoading ? (
          <Stack gap="xs">
            <Skeleton height={40} />
            <Skeleton height={40} />
          </Stack>
        ) : payoutsQ.error ? (
          <Text c="dimmed" size="sm">
            Could not load payouts.
          </Text>
        ) : rows.length === 0 ? (
          <Text c={colors.mutedText} fz={14}>
            No payouts yet. Earnings appear here when a booking's escrow is released.
          </Text>
        ) : (
          <Table.ScrollContainer minWidth={560}>
            <Table verticalSpacing="sm">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Booking</Table.Th>
                  <Table.Th>Amount</Table.Th>
                  <Table.Th>Method</Table.Th>
                  <Table.Th>Status</Table.Th>
                  <Table.Th>Date</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.map((r) => (
                  <Table.Tr key={r.id}>
                    <Table.Td>{r.bookingRef ?? '—'}</Table.Td>
                    <Table.Td fw={700}>{formatMoney(r.amount, r.currency)}</Table.Td>
                    <Table.Td>{r.method ? PAYOUT_METHOD_LABELS[r.method] : '—'}</Table.Td>
                    <Table.Td>
                      <Badge color={PAYOUT_STATUS_COLORS[r.status]} variant="light">
                        {STATUS_LABEL[r.status]}
                      </Badge>
                    </Table.Td>
                    <Table.Td>{r.paidAt || r.createdAt ? new Date((r.paidAt ?? r.createdAt)!).toLocaleDateString() : '—'}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Paper>
    </Stack>
  );
}
