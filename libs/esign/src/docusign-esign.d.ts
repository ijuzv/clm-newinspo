declare module 'docusign-esign' {
  export class ApiClient {
    setOAuthBasePath(path: string): void;
    setBasePath(path: string): void;
    addDefaultHeader(name: string, value: string): void;
    requestJWTUserToken(
      clientId: string,
      userId: string,
      scopes: string[],
      privateKey: Buffer,
      expiresIn: number,
    ): Promise<{ body: { access_token: string } }>;
  }

  export class AccountsApi {
    constructor(apiClient: ApiClient);
    getAccountInformation(
      accountId: string,
    ): Promise<{ accountIdGuid?: string; accountName?: string }>;
  }

  export class EnvelopesApi {
    constructor(apiClient: ApiClient);
    createEnvelope(
      accountId: string,
      opts: { envelopeDefinition: EnvelopeDefinition },
    ): Promise<{ envelopeId?: string; status?: string }>;
    createRecipientView(
      accountId: string,
      envelopeId: string,
      opts: { recipientViewRequest: RecipientViewRequest },
    ): Promise<{ url?: string }>;
    listDocuments(
      accountId: string,
      envelopeId: string,
    ): Promise<{ envelopeDocuments?: Array<{ documentId?: string }> }>;
    getDocument(
      accountId: string,
      envelopeId: string,
      documentId: string,
      opts: Record<string, unknown>,
    ): Promise<Buffer | string | Uint8Array>;
    update(
      accountId: string,
      envelopeId: string,
      opts: { envelope: { status: string; voidedReason?: string } },
    ): Promise<unknown>;
  }

  export type EnvelopeDefinition = {
    emailSubject?: string;
    documents?: Document[];
    recipients?: { signers?: Signer[] };
    status?: string;
  };

  export type Document = {
    documentBase64?: string;
    documentId?: string;
    name?: string;
    fileExtension?: string;
  };

  export type Signer = {
    email?: string;
    name?: string;
    recipientId?: string;
    routingOrder?: string;
    clientUserId?: string;
    roleName?: string;
    tabs?: {
      signHereTabs?: Array<{
        documentId?: string;
        pageNumber?: string;
        xPosition?: string;
        yPosition?: string;
        optional?: string;
      }>;
    };
  };

  export type RecipientViewRequest = {
    returnUrl?: string;
    authenticationMethod?: string;
    email?: string;
    userName?: string;
    clientUserId?: string;
  };
}
