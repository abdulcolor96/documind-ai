export type ChatCitation = {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  pageNumber: number | null;
  excerpt: string;
  rank: number;
  score: number;
};

export type ChatMessageDto = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  status: "complete" | "aborted" | "error" | null;
  createdAt: string;
  sources: ChatCitation[];
};

export type ConversationSummary = {
  id: string;
  title: string;
  updatedAt: string;
  scopeLocked: boolean;
  documentCount: number;
  messageCount: number;
};

export type ConversationDetail = {
  id: string;
  title: string;
  documentIds: string[];
  scopeLocked: boolean;
  messages: ChatMessageDto[];
};

export type ReadyDocumentOption = {
  id: string;
  title: string;
  originalFilename: string;
  collectionId?: string | null;
};

export type ChatMessageMetadata = {
  sources?: ChatCitation[];
};
