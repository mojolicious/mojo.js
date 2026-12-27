/*!
 * path.js
 * Copyright (C) 2021-2023 Sebastian Riedel
 * MIT Licensed
 */
/// <reference types="node" preserve="true" />
import type EventEmitter from 'node:events';
import type stream from 'node:stream';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import url from 'node:url';
import StackUtils from 'stack-utils';

interface StreamOptions {
  flags?: string;
  encoding?: BufferEncoding;
  fd?: number | fsPromises.FileHandle;
  mode?: number;
  autoClose?: boolean;
  emitClose?: boolean;
  start?: number;
  highWaterMark?: number;
}

interface ReadStreamOptions extends StreamOptions {
  end?: number;
}

type NodeError = Error & {code: string};

/**
 * Container class for file system paths, with shortcuts for most `node:fs` and `node:path` functions.
 * @example
 * // Portably deal with file system paths
 * const path = new Path('/home/kraih/.vimrc');
 * console.log(path.basename());
 * console.log(path.dirname().toString());
 * console.log((await path.readFile('utf8')).toString());
 */
export default class Path {
  _path: string;

  /**
   * Create a `Path` instance for the given path or the current working directory.
   * @example
   * // Relative file
   * const file = new Path('work', 'notes.txt');
   *
   * // Current working directory
   * const dir = new Path();
   */
  constructor(...parts: string[]) {
    this._path = parts.length === 0 ? process.cwd() : parts.length === 1 ? parts[0] : path.join(...parts);
  }

  /**
   * Asynchronously check a user's permissions for the file or directory.
   * @see https://nodejs.org/api/fs.html#fs_fspromises_access_path_mode
   * @example
   * const isExecutable = await file.access(Path.constants.X_OK);
   */
  async access(mode: number): Promise<boolean> {
    return await fsPromises.access(this._path, mode).then(
      () => true,
      () => false
    );
  }

  /**
   * Synchronously check a user's permissions for the file or directory.
   * @see https://nodejs.org/api/fs.html#fs_fs_accesssync_path_mode
   * @example
   * const isExecutable = file.accessSync(Path.constants.X_OK);
   */
  accessSync(mode: number): boolean {
    try {
      fs.accessSync(this._path, mode);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Asynchronously append data to a file, creating the file if it does not yet exist.
   * @see https://nodejs.org/api/fs.html#filehandleappendfiledata-options
   * @example
   * await file.appendFile('Hello World!\n');
   */
  async appendFile(
    data: string | Uint8Array,
    options?: BufferEncoding | (fs.ObjectEncodingOptions & fs.promises.FlagAndOpenMode)
  ): Promise<this> {
    await fsPromises.appendFile(this._path, data, options);
    return this;
  }

  /**
   * Synchronously append data to a file, creating the file if it does not yet exist.
   * @see https://nodejs.org/api/fs.html#fsappendfilesyncpath-data-options
   * @example
   * file.appendFileSync('Hello World!\n');
   */
  appendFileSync(data: string | Uint8Array, options?: fs.WriteFileOptions): this {
    fs.appendFileSync(this._path, data, options);
    return this;
  }

  /**
   * Returns the last portion of a path, similar to the Unix `basename` command.
   * @see https://nodejs.org/api/path.html#path_path_basename_path_ext
   * @example
   * // "notes.txt"
   * new Path('/home/kraih/notes.txt').basename();
   *
   * // "notes"
   * new Path('/home/kraih/notes.txt').basename('.txt');
   */
  basename(ext?: string): string {
    return path.basename(this._path, ext);
  }

  /**
   * Create a new `Path` object for the source file that called the current function.
   * @example
   * // Show where a function has been called from
   * function whereAmI() {
   *   console.log(Path.callerFile().toString());
   * }
   */
  static callerFile(): Path {
    const fileName = new StackUtils().capture(3)[2].getFileName() ?? '';
    return fileName.startsWith('file://') ? Path.fromFileURL(fileName) : new Path(fileName);
  }

  /**
   * Create a new `Path` object relative to the current path.
   * @example
   * // "/home/kraih/notes.txt"
   * const home = new Path('/home/kraih');
   * const file = home.child('notes.txt');
   */
  child(...parts: string[]): Path {
    return new Path(this._path, ...parts);
  }

  /**
   * Asynchronously changes the permissions of a file.
   * @see https://nodejs.org/api/fs.html#fs_fspromises_chmod_path_mode
   * @example
   * await file.chmod(0o644);
   */
  async chmod(mode: string | number): Promise<this> {
    await fsPromises.chmod(this._path, mode);
    return this;
  }

  /**
   * Synchronously changes the permissions of a file.
   * @see https://nodejs.org/api/fs.html#fs_fs_chmodsync_path_mode
   * @example
   * file.chmodSync(0o644);
   */
  chmodSync(mode: string | number): this {
    fs.chmodSync(this._path, mode);
    return this;
  }

  /**
   * Asynchronously change the ownership of a file.
   * @see https://nodejs.org/api/fs.html#fspromiseschownpath-uid-gid
   * @example
   * await file.chown(1000, 1000);
   */
  async chown(uid: number, gid: number): Promise<this> {
    await fsPromises.chown(this._path, uid, gid);
    return this;
  }

  /**
   * Synchronously change the ownership of a file.
   * @see https://nodejs.org/api/fs.html#fschownsyncpath-uid-gid
   * @example
   * file.chownSync(1000, 1000);
   */
  chownSync(uid: number, gid: number): this {
    fs.chownSync(this._path, uid, gid);
    return this;
  }

  /**
   * Returns an object containing commonly used constants for file system operations.
   * @see https://nodejs.org/api/fs.html#fs_fs_constants
   * @example
   * // Do not overwrite existing files
   * await file.copyFile('/tmp/backup.txt', Path.constants.COPYFILE_EXCL);
   */
  static get constants(): typeof fs.constants {
    return fs.constants;
  }

  /**
   * Asynchronously copy file to destination.
   * @see https://nodejs.org/api/fs.html#fs_fspromises_copyfile_src_dest_mode
   * @example
   * await file.copyFile('/tmp/backup.txt');
   */
  async copyFile(destination: Path | string, flags?: number): Promise<this> {
    await fsPromises.copyFile(this._path, destination.toString(), flags);
    return this;
  }

  /**
   * Synchronously copy file to destination.
   * @see https://nodejs.org/api/fs.html#fs_fs_copyfilesync_src_dest_mode
   * @example
   * file.copyFileSync('/tmp/backup.txt');
   */
  copyFileSync(destination: Path | string, flags?: number): this {
    fs.copyFileSync(this._path, destination.toString(), flags);
    return this;
  }

  /**
   * Create a readable stream for file.
   * @see https://nodejs.org/api/fs.html#fs_fs_createreadstream_path_options
   * @example
   * file.createReadStream({encoding: 'utf8'}).on('data', chunk => console.log(chunk));
   */
  createReadStream(options?: BufferEncoding | ReadStreamOptions | undefined): fs.ReadStream {
    return fs.createReadStream(this._path, options);
  }

  /**
   * Create a writable stream for file.
   * @see https://nodejs.org/api/fs.html#fs_fs_createwritestream_path_options
   * @example
   * const stream = file.createWriteStream();
   * stream.end('Hello World!');
   */
  createWriteStream(options?: BufferEncoding | StreamOptions | undefined): fs.WriteStream {
    return fs.createWriteStream(this._path, options);
  }

  /**
   * Create a new `Path` object for the current source file.
   * @example
   * // Portably generate path relative to the current source file
   * const templates = Path.currentFile().sibling('templates');
   */
  static currentFile(): Path {
    const fileName = new StackUtils().capture(2)[1].getFileName() ?? '';
    return fileName.startsWith('file://') ? Path.fromFileURL(fileName) : new Path(fileName);
  }

  /**
   * Returns the directory name of a path, similar to the Unix `dirname` command.
   * @see https://nodejs.org/api/path.html#path_path_dirname_path
   * @example
   * // "/home/kraih"
   * new Path('/home/kraih/notes.txt').dirname().toString();
   */
  dirname(): Path {
    return new Path(path.dirname(this._path));
  }

  /**
   * Asynchronously check if file or directory exists.
   * @example
   * if (await file.exists()) console.log('File exists');
   */
  async exists(): Promise<boolean> {
    return await this.access(fs.constants.F_OK);
  }

  /**
   * Synchronously check if file or directory exists.
   * @example
   * if (file.existsSync()) console.log('File exists');
   */
  existsSync(): boolean {
    return this.accessSync(fs.constants.F_OK);
  }

  /**
   * Returns the extension of the path, from the last occurrence of the `.` (period) character to end of string in the
   * last portion of the path.
   * @see https://nodejs.org/api/path.html#path_path_extname_path
   * @example
   * // ".txt"
   * new Path('/home/kraih/notes.txt').extname();
   */
  extname(): string {
    return path.extname(this._path);
  }

  /**
   * Create a new `Path` object from a `file://` URL.
   * @example
   * // "/home/kraih/notes.txt"
   * Path.fromFileURL('file:///home/kraih/notes.txt').toString();
   */
  static fromFileURL(file: string): Path {
    return new Path(url.fileURLToPath(file));
  }

  /**
   * Check if path is an absolute path.
   * @see https://nodejs.org/api/path.html#path_path_isabsolute_path
   * @example
   * // true
   * new Path('/home/kraih/notes.txt').isAbsolute();
   *
   * // false
   * new Path('notes.txt').isAbsolute();
   */
  isAbsolute(): boolean {
    return path.isAbsolute(this._path);
  }

  /**
   * Asynchronously check if file is readable.
   * @example
   * if (await file.isReadable()) console.log('File is readable');
   */
  async isReadable(): Promise<boolean> {
    return await this.access(fs.constants.R_OK);
  }

  /**
   * Synchronously check if file is readable.
   * @example
   * if (file.isReadableSync()) console.log('File is readable');
   */
  isReadableSync(): boolean {
    return this.accessSync(fs.constants.R_OK);
  }

  /**
   * Asynchronously check if file is writable.
   * @example
   * if (await file.isWritable()) console.log('File is writable');
   */
  async isWritable(): Promise<boolean> {
    return await this.access(fs.constants.W_OK);
  }

  /**
   * Synchronously check if file is writable.
   * @example
   * if (file.isWritableSync()) console.log('File is writable');
   */
  isWritableSync(): boolean {
    return this.accessSync(fs.constants.W_OK);
  }

  /**
   * List files in directory, hidden files and directories are ignored by default. Available options are `dir` to
   * include directories, `hidden` to include hidden files and directories, `recursive` to include files from all
   * subdirectories, and `maxDepth` to limit how deep the search will go.
   * @example
   * // List files recursively
   * const dir = new Path('/tmp');
   * for await (const file of dir.list({recursive: true})) {
   *   console.log(file.toString());
   * }
   */
  async *list(
    options: {dir?: boolean; hidden?: boolean; maxDepth?: number; recursive?: boolean} = {}
  ): AsyncIterable<Path> {
    const files = await fsPromises.readdir(this._path, {withFileTypes: true});

    const maxDepth = options.maxDepth;
    for (const file of files) {
      if (options.hidden !== true && file.name.startsWith('.')) continue;

      const full = path.resolve(this._path, file.name);
      if (file.isDirectory()) {
        if (options.dir === true) yield new Path(full);
        if (options.recursive === true && options.maxDepth !== 1) {
          yield* new Path(full).list(maxDepth === undefined ? options : {...options, maxDepth: maxDepth - 1});
        }
      } else {
        yield new Path(full);
      }
    }
  }

  /**
   * Read file one line at a time.
   * @example
   * // Decode UTF-8 file
   * const file = new Path('notes.txt');
   * for await (const line of file.lines({encoding: 'utf8'})) {
   *   console.log(line);
   * }
   */
  lines(options?: stream.ReadableOptions): readline.Interface {
    return readline.createInterface({input: this.createReadStream(options), crlfDelay: Infinity});
  }

  /**
   * Equivalent to `stat` unless path refers to a symbolic link, in which case the link itself is stat-ed, not the file
   * that it refers to.
   * @see https://nodejs.org/api/fs.html#fs_fspromises_lstat_path_options
   * @example
   * const isLink = (await file.lstat()).isSymbolicLink();
   */
  async lstat(options?: fs.StatOptions): Promise<fs.Stats | fs.BigIntStats> {
    return await fsPromises.lstat(this._path, options);
  }

  /**
   * Equivalent to `statSync` unless path refers to a symbolic link, in which case the link itself is stat-ed, not the
   * file that it refers to.
   * @see https://nodejs.org/api/fs.html#fs_fs_lstatsync_path_options
   * @example
   * const isLink = file.lstatSync().isSymbolicLink();
   */
  lstatSync(options?: fs.StatOptions): fs.Stats | fs.BigIntStats | undefined {
    return fs.lstatSync(this._path, options);
  }

  /**
   * Asynchronously create a directory, and all missing parent directories with the `recursive` option.
   * @see https://nodejs.org/api/fs.html#fs_fspromises_mkdir_path_options
   * @example
   * await dir.mkdir({recursive: true});
   */
  async mkdir(options?: fs.MakeDirectoryOptions & {recursive: true}): Promise<this> {
    await fsPromises.mkdir(this._path, options);
    return this;
  }

  /**
   * Synchronously create a directory, and all missing parent directories with the `recursive` option.
   * @see https://nodejs.org/api/fs.html#fs_fs_mkdirsync_path_options
   * @example
   * dir.mkdirSync({recursive: true});
   */
  mkdirSync(options?: fs.MakeDirectoryOptions & {recursive: true}): this {
    fs.mkdirSync(this._path, options);
    return this;
  }

  /**
   * Normalize the path, resolving `..` and `.` segments.
   * @see https://nodejs.org/api/path.html#path_path_normalize_path
   * @example
   * // "/home/notes.txt"
   * new Path('/home/kraih/../notes.txt').normalize().toString();
   */
  normalize(): Path {
    return new Path(path.normalize(this._path));
  }

  /**
   * Asynchronously open file.
   * @see https://nodejs.org/api/fs.html#fs_fspromises_open_path_flags_mode
   * @example
   * const handle = await file.open('r');
   * const {buffer} = await handle.read();
   * await handle.close();
   */
  async open(flags: string | number, mode?: string | number): Promise<fsPromises.FileHandle> {
    return await fsPromises.open(this._path, flags, mode);
  }

  /**
   * Asynchronously read the entire contents of a file, as a string if there is an encoding and otherwise as a `Buffer`
   * object.
   * @see https://nodejs.org/api/fs.html#fs_fspromises_readfile_path_options
   * @example
   * const text = await file.readFile('utf8');
   * const buffer = await file.readFile();
   */
  async readFile(
    options?: BufferEncoding | (fs.ObjectEncodingOptions & EventEmitter.Abortable & {flag?: fs.OpenMode})
  ): Promise<string | Buffer> {
    return await fsPromises.readFile(this._path, options ?? {});
  }

  /**
   * Synchronously read the entire contents of a file, as a string if there is an encoding and otherwise as a `Buffer`
   * object.
   * @see https://nodejs.org/api/fs.html#fs_fs_readfilesync_path_options
   * @example
   * const text = file.readFileSync('utf8');
   * const buffer = file.readFileSync();
   */
  readFileSync(options?: BufferEncoding | (fs.ObjectEncodingOptions & {flag?: string})): string | Buffer {
    return fs.readFileSync(this._path, typeof options === 'string' ? {encoding: options} : (options ?? {}));
  }

  /**
   * Returns the relative path from this path to another one, based on the current working directory.
   * @see https://nodejs.org/api/path.html#path_path_relative_from_to
   * @example
   * // "docs/notes.txt"
   * new Path('/home/kraih').relative('/home/kraih/docs/notes.txt').toString();
   */
  relative(to: Path | string): Path {
    return new Path(path.relative(this._path, to.toString()));
  }

  /**
   * Asynchronously rename or move the file or directory.
   * @see https://nodejs.org/api/fs.html#fs_fspromises_rename_oldpath_newpath
   * @example
   * await file.rename('/tmp/notes.txt');
   */
  async rename(newPath: Path | string): Promise<void> {
    return await fsPromises.rename(this._path, newPath.toString());
  }

  /**
   * Synchronously rename or move the file or directory.
   * @see https://nodejs.org/api/fs.html#fs_fs_renamesync_oldpath_newpath
   * @example
   * file.renameSync('/tmp/notes.txt');
   */
  renameSync(newPath: Path | string): void {
    fs.renameSync(this._path, newPath.toString());
  }

  /**
   * Asynchronously resolve all symbolic links and `..` and `.` segments.
   * @see https://nodejs.org/api/fs.html#fs_fspromises_realpath_path_options
   * @example
   * const real = await file.realpath();
   */
  async realpath(options?: fs.ObjectEncodingOptions): Promise<Path> {
    return await fsPromises.realpath(this._path, options).then(path => new Path(path));
  }

  /**
   * Synchronously resolve all symbolic links and `..` and `.` segments.
   * @see https://nodejs.org/api/fs.html#fs_fs_realpathsync_path_options
   * @example
   * const real = file.realpathSync();
   */
  realpathSync(options?: fs.ObjectEncodingOptions): Path {
    return new Path(fs.realpathSync(this._path, options));
  }

  /**
   * Asynchronously remove files and directories (modeled on the standard POSIX `rm` utility).
   * @see https://nodejs.org/api/fs.html#fs_fspromises_rm_path_options
   * @example
   * await file.rm();
   *
   * // Remove directory with all its content
   * await dir.rm({recursive: true});
   */
  async rm(options?: fs.RmOptions): Promise<void> {
    return await fsPromises.rm(this._path, options);
  }

  /**
   * Synchronously remove files and directories (modeled on the standard POSIX `rm` utility).
   * @see https://nodejs.org/api/fs.html#fs_fs_rmsync_path_options
   * @example
   * file.rmSync();
   *
   * // Remove directory with all its content
   * dir.rmSync({recursive: true});
   */
  rmSync(options?: fs.RmOptions): void {
    fs.rmSync(this._path, options);
  }

  /**
   * Create a new `Path` object relative to the parent directory.
   * @example
   * // "/home/kraih/users.txt"
   * const notes = new Path('/home/kraih/notes.txt');
   * const users = notes.sibling('users.txt');
   */
  sibling(...parts: string[]): Path {
    return this.dirname().child(...parts);
  }

  /**
   * Asynchronously retrieve information about the file or directory.
   * @see https://nodejs.org/api/fs.html#fs_fspromises_stat_path_options
   * @example
   * const {size, mtime} = await file.stat();
   */
  async stat(options?: fs.StatOptions): Promise<fs.Stats | fs.BigIntStats> {
    // Only undefined with "throwIfNoEntry: false", which has never been supported here
    return (await fsPromises.stat(this._path, options)) as fs.Stats | fs.BigIntStats;
  }

  /**
   * Synchronously retrieve information about the file or directory.
   * @see https://nodejs.org/api/fs.html#fs_fs_statsync_path_options
   * @example
   * const {size, mtime} = file.statSync();
   */
  statSync(options?: fs.StatOptions): fs.Stats | fs.BigIntStats | undefined {
    return fs.statSync(this._path, options);
  }

  /**
   * Asynchronously create a symbolic link that points to this path.
   * @see https://nodejs.org/api/fs.html#fs_fspromises_symlink_target_path_type
   * @example
   * // Create "/tmp/link.txt"
   * await new Path('/home/kraih/notes.txt').symlink('/tmp/link.txt');
   */
  async symlink(link: Path | string, type?: fs.symlink.Type): Promise<this> {
    await fsPromises.symlink(this._path, link.toString(), type);
    return this;
  }

  /**
   * Synchronously create a symbolic link that points to this path.
   * @see https://nodejs.org/api/fs.html#fs_fs_symlinksync_target_path_type
   * @example
   * // Create "/tmp/link.txt"
   * new Path('/home/kraih/notes.txt').symlinkSync('/tmp/link.txt');
   */
  symlinkSync(link: Path | string, type?: fs.symlink.Type): this {
    fs.symlinkSync(this._path, link.toString(), type);
    return this;
  }

  /**
   * Asynchronously shorten or extend the length of the file, defaults to `0` bytes.
   * @see https://nodejs.org/api/fs.html#fs_fspromises_truncate_path_len
   * @example
   * await file.truncate(1024);
   */
  async truncate(len?: number): Promise<this> {
    await fsPromises.truncate(this._path, len);
    return this;
  }

  /**
   * Synchronously shorten or extend the length of the file, defaults to `0` bytes.
   * @see https://nodejs.org/api/fs.html#fs_fs_truncatesync_path_len
   * @example
   * file.truncateSync(1024);
   */
  truncateSync(len?: number): this {
    fs.truncateSync(this._path, len);
    return this;
  }

  /**
   * Asynchronously create a temporary directory, and return a `TempDir` object (`Path` subclass with `destroy` and
   * `destroySync` methods). The directory is removed automatically when the process ends.
   * @example
   * // Remove directory once it is not needed anymore
   * const dir = await Path.tempDir();
   * await dir.child('test.txt').writeFile('Hello World!');
   * await dir.destroy();
   *
   * // Remove directory automatically at the end of the scope
   * await using dir = await Path.tempDir();
   */
  static async tempDir(options?: fs.ObjectEncodingOptions & {dir?: Path; name?: string}): Promise<TempDir> {
    return await fsPromises.mkdtemp(tempDirPrefix(options?.dir, options?.name), options).then(path => {
      tempDirCleanup.push(path);
      return new TempDir(path);
    });
  }

  /**
   * Synchronously create a temporary directory, and return a `TempDir` object (`Path` subclass with `destroy` and
   * `destroySync` methods). The directory is removed automatically when the process ends.
   * @example
   * const dir = Path.tempDirSync();
   * dir.child('test.txt').writeFileSync('Hello World!');
   * dir.destroySync();
   */
  static tempDirSync(options?: fs.ObjectEncodingOptions & {dir?: Path; name?: string}): TempDir {
    const dir = fs.mkdtempSync(tempDirPrefix(options?.dir, options?.name), options);
    tempDirCleanup.push(dir);
    return new TempDir(dir);
  }

  /**
   * Asynchronously create an empty temporary file, and return a `TempFile` object (`Path` subclass with `destroy` and
   * `destroySync` methods). The file is removed automatically when the process ends.
   * @example
   * // Remove file once it is not needed anymore
   * const file = await Path.tempFile();
   * await file.writeFile('Hello World!');
   * await file.destroy();
   *
   * // Remove file automatically at the end of the scope
   * await using file = await Path.tempFile();
   */
  static async tempFile(options?: {dir?: Path; name?: string}): Promise<TempFile> {
    const file = tempFilePath(options?.dir, options?.name);
    await fsPromises.writeFile(file, '', {flag: 'wx', mode: 0o600});
    tempDirCleanup.push(file);
    return new TempFile(file);
  }

  /**
   * Synchronously create an empty temporary file, and return a `TempFile` object (`Path` subclass with `destroy` and
   * `destroySync` methods). The file is removed automatically when the process ends.
   * @example
   * const file = Path.tempFileSync();
   * file.writeFileSync('Hello World!');
   * file.destroySync();
   */
  static tempFileSync(options?: {dir?: Path; name?: string}): TempFile {
    const file = tempFilePath(options?.dir, options?.name);
    fs.writeFileSync(file, '', {flag: 'wx', mode: 0o600});
    tempDirCleanup.push(file);
    return new TempFile(file);
  }

  /**
   * Asynchronously create file if it does not exist, or change the modification and access time to the current time.
   * @example
   * await file.touch();
   */
  async touch(): Promise<this> {
    const now = new Date();
    try {
      await fsPromises.utimes(this._path, now, now);
    } catch {
      await this.open('w').then(async value => await value.close());
    }

    return this;
  }

  /**
   * Synchronously create file if it does not exist, or change the modification and access time to the current time.
   * @example
   * file.touchSync();
   */
  touchSync(): this {
    const now = new Date();
    try {
      fs.utimesSync(this._path, now, now);
    } catch {
      fs.closeSync(fs.openSync(this._path, 'w'));
    }

    return this;
  }

  /**
   * Split the path into its segments.
   * @example
   * // ["home","kraih","notes.txt"]
   * new Path('home/kraih/notes.txt').toArray();
   */
  toArray(): string[] {
    return this._path.split(path.sep);
  }

  /**
   * Convert path into a `file://` `URL` object.
   * @example
   * // "file:///home/kraih/notes.txt"
   * new Path('/home/kraih/notes.txt').toFileURL().toString();
   */
  toFileURL(): URL {
    return url.pathToFileURL(this._path);
  }

  /**
   * Returns an object with the `root`, `dir`, `base`, `ext` and `name` of the path.
   * @example
   * // "notes"
   * new Path('/home/kraih/notes.txt').toObject().name;
   */
  toObject(): path.ParsedPath {
    return path.parse(this._path);
  }

  /**
   * Convert path into a string.
   * @example
   * // "/home/kraih/notes.txt"
   * new Path('/home/kraih', 'notes.txt').toString();
   */
  toString(): string {
    return `${this._path}`;
  }

  /**
   * Asynchronously change the access and modification time of the file or directory.
   * @see https://nodejs.org/api/fs.html#fs_fspromises_utimes_path_atime_mtime
   * @example
   * await file.utimes(new Date(), new Date('2012-12-21'));
   */
  async utimes(atime: string | number | Date, mtime: string | number | Date): Promise<this> {
    await fsPromises.utimes(this._path, atime, mtime);
    return this;
  }

  /**
   * Synchronously change the access and modification time of the file or directory.
   * @see https://nodejs.org/api/fs.html#fs_fs_utimessync_path_atime_mtime
   * @example
   * file.utimesSync(new Date(), new Date('2012-12-21'));
   */
  utimesSync(atime: string | number | Date, mtime: string | number | Date): this {
    fs.utimesSync(this._path, atime, mtime);
    return this;
  }

  /**
   * Asynchronously write data to a file, replacing the file if it already exists.
   * @see https://nodejs.org/api/fs.html#fs_fspromises_writefile_file_data_options
   * @example
   * await file.writeFile('Hello World!');
   */
  async writeFile(
    data: string | Uint8Array,
    options?: fs.ObjectEncodingOptions & {mode?: fs.Mode; flag?: fs.OpenMode} & EventEmitter.Abortable
  ): Promise<this> {
    await fsPromises.writeFile(this._path, data, options);
    return this;
  }

  /**
   * Synchronously write data to a file, replacing the file if it already exists.
   * @see https://nodejs.org/api/fs.html#fs_fs_writefilesync_file_data_options
   * @example
   * file.writeFileSync('Hello World!');
   */
  writeFileSync(data: string | Uint8Array, options?: fs.WriteFileOptions): this {
    fs.writeFileSync(this._path, data, options);
    return this;
  }
}

class TempDir extends Path {
  async [Symbol.asyncDispose]() {
    await this.destroy();
  }

  [Symbol.dispose]() {
    this.destroySync();
  }

  /**
   * Asynchronously remove temporary directory.
   */
  async destroy(): Promise<void> {
    await fsPromises.rm(this._path, {recursive: true});
    tempDirRemoved(this._path);
  }

  /**
   * Synchronously remove temporary directory.
   */
  destroySync(): void {
    fs.rmSync(this._path, {recursive: true});
    tempDirRemoved(this._path);
  }
}

class TempFile extends Path {
  async [Symbol.asyncDispose]() {
    await this.destroy();
  }

  [Symbol.dispose]() {
    this.destroySync();
  }

  /**
   * Asynchronously remove temporary file.
   */
  async destroy(): Promise<void> {
    await fsPromises.rm(this._path);
    tempDirRemoved(this._path);
  }

  /**
   * Synchronously remove temporary file.
   */
  destroySync(): void {
    fs.rmSync(this._path);
    tempDirRemoved(this._path);
  }
}

function tempDirPrefix(dir?: Path, name?: string) {
  return path.join(dir === undefined ? os.tmpdir() : dir.toString(), name ?? 'node-');
}

function tempFilePath(dir?: Path, name?: string) {
  const file = path.join(dir === undefined ? os.tmpdir() : dir.toString(), (name ?? 'node-') + randomUUID());

  // The working directory might change before the file is removed
  return path.resolve(file);
}

let tempDirCleanup: string[] = [];
function tempDirRemoved(path: string): void {
  tempDirCleanup = tempDirCleanup.filter(tempPath => tempPath !== path);
}

process.on('exit', () => {
  for (const path of tempDirCleanup) {
    try {
      fs.rmSync(path, {recursive: true});
    } catch (error) {
      if (!(error instanceof Error) || (error as NodeError).code !== 'ENOENT') console.warn(error);
    }
  }
});
