import fs from "node:fs";
import path from "node:path";
import type {
  ConversationRecord,
  CreationRecord,
  GenerationRecord,
  StoreData,
} from "./types.js";

const EMPTY_STORE: StoreData = {
  conversations: [],
  generations: [],
  creations: [],
};

/**
 * A deliberately small persistence layer for the assignment.
 *
 * State is stored per browser client in a JSON file and mirrored media lives under
 * `<dataDir>/media`. The read/write API is intentionally the same shape a Supabase
 * adapter would expose, so swapping in a hosted database later does not touch routes.
 */
export class FileStore {
  readonly dataDir: string;
  readonly mediaDir: string;
  private data: StoreData = structuredClone(EMPTY_STORE);
  private writeChain: Promise<void> = Promise.resolve();

  constructor(dataDir: string, private readonly storeFile = "store.json") {
    this.dataDir = dataDir;
    this.mediaDir = path.join(dataDir, "media");
    fs.mkdirSync(this.mediaDir, { recursive: true });
    this.load();
  }

  private get storePath(): string {
    return path.join(this.dataDir, this.storeFile);
  }

  private load(): void {
    try {
      if (!fs.existsSync(this.storePath)) return;
      const parsed = JSON.parse(fs.readFileSync(this.storePath, "utf8")) as Partial<StoreData>;
      this.data = {
        conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
        generations: Array.isArray(parsed.generations) ? parsed.generations : [],
        creations: Array.isArray(parsed.creations) ? parsed.creations : [],
      };
    } catch (error) {
      console.warn(
        `[store] Could not read ${this.storeFile}; starting with an empty store.`,
        error instanceof Error ? error.message : error,
      );
      this.data = structuredClone(EMPTY_STORE);
    }
  }

  private persist(): void {
    const snapshot = JSON.stringify(this.data, null, 2);
    this.writeChain = this.writeChain
      .catch(() => undefined)
      .then(async () => {
        const tempPath = `${this.storePath}.${process.pid}.tmp`;
        await fs.promises.writeFile(tempPath, snapshot, "utf8");
        await fs.promises.rename(tempPath, this.storePath).catch(async () => {
          // Windows can refuse a rename over an open file. Fall back to an in-place write.
          await fs.promises.writeFile(this.storePath, snapshot, "utf8");
          await fs.promises.rm(tempPath, { force: true }).catch(() => undefined);
        });
      })
      .catch((error) => {
        console.error("[store] Failed to persist state:", error);
      });
  }

  // ---- Conversations -------------------------------------------------------

  listConversations(clientId: string): ConversationRecord[] {
    return this.data.conversations
      .filter((conversation) => conversation.clientId === clientId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getConversation(id: string, clientId: string): ConversationRecord | undefined {
    return this.data.conversations.find(
      (conversation) => conversation.id === id && conversation.clientId === clientId,
    );
  }

  saveConversation(conversation: ConversationRecord): void {
    const index = this.data.conversations.findIndex((item) => item.id === conversation.id);
    if (index >= 0) this.data.conversations[index] = conversation;
    else this.data.conversations.push(conversation);
    this.persist();
  }

  deleteConversation(id: string, clientId: string): boolean {
    const before = this.data.conversations.length;
    this.data.conversations = this.data.conversations.filter(
      (conversation) => !(conversation.id === id && conversation.clientId === clientId),
    );
    const removed = this.data.conversations.length !== before;
    if (removed) this.persist();
    return removed;
  }

  // ---- Generations ---------------------------------------------------------

  getGeneration(id: string, clientId: string): GenerationRecord | undefined {
    return this.data.generations.find(
      (generation) => generation.id === id && generation.clientId === clientId,
    );
  }

  listGenerations(conversationId: string, clientId: string): GenerationRecord[] {
    return this.data.generations
      .filter(
        (generation) =>
          generation.conversationId === conversationId && generation.clientId === clientId,
      )
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  saveGeneration(generation: GenerationRecord): void {
    const index = this.data.generations.findIndex((item) => item.id === generation.id);
    if (index >= 0) this.data.generations[index] = generation;
    else this.data.generations.push(generation);
    this.persist();
  }

  // ---- Creations -----------------------------------------------------------

  listCreations(clientId: string): CreationRecord[] {
    return this.data.creations
      .filter((creation) => creation.clientId === clientId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getCreation(id: string, clientId: string): CreationRecord | undefined {
    return this.data.creations.find(
      (creation) => creation.id === id && creation.clientId === clientId,
    );
  }

  hasCreationForArtifact(generationId: string, artifactId: string): boolean {
    return this.data.creations.some(
      (creation) => creation.generationId === generationId && creation.artifactId === artifactId,
    );
  }

  saveCreation(creation: CreationRecord): void {
    const index = this.data.creations.findIndex((item) => item.id === creation.id);
    if (index >= 0) this.data.creations[index] = creation;
    else this.data.creations.push(creation);
    this.persist();
  }
}
