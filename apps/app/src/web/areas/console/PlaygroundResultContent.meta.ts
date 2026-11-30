import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { PlaygroundResultContent } from "./playground-result-content.tsx";

export const meta: ComponentMeta<ComponentProps<typeof PlaygroundResultContent>> = {
  args: { endpoint: "responses", text: "A transaction fee pays for processing and prioritizing the transaction." },
  examples: {
    "Endpoint Redact": { endpoint: "redact", text: "Contact the sample customer at [redacted]." },
    "Endpoint Embeddings": { endpoint: "embeddings", data: [{ index: 0, embedding: [0.18, -0.41, 0.72] }], text: "" },
    "Endpoint Rerank": { endpoint: "rerank", data: [{ index: 0, relevance_score: 0.912 }], documents: ["Solana network fees"], text: "" },
    "Endpoint Systemone": { endpoint: "systemone", data: { decision: { noul: 0.814 } }, text: "" },
    "Endpoint Images Generations": { endpoint: "images/generations", imageUrl: "/apple-icon.png", text: "" },
    "Endpoint Images Edits": { endpoint: "images/edits", imageUrl: "/apple-icon.png", text: "" },
    "Endpoint Audio Transcriptions": { endpoint: "audio/transcriptions", text: "Welcome to Sonnely." },
    "Endpoint Audio Translations": { endpoint: "audio/translations", text: "Welcome to Sonnely." },
    "Endpoint Audio Speech": { endpoint: "audio/speech", audioUrl: "/samples/playground-speech.wav", text: "" },
    "Endpoint Convert File": { endpoint: "convert/file", text: "## Request summary\nThe model returned an answer and recorded its usage." },
    "Endpoint Realtime": { endpoint: "realtime", text: "Welcome to Sonnely." },
  },
};
