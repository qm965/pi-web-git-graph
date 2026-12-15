import { mkdirSync, readdirSync, realpathSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const DIR_LIMIT = 400;

export function resolveDirectorySync(input) {
  const raw = String(input ?? "").trim();
  if (!raw || raw.includes("\0") || raw.length > 4096) throw new Error("目录不存在。");
  let target = raw;
  if (target === "~") target = os.homedir();
  else if (target.startsWith("~/") || (process.platform === "win32" && target.startsWith("~\\"))) {
    target = path.resolve(os.homedir(), target.slice(2));
  } else {
    target = path.resolve(target);
  }
  let resolved;
  try {
    resolved = realpathSync(target);
  } catch {
    throw new Error("目录不存在。");
  }
  if (!statSync(resolved).isDirectory()) throw new Error("这不是文件夹。");
  return resolved;
}

export function listDirectorySync(input) {
  const resolved = resolveDirectorySync(input);
  const entries = readdirSync(resolved, { withFileTypes: true });
  const directories = [];
  for (const entry of entries) {
    const full = path.join(resolved, entry.name);
    if (entry.isDirectory()) {
      directories.push({ name: entry.name, path: full });
      continue;
    }
    if (!entry.isSymbolicLink()) continue;
    try {
      const real = realpathSync(full);
      if (statSync(real).isDirectory()) directories.push({ name: entry.name, path: full });
    } catch {
      /* skip broken links */
    }
  }
  directories.sort((left, right) => left.name.localeCompare(right.name));
  const parent = path.dirname(resolved);
  return {
    path: resolved,
    parentPath: parent === resolved ? null : parent,
    directories,
    error: "",
    loading: false,
  };
}

export function pickerProps(picker) {
  if (!picker) return null;
  const directories = (picker.directories || []).slice(0, DIR_LIMIT).map((item) => ({
    name: item.name,
    path: item.path,
  }));
  return {
    path: picker.path || "",
    parentPath: picker.parentPath || null,
    directories,
    error: picker.error || "",
    loading: !!picker.loading,
    truncated: (picker.directories || []).length > directories.length,
  };
}

export function createDirectorySync(parent, name) {
  const trimmed = String(name || "").trim();
  if (!trimmed || trimmed === "." || trimmed === ".." || /[\\/\0]/.test(trimmed)) {
    throw new Error("目录名只能是一层文件夹名。");
  }
  const base = resolveDirectorySync(parent);
  const created = path.join(base, trimmed);
  try {
    mkdirSync(created);
  } catch (error) {
    if (error?.code === "EEXIST") throw new Error("同名文件或文件夹已存在。");
    if (error?.code === "EACCES" || error?.code === "EPERM") throw new Error("没有权限创建文件夹。");
    throw new Error("创建文件夹失败。");
  }
  return realpathSync(created);
}

export const resolveDirectory = async (input) => resolveDirectorySync(input);
export const listDirectory = async (input) => listDirectorySync(input);
export const createDirectory = async (parent, name) => createDirectorySync(parent, name);
