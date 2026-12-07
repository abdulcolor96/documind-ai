export type PutObjectInput = {
  key: string;
  body: Buffer;
  contentType: string;
};

export type StorageAdapter = {
  putObject(input: PutObjectInput): Promise<void>;
  getObject(key: string): Promise<Buffer>;
  deleteObject(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
};
