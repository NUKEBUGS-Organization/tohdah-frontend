import { Anchor, Group, Text } from '@mantine/core';
import { BrandLogo } from './BrandLogo';

export function PublicFooter() {
  return (
    <Group
      justify="space-between"
      px={{ base: 24, sm: 48 }}
      py={32}
      wrap="wrap"
      gap="md"
      style={{
        borderTop: '1px solid #e2e8f0',
        background: '#f8fafc',
      }}
    >
      <Group gap="sm" wrap="nowrap">
        <BrandLogo kind="mark" h={28} />
        <Text fz={14} c="#64748b">
          © {new Date().getFullYear()} Tohdah™. All rights reserved.
        </Text>
      </Group>
      <Group gap={24}>
        <Anchor fz={14} c="#64748b" href="#">
          Privacy Policy
        </Anchor>
        <Anchor fz={14} c="#64748b" href="#">
          Terms of Service
        </Anchor>
        <Anchor fz={14} c="#64748b" href="#">
          Contact Support
        </Anchor>
      </Group>
    </Group>
  );
}
