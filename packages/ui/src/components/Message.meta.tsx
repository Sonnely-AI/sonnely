import type { ComponentMeta } from "vibestack/stories";
import { Bubble, BubbleContent } from "./Bubble.tsx";
import { MessageContent, MessageFooter, MessageHeader, type MessageProps } from "./Message.tsx";

export const meta: ComponentMeta<MessageProps> = {
  args: {
    className: "max-w-lg",
    children: (
      <MessageContent>
        <MessageHeader>Assistant</MessageHeader>
        <Bubble variant="muted"><BubbleContent>Open Usage to see the request total and charges.</BubbleContent></Bubble>
        <MessageFooter>NEAR AI</MessageFooter>
      </MessageContent>
    ),
  },
};
