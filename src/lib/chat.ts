import type { ChatMessage } from "@/components/ChatThread";

type LeanMessage = {
  _id: unknown;
  sender: unknown;
  body: string;
  createdAt: Date;
};

// Shared by the thread page and the polling route so both label messages the
// same way.
export function toChatMessages(
  messages: LeanMessage[] | undefined,
  meId: string,
): ChatMessage[] {
  return (messages ?? []).map((message) => ({
    id: String(message._id),
    body: message.body,
    createdAt: new Date(message.createdAt).toISOString(),
    mine: String(message.sender) === meId,
  }));
}