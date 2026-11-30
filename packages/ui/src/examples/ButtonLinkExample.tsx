import { Button, type ButtonProps } from "../components/Button.tsx";

export type ButtonLinkExampleProps = Pick<ButtonProps, "disabled" | "loading"> & {
  onClick?: () => void;
};

export function ButtonLinkExample({ disabled, loading, onClick }: ButtonLinkExampleProps) {
  return (
    <Button asChild disabled={disabled} loading={loading}>
      <a href="#orders" onClick={() => onClick?.()}>Orders</a>
    </Button>
  );
}
