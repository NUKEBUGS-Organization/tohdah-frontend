import {
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  Pagination,
  Paper,
  SegmentedControl,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useState } from 'react';
import { ApiRequestError } from '../../api/client';
import {
  escrowService,
  formatMoney,
  PAYOUT_METHOD_LABELS,
  PAYOUT_STATUS_COLORS,
  type PayoutMethod,
  type PayoutRow,
} from '../../api/services/escrow.service';
import { useApi } from '../../hooks/useApi';
import { usePagination } from '../../hooks/usePagination';
import { notify } from '../../utils/notify';
import { formatDateTime } from './adminHelpers';

const FILTERS = [
  { value: 'pending', label: 'To pay' },
  { value: 'failed', label: 'Failed' },
  { value: 'on_hold', label: 'On hold' },
  { value: 'paid', label: 'Paid' },
  { value: 'all', label: 'All' },
];

const MANUAL_METHODS: PayoutMethod[] = ['paypal', 'razorpay', 'remitly', 'wipay', 'bank_transfer'];

function errMsg(e: unknown) {
  return e instanceof ApiRequestError ? e.message : 'Request failed';
}

export function AdminPayoutsPage() {
  const [filter, setFilter] = useState('pending');
  const { page, limit, setPage } = usePagination(20);
  const list = useApi(
    () => escrowService.listPayouts({ status: filter === 'all' ? undefined : filter, page, limit }),
    [filter, page, limit],
  );
  const summary = useApi(() => escrowService.getSummary(), []);

  const [active, setActive] = useState<PayoutRow | null>(null);
  const [reference, setReference] = useState('');
  const [method, setMethod] = useState<PayoutMethod | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = () => {
    list.refetch();
    summary.refetch();
  };

  const openMarkPaid = (row: PayoutRow) => {
    setActive(row);
    setReference('');
    const m = row.method ?? row.traveler?.payoutMethod ?? null;
    setMethod(m && m !== 'stripe_connect' ? m : null);
  };

  const submitMarkPaid = async () => {
    if (!active || !reference.trim() || !method) return;
    setBusy(true);
    try {
      await escrowService.markPayoutPaid(active.id, { reference: reference.trim(), method });
      notify.success('Payout recorded as paid');
      setActive(null);
      refresh();
    } catch (e) {
      notify.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const retry = async (row: PayoutRow) => {
    try {
      const res = await escrowService.retryPayout(row.id);
      notify.info(`Payout is now: ${res.status.replace('_', ' ')}`);
      refresh();
    } catch (e) {
      notify.error(errMsg(e));
    }
  };

  const rows = list.data?.data ?? [];
  const totalPages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.limit)) : 1;
  const held = summary.data?.currentlyHeld ?? [];
  const payoutTotals = summary.data?.payouts ?? [];
  const sumPayouts = (status: string) =>
    payoutTotals
      .filter((p) => p.status === status)
      .map((p) => `${formatMoney(p.amount, p.currency)} (${p.count})`)
      .join(' · ') || '—';

  return (
    <Stack gap="lg">
      <div>
        <Title order={2} fz={24} fw={800}>
          Payouts &amp; escrow
        </Title>
        <Text c="dimmed" size="sm" mt={4}>
          Money held for bookings, and what is owed to travelers. Stripe Connect payouts send automatically; pay the
          rest manually (PayPal, Razorpay, Remitly, WiPay, bank) and record the reference here.
        </Text>
      </div>

      <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }}>
        <Paper withBorder p="md" radius="md">
          <Text size="xs" tt="uppercase" fw={700} c="dimmed">
            Held in escrow
          </Text>
          {summary.isLoading ? (
            <Skeleton h={28} mt={6} />
          ) : (
            <Text fw={800} fz="lg" mt={4}>
              {held.length
                ? held.map((h) => `${formatMoney(h.amount, h.currency)} ${h.escrowStatus === 'frozen' ? '(frozen)' : ''}`).join(' · ')
                : '—'}
            </Text>
          )}
        </Paper>
        {[
          ['To pay', 'pending'],
          ['Failed', 'failed'],
          ['Waiting on traveler', 'on_hold'],
        ].map(([label, status]) => (
          <Paper key={status} withBorder p="md" radius="md">
            <Text size="xs" tt="uppercase" fw={700} c="dimmed">
              {label}
            </Text>
            {summary.isLoading ? (
              <Skeleton h={28} mt={6} />
            ) : (
              <Text fw={800} fz="lg" mt={4}>
                {sumPayouts(status)}
              </Text>
            )}
          </Paper>
        ))}
      </SimpleGrid>

      <Paper withBorder radius="md" p="md">
        <Group justify="space-between" mb="md">
          <SegmentedControl
            value={filter}
            onChange={(v) => {
              setFilter(v);
              setPage(1);
            }}
            data={FILTERS}
          />
        </Group>

        {list.isLoading ? (
          <Stack gap="xs">
            <Skeleton h={40} />
            <Skeleton h={40} />
            <Skeleton h={40} />
          </Stack>
        ) : list.error ? (
          <Alert color="red">{list.error}</Alert>
        ) : rows.length === 0 ? (
          <Text c="dimmed" size="sm">
            Nothing here.
          </Text>
        ) : (
          <Table.ScrollContainer minWidth={900}>
            <Table verticalSpacing="sm" striped>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Traveler</Table.Th>
                  <Table.Th>Booking</Table.Th>
                  <Table.Th>Amount</Table.Th>
                  <Table.Th>Pay via</Table.Th>
                  <Table.Th>Status</Table.Th>
                  <Table.Th>Created</Table.Th>
                  <Table.Th />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.map((r) => {
                  const m = r.method ?? r.traveler?.payoutMethod ?? null;
                  return (
                    <Table.Tr key={r.id}>
                      <Table.Td>
                        <Text size="sm" fw={600}>
                          {r.traveler?.fullName ?? '—'}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {r.traveler?.email ?? ''} {r.traveler?.country ? `· ${r.traveler.country}` : ''}
                        </Text>
                      </Table.Td>
                      <Table.Td>{r.bookingRef ?? '—'}</Table.Td>
                      <Table.Td fw={700}>{formatMoney(r.amount, r.currency)}</Table.Td>
                      <Table.Td>
                        <Text size="sm">{m ? PAYOUT_METHOD_LABELS[m] : 'Not set'}</Text>
                        {r.traveler?.payoutHandle && (
                          <Text size="xs" c="dimmed" style={{ wordBreak: 'break-all' }}>
                            {r.traveler.payoutHandle}
                          </Text>
                        )}
                        {r.reference && (
                          <Text size="xs" c="dimmed">
                            Ref: {r.reference}
                          </Text>
                        )}
                      </Table.Td>
                      <Table.Td>
                        <Badge color={PAYOUT_STATUS_COLORS[r.status]} variant="light">
                          {r.status.replace('_', ' ')}
                        </Badge>
                        {r.failureReason && r.status !== 'paid' && (
                          <Text size="xs" c="red" mt={4} maw={220}>
                            {r.failureReason}
                          </Text>
                        )}
                      </Table.Td>
                      <Table.Td>
                        <Text size="xs">{formatDateTime(r.paidAt ?? r.createdAt ?? undefined)}</Text>
                      </Table.Td>
                      <Table.Td>
                        <Group gap="xs" wrap="nowrap">
                          {r.status !== 'paid' && r.status !== 'processing' && m !== 'stripe_connect' && (
                            <Button size="xs" onClick={() => openMarkPaid(r)}>
                              Mark paid
                            </Button>
                          )}
                          {(r.status === 'failed' || r.status === 'on_hold') && (
                            <Button size="xs" variant="light" onClick={() => void retry(r)}>
                              Retry
                            </Button>
                          )}
                        </Group>
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
        {totalPages > 1 && (
          <Group justify="center" mt="md">
            <Pagination value={page} onChange={setPage} total={totalPages} />
          </Group>
        )}
      </Paper>

      <Modal opened={!!active} onClose={() => setActive(null)} title="Record manual payout" centered>
        {active && (
          <Stack>
            <Text size="sm">
              Send <b>{formatMoney(active.amount, active.currency)}</b> to{' '}
              <b>{active.traveler?.fullName ?? 'the traveler'}</b>
              {active.traveler?.payoutHandle ? (
                <>
                  {' '}
                  at <b>{active.traveler.payoutHandle}</b>
                </>
              ) : null}
              , then record the transaction reference.
            </Text>
            <Select
              label="Paid via"
              data={MANUAL_METHODS.map((m) => ({ value: m, label: PAYOUT_METHOD_LABELS[m] }))}
              value={method}
              onChange={(v) => setMethod(v as PayoutMethod | null)}
              allowDeselect={false}
            />
            <TextInput
              label="Transaction reference"
              placeholder="e.g. PayPal transaction ID, UTR number"
              value={reference}
              onChange={(e) => setReference(e.currentTarget.value)}
              maxLength={200}
            />
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setActive(null)}>
                Cancel
              </Button>
              <Button loading={busy} disabled={!reference.trim() || !method} onClick={() => void submitMarkPaid()}>
                Mark as paid
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Stack>
  );
}
