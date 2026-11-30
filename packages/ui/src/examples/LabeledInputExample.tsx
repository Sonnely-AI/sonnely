import { useId } from "react";
import { Input } from "../components/Input.tsx";
import { Label } from "../components/Label.tsx";

export function LabeledInputExample() {
  const quantityId = useId();
  return (
    <Label htmlFor={quantityId}>Quantity<Input id={quantityId} /></Label>
  );
}
