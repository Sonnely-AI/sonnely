// spec/app/site/index.md, "Story: Check the service status"
import {
  Activity,
  Box,
  Boxes,
  Code2,
  Cpu,
  CreditCard,
  Fingerprint,
  MessageSquare,
  Radio,
  ReceiptText,
  Send,
  Terminal,
  Wallet,
} from "lucide-react";

const icons = {
  Activity,
  Box,
  Boxes,
  Code2,
  Cpu,
  CreditCard,
  Fingerprint,
  MessageSquare,
  Radio,
  ReceiptText,
  Send,
  Terminal,
  Wallet,
} as const;

export function ProductIcon({ name, size, className }: { name: string; size: number; className?: string }) {
  const Icon = (icons as Record<string, (typeof icons)[keyof typeof icons]>)[name] ?? Box;
  return <Icon className={className} size={size} aria-hidden="true" />;
}
