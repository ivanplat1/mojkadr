import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mock } from "node:test";
import test from "node:test";

import {
  directoryIsWritable,
  preparePrivateDir,
  selectWritableDataDir,
} from "../src/lib/data-dir-select.ts";

test("данные аккаунта остаются вне каталога приложения и пропускают каталог без записи", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mojkadr-app-"));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "mojkadr-out-"));
  const blocked = path.join(outside, "blocked");
  const writable = path.join(outside, "writable");
  const inside = path.join(root, "runtime-data");
  fs.mkdirSync(blocked);
  fs.chmodSync(blocked, 0o500);
  try {
    const chosen = selectWritableDataDir([inside, blocked, writable], root, directoryIsWritable);
    assert.equal(chosen, path.resolve(writable));
    assert.equal(fs.existsSync(inside), false);
    assert.equal(directoryIsWritable(blocked), false);
    assert.equal(directoryIsWritable(writable), true);
  } finally {
    fs.chmodSync(blocked, 0o700);
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

test("каталог создаётся, даже если хост запрещает chmod", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mojkadr-chmod-"));
  const dir = path.join(root, "data");
  mock.method(fs, "chmodSync", () => {
    const error = new Error("EPERM") as NodeJS.ErrnoException;
    error.code = "EPERM";
    throw error;
  });
  try {
    preparePrivateDir(dir);
    assert.equal(fs.statSync(dir).isDirectory(), true);
  } finally {
    mock.restoreAll();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
