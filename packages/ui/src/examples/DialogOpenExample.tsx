import { Button } from "../components/Button.tsx";
import { CardFooter } from "../components/Card.tsx";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "../components/Dialog.tsx";

export const dialogExampleChildren = (
  <>
    <DialogTrigger asChild>
      <Button variant="destructive">Delete</Button>
    </DialogTrigger>
    <DialogContent>
      <DialogTitle>Delete the order?</DialogTitle>
      <CardFooter>
        <DialogClose asChild>
          <Button variant="outline">Keep</Button>
        </DialogClose>
        <Button variant="destructive">Delete</Button>
      </CardFooter>
    </DialogContent>
  </>
);

export function DialogOpenExample() {
  return <Dialog defaultOpen>{dialogExampleChildren}</Dialog>;
}
