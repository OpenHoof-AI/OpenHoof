import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { parseIdentityMarkdown } from "./identity-file.js";
import {
  resetWorkspaceTemplateDirCache,
  resolveWorkspaceTemplateDir,
} from "./workspace-templates.js";
import {
  DEFAULT_AGENTS_FILENAME,
  DEFAULT_BOOTSTRAP_FILENAME,
  DEFAULT_HEARTBEAT_FILENAME,
  DEFAULT_IDENTITY_FILENAME,
  DEFAULT_SOUL_FILENAME,
  DEFAULT_TOOLS_FILENAME,
  DEFAULT_USER_FILENAME,
} from "./workspace.js";

const REQUIRED_WORKSPACE_TEMPLATES = [
  DEFAULT_AGENTS_FILENAME,
  DEFAULT_SOUL_FILENAME,
  DEFAULT_TOOLS_FILENAME,
  DEFAULT_IDENTITY_FILENAME,
  DEFAULT_USER_FILENAME,
  DEFAULT_HEARTBEAT_FILENAME,
  DEFAULT_BOOTSTRAP_FILENAME,
] as const;

const tempDirs: string[] = [];

async function makeTempRoot(): Promise<string> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "openhoof-templates-"));
  tempDirs.push(root);
  return root;
}

describe("resolveWorkspaceTemplateDir", () => {
  afterEach(async () => {
    resetWorkspaceTemplateDirCache();
    await Promise.all(
      tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })),
    );
  });

  it("resolves templates from package root when module url is dist-rooted", async () => {
    const root = await makeTempRoot();
    await fs.writeFile(path.join(root, "package.json"), JSON.stringify({ name: "openhoof" }));

    const templatesDir = path.join(root, "docs", "reference", "templates");
    await fs.mkdir(templatesDir, { recursive: true });
    await fs.writeFile(path.join(templatesDir, "AGENTS.md"), "# ok\n");

    const distDir = path.join(root, "dist");
    await fs.mkdir(distDir, { recursive: true });
    const moduleUrl = pathToFileURL(path.join(distDir, "model-selection.mjs")).toString();

    const resolved = await resolveWorkspaceTemplateDir({ cwd: distDir, moduleUrl });
    expect(resolved).toBe(templatesDir);
  });

  it("falls back to package-root docs path when templates directory is missing", async () => {
    const root = await makeTempRoot();
    await fs.writeFile(path.join(root, "package.json"), JSON.stringify({ name: "openhoof" }));

    const distDir = path.join(root, "dist");
    await fs.mkdir(distDir, { recursive: true });
    const moduleUrl = pathToFileURL(path.join(distDir, "model-selection.mjs")).toString();

    const resolved = await resolveWorkspaceTemplateDir({ cwd: distDir, moduleUrl });
    expect(path.normalize(resolved)).toBe(path.resolve("docs", "reference", "templates"));
  });
});

describe("standard workspace templates", () => {
  afterEach(() => {
    resetWorkspaceTemplateDirCache();
  });

  beforeAll(() => {
    resetWorkspaceTemplateDirCache();
  });

  it("ships every workspace bootstrap template that ensureAgentWorkspace seeds", async () => {
    const templateDir = await resolveWorkspaceTemplateDir();
    for (const name of REQUIRED_WORKSPACE_TEMPLATES) {
      const content = await fs.readFile(path.join(templateDir, name), "utf-8");
      expect(content.trim().length).toBeGreaterThan(0);
    }
  });

  it("keeps IDENTITY.md placeholder-only so fresh workspaces do not adopt a default identity", async () => {
    const templateDir = await resolveWorkspaceTemplateDir();
    const content = await fs.readFile(path.join(templateDir, DEFAULT_IDENTITY_FILENAME), "utf-8");
    expect(content).toContain("# IDENTITY.md - Who Am I?");
    expect(parseIdentityMarkdown(content)).toEqual({});
  });

  it("seeds the standard USER.md profile skeleton", async () => {
    const templateDir = await resolveWorkspaceTemplateDir();
    const content = await fs.readFile(path.join(templateDir, DEFAULT_USER_FILENAME), "utf-8");
    expect(content).toContain("# USER.md - About Your Human");
    for (const field of ["Name", "Preferred address", "Timezone", "Notes"]) {
      expect(content).toContain(`- **${field}:**`);
    }
  });
});
