import { Card, CardTitle } from "../components/Card.tsx";

export function CardLinkExample() {
  return (
    <Card asChild>
      <a href="#order-1042"><CardTitle>Order 1042</CardTitle></a>
    </Card>
  );
}
