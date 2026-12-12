import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mock } from "node:test";
import test from "node:test";

import {
  directoryIsWritable,
  preferSharedDataDirs,
  preparePrivateDir,
  selectWritableDataDir,
  writePrivateFile,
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

test("два выбора берут один общий каталог, а не частный временный", () => {
  const ordered = preferSharedDataDirs({
    envDir: undefined,
    sharedDirs: ["/var/tmp/mojkadr", "/tmp/mojkadr"],
    privateDirs: ["/run/user/1000/mojkadr", "/tmp/pid-9/mojkadr"],
  });
  const shared = path.resolve("/var/tmp/mojkadr");
  const canWrite = (dir: string) => dir === shared || dir.includes(`${path.sep}pid-9`);
  const first = selectWritableDataDir(ordered, "/app", canWrite);
  const second = selectWritableDataDir(ordered, "/app", canWrite);
  assert.equal(first, second);
  assert.equal(first, shared);
});

test("файл сохраняется, даже если хост запрещает chmod", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mojkadr-file-"));
  const file = path.join(root, "source.jpg");
  mock.method(fs, "chmodSync", () => {
    const error = new Error("EPERM") as NodeJS.ErrnoException;
    error.code = "EPERM";
    throw error;
  });
  try {
    writePrivateFile(file, Buffer.from("jpeg-bytes"));
    assert.equal(fs.readFileSync(file).toString(), "jpeg-bytes");
  } finally {
    mock.restoreAll();
    fs.rmSync(root, { recursive: true, force: true });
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
