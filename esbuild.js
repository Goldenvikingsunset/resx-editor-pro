const esbuild = require('esbuild');
const { join } = require('path');

const args = process.argv.slice(2);
const isWatch = args.includes('--watch');
const isMinify = args.includes('--minify');

const buildOptions = {
  entryPoints: [join('src', 'extension.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['vscode'],
  outfile: join('out', 'extension.js'),
  sourcemap: true,
  minify: isMinify,
  logLevel: 'info',
};

if (isWatch) {
  esbuild.context(buildOptions).then(ctx => ctx.watch()).catch(() => process.exit(1));
} else {
  esbuild.build(buildOptions).catch(() => process.exit(1));
}
