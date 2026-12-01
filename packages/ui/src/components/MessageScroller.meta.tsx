import type { ComponentMeta } from "vibestack/stories";
import { Bubble, BubbleContent } from "./Bubble.tsx";
import { Message, MessageContent } from "./Message.tsx";
import { MessageScrollerButton, MessageScrollerContent, MessageScrollerItem, MessageScrollerProvider, MessageScrollerViewport, type MessageScrollerProps } from "./MessageScroller.tsx";

const turns = [
  { id: "usage", prompt: "What does the usage report show?", reply: "It shows request counts, token usage, and charges for this workspace. You can filter by model or provider." },
  { id: "receipt", prompt: "Where can I verify a response?", reply: "Download its verification receipt from Playground and open it on the verification page to inspect the evidence." },
];

export const meta: ComponentMeta<MessageScrollerProps> = {
  decorator: (story) => <MessageScrollerProvider><div className="h-40 w-full max-w-lg">{story()}</div></MessageScrollerProvider>,
  args: {
    children: (
      <>
        <MessageScrollerViewport aria-label="Messages" role="region">
          <MessageScrollerContent>
            {turns.flatMap(({ id, prompt, reply }) => [
              <MessageScrollerItem key={`${id}-prompt`} messageId={`${id}-prompt`} scrollAnchor>
                <Message align="end"><MessageContent><Bubble align="end" variant="muted"><BubbleContent>{prompt}</BubbleContent></Bubble></MessageContent></Message>
              </MessageScrollerItem>,
              <MessageScrollerItem key={`${id}-reply`} messageId={`${id}-reply`}>
                <Message><MessageContent>{reply}</MessageContent></Message>
              </MessageScrollerItem>,
            ])}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton />
      </>
    ),
  },
};
