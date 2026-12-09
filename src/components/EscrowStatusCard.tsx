import { Anchor, Badge, Group, Paper, Skeleton, Stack, Text } from '@mantine/core';
import { IconLock } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ESCROW_STATUS_COPY,
  escrowService,
  formatMoney,
  PAYOUT_METHOD_LABELS,
  PAYOUT_STATUS_COLORS,
} from '../api/services/escrow.service';

const PAYOUT_LABEL = {
  on_hold: 'Waiting for traveler payout details',
  pending: 'Queued for payout',
  processing: 'Sending',
  paid: 'Paid to traveler',
  failed: 'Payout retrying',
} as const;

/**
 * Where the booking's money is: held, frozen by a dispute, released or refunded.
 * `bookingStatus` is only used to refetch when the booking changes.
 */
export function EscrowStatusCard({
  bookingId,
  bookingStatus,
  isTraveler,
}: {
  bookingId: string;
  bookingStatus: string;
  isTraveler: boolean;
}) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['booking-escrow', bookingId, bookingStatus],
    queryFn: () => escrowService.getBookingEscrow(bookingId),
  });

  if (isLoading) return <Skeleton height={120} radius="md" />;
  if (isError || !data) return null;

  const copy = ESCROW_STATUS_COPY[data.escrowStatus] ?? ESCROW_STATUS_COPY.none;
  const autoRelease =
    data.autoReleaseAt && ['held'].includes(data.escrowStatus) ? new Date(data.autoReleaseAt) : null;

  return (
    <Paper withBorder p="lg" radius="md">
      <Group justify="space-between" mb="xs">
        <Group gap="xs">
          <IconLock size={18} />
          <Text fw={700}>Payment protection</Text>
        </Group>
        <Badge color={copy.color} variant="light">
          {copy.label}
        </Badge>
      </Group>
      <Stack gap={6}>
        {data.amountHeld != null && (
          <Text size="sm">
            Amount paid: <b>{formatMoney(data.amountHeld, data.currency)}</b>
          </Text>
        )}
        <Text size="sm" c="dimmed">
          {copy.help}
        </Text>
        {autoRelease && (
          <Text size="sm">
            {isTraveler
              ? `Released to you automatically on ${autoRelease.toLocaleString()} unless the sender raises a dispute.`
              : `Confirm delivery, or raise a dispute before ${autoRelease.toLocaleString()}. After that the payment is released to the traveler automatically.`}
          </Text>
        )}
        {data.refundAmount != null && data.refundAmount > 0 && (
          <Text size="sm">
            Refunded to sender: <b>{formatMoney(data.refundAmount, data.currency)}</b>
          </Text>
        )}
        {data.payout && (
          <Group gap="xs">
            <Text size="sm">
              Traveler payout: <b>{formatMoney(data.payout.amount, data.payout.currency)}</b>
              {data.payout.method ? ` via ${PAYOUT_METHOD_LABELS[data.payout.method]}` : ''}
            </Text>
            <Badge size="sm" variant="light" color={PAYOUT_STATUS_COLORS[data.payout.status]}>
              {PAYOUT_LABEL[data.payout.status]}
            </Badge>
          </Group>
        )}
        {isTraveler && data.payout?.status === 'on_hold' && (
          <Anchor component={Link} to="/app/traveler/payouts" size="sm">
            Set up payouts to receive this money →
          </Anchor>
        )}
      </Stack>
    </Paper>
  );
}
