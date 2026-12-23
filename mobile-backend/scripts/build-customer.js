// npm run build:customer
// Compiles normally, then bundles+minifies YOUR code into ONE file: dist/main.js
// node_modules stay external (required normally) - no point hiding public open-source packages,
// only your own src is turned into one file with short, meaningless names and no comments.
// Use this dist for anything a customer/reseller will have on their own server.
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const webpack = require('webpack');

const root = path.resolve(__dirname, '..');
fs.rmSync(path.join(root, 'dist'), { recursive: true, force: true });
fs.rmSync(path.join(root, '.build-tmp'), { recursive: true, force: true });

console.log('[1/2] Compiling TypeScript...');
execSync('npx tsc -p tsconfig.json --outDir .build-tmp', { cwd: root, stdio: 'inherit' });

console.log('[2/2] Bundling + minifying into one file...');
const config = {
  mode: 'production',
  target: 'node',
  entry: path.join(root, '.build-tmp', 'main.js'),
  output: { path: path.join(root, 'dist'), filename: 'main.js' },
  externalsPresets: { node: true },
  externals: [require('webpack-node-externals')({ modulesDir: path.join(root, 'node_modules') })],
  optimization: {
    minimize: true,
    minimizer: [
      new (require('terser-webpack-plugin'))({
        terserOptions: { mangle: { toplevel: true }, compress: { drop_console: false }, format: { comments: false } },
        extractComments: false,
      }),
    ],
  },
  stats: 'errors-warnings',
};

webpack(config, (err, stats) => {
  fs.rmSync(path.join(root, '.build-tmp'), { recursive: true, force: true });
  if (err) { console.error(err); process.exit(1); }
  console.log(stats.toString({ colors: false }));
  if (stats.hasErrors()) process.exit(1);
  const pkg = require(path.join(root, 'package.json'));
  fs.writeFileSync(path.join(root, 'dist', 'build-info.json'), JSON.stringify({ version: pkg.version, builtAt: new Date().toISOString(), customerBuild: true }, null, 2));
  console.log('\ndist/main.js ready - one file, no readable src folders.');
  console.log('Run "npm run release:customer" next (NOT plain "release" - that rebuilds the readable version and would overwrite this).');
});
