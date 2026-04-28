import { createWriteStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import archiver from 'archiver';

const root = process.cwd();
const outputPath = path.join(root, 'changan-poetry-app.zip');
const output = createWriteStream(outputPath);
const archive = archiver('zip', { zlib: { level: 9 } });

output.on('close', () => {
  console.log(`Zip created at ${outputPath}, total bytes: ${archive.pointer()}`);
});

archive.on('error', (err) => {
  console.error('Error creating zip:', err);
  throw err;
});

archive.pipe(output);

// Add build output (dist folder)
archive.directory(path.join(root, 'dist'), 'changan-poetry-app/dist');

// Add essential project files and folders, excluding node_modules and other unnecessary files
const includeDirs = ['api', 'public', 'src', 'scripts'];
const includeFiles = ['package.json', 'package-lock.json', 'vite.config.ts', 'tsconfig.json', 'README.md'];

for (const dir of includeDirs) {
  archive.directory(path.join(root, dir), `changan-poetry-app/${dir}`);
}

for (const file of includeFiles) {
  const filePath = path.join(root, file);
  try {
    await stat(filePath); // Check if file exists
    archive.file(filePath, { name: `changan-poetry-app/${file}` });
  } catch (err) {
    console.warn(`Skipping missing file: ${file}`);
  }
}

await archive.finalize();
