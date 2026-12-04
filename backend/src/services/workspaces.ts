import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient, Workspace } from "@prisma/client";

export const SESSION_COOKIE_NAME = "meetbrief_session";

/** Session tokens are high-entropy opaque values; only their hash is persisted. */
export const generateSessionToken = (): string => randomBytes(32).toString("base64url");

export const hashSessionToken = (token: string): string =>
  createHash("sha256").update(token, "utf8").digest("hex");

export const findWorkspaceByToken = (prisma: PrismaClient, token: string): Promise<Workspace | null> =>
  prisma.workspace.findUnique({ where: { sessionTokenHash: hashSessionToken(token) } });

export interface NewWorkspace {
  token: string;
  workspace: Workspace;
}

export const createWorkspace = async (prisma: PrismaClient): Promise<NewWorkspace> => {
  const token = generateSessionToken();
  const workspace = await prisma.workspace.create({
    data: { sessionTokenHash: hashSessionToken(token) },
  });
  return { token, workspace };
};
