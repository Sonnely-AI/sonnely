import { Alert, type AlertProps } from "@repo/ui";

export type FailureNoticeProps = {
  message?: string;
  className?: AlertProps["className"];
};

export function FailureNotice({ message, className }: FailureNoticeProps) {
  return message ? <Alert variant="destructive" className={className}>{message}</Alert> : null;
}
